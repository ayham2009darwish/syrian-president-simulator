import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { SCORE_VERSION } from '../src/lib/engine/national-score';
import { MAX_TURNS } from '../src/lib/engine/constants';
import { canAffordEventOption } from '../src/lib/engine/events';
import { executeTurnLifecycle, getDefaultTurnDirectives } from '../src/lib/engine/turn-manager';
import { buildMainRunRecord, playedTurn } from '../src/lib/records/main-achievements';
import { currentCampaign, decodeCampaign, loadCampaign, type Campaign } from '../src/lib/stores/campaign';
import { normalizeStoredDraft } from '../src/lib/stores/draft-store';
import { gameStore } from '../src/lib/stores/game-store';
import { mainRecords } from '../src/lib/stores/main-records';
import { replayCampaign } from '../src/lib/stores/replay';
import { CAMPAIGN_KEY, PREVIOUS_RULES, RULES_VERSION } from '../src/lib/stores/save-migration';
import { phoenixPolicy, survivalEventPicker } from './endings-legal-play';

const current = () => currentCampaign().game;
const roundTrip = (run: Campaign) => decodeCampaign(JSON.stringify(run));
const draft = { ...getDefaultTurnDirectives(), corporateTaxRate: 23, wageBumpPercent: 5,
  signedLoanIds: ['loan_imf_wb'], executedMortgageIds: ['mortgage'], signedFacilityIds: ['facility'] };
const restored = normalizeStoredDraft(draft);
assert.deepEqual(restored.signedLoanIds, []);
assert.deepEqual(restored.executedMortgageIds, []);
assert.deepEqual(restored.signedFacilityIds, []);
assert.equal(restored.wageBumpPercent, 0);
assert.equal(restored.corporateTaxRate, 23);
assert.equal(normalizeStoredDraft({ ...draft, wageRecurring: true }).wageBumpPercent, 5);

gameStore.restart(20241208);
gameStore.commitTurn(getDefaultTurnDirectives());
const control = roundTrip(currentCampaign());
assert.ok(control.game.activeEvents.length);
assert.ok(control.game.transactions?.length);
for (const corrupt of [
  (c: Campaign) => { c.game.turnNumber = 41; },
  (c: Campaign) => { Reflect.deleteProperty(c.game.macro, 'treasurySYP'); },
  (c: Campaign) => { c.game.macro.treasurySYP += 1e9; },
  (c: Campaign) => { c.game.macro.reservesUSD--; },
  (c: Campaign) => { c.game.macro.civicTrust++; },
  (c: Campaign) => { c.game.macro.dailyPowerHours++; },
  (c: Campaign) => { c.game.activeEvents = []; },
  (c: Campaign) => { c.decisions = []; },
  (c: Campaign) => { c.game.isGameOver = true; },
  (c: Campaign) => { c.game.macro.civilServiceWageSYP = 2 ** 54; },
  (c: Campaign) => { Object.assign(c.game, { transactions: {} }); },
  (c: Campaign) => { Object.assign(c.initial, { transactions: [{}] }); },
  (c: Campaign) => { c.game.transactions![0].amount = 0; },
  (c: Campaign) => { c.game.transactions![0].balanceAfter++; },
  (c: Campaign) => { Object.assign(c.game.transactions![0], { currency: 'bad' }); },
  (c: Campaign) => { c.game.transactions!.push(c.game.transactions![0]); },
]) {
  const damaged = structuredClone(control);
  corrupt(damaged);
  for (const version of [RULES_VERSION, PREVIOUS_RULES]) {
    damaged.engineVersion = version;
    assert.throws(() => roundTrip(damaged), /ملف الحفظ/);
  }
}
assert.throws(() => replayCampaign({ ...control, game: { ...control.game, isGameOver: true } }));
for (const [field, maximum] of [['integrationRemaining', 140_000], ['integratedThisTurn', 35_000]] as const) {
  for (const count of [undefined, 0, maximum]) {
    const valid = structuredClone(control);
    Object.assign(valid.game.workforce!, { [field]: count });
    assert.doesNotThrow(() => roundTrip(valid));
  }
  for (const count of [-1, 0.1, maximum + 1, '1', null]) {
    const damaged = structuredClone(control);
    Object.assign(damaged.game.workforce!, { [field]: count });
    assert.throws(() => roundTrip(damaged), /ملف الحفظ/);
  }
}
const older = { ...structuredClone(control), engineVersion: PREVIOUS_RULES, draft, name: 'قديم', ironman: true };
Object.assign(older.game.scoreHistory!, { version: 2 });
const oldRows = structuredClone(older.game.scoreHistory!.rows);
for (const changes of [{ version: '2' }, { version: 99 }, { rows: [[0]] },
  { rows: [[999, ...oldRows[0].slice(1)]] }, { rows: [...oldRows, ...oldRows] }]) {
  const damaged = structuredClone(older);
  Object.assign(damaged.game.scoreHistory!, changes);
  assert.throws(() => roundTrip(damaged), /ملف الحفظ/);
}
const original = JSON.stringify(older);
const fromOld = loadCampaign({ getItem: key => key === CAMPAIGN_KEY ? original : null,
  setItem: () => { throw new Error('Loading must never overwrite the source'); } });
assert.equal(fromOld.engineVersion, RULES_VERSION);
assert.equal(fromOld.name, older.name);
assert.equal(fromOld.game.scoreHistory?.version, SCORE_VERSION);
assert.deepEqual(fromOld.game.scoreHistory?.rows, oldRows);
assert.deepEqual(fromOld.initial.scoreHistory, fromOld.game.scoreHistory);
assert.notEqual(fromOld.game.scoreHistory, fromOld.initial.scoreHistory);
assert.equal(fromOld.ironman, true);
assert.equal(fromOld.initial.turnNumber, 2);
assert.deepEqual(fromOld.decisions, []);
assert.deepEqual(fromOld.game.runMeta, control.game.runMeta);
assert.deepEqual(fromOld.draft.signedLoanIds, draft.signedLoanIds);
assert.deepEqual(fromOld.game.activeEvents, control.game.activeEvents);
assert.deepEqual(roundTrip(fromOld), fromOld);
gameStore.restore(fromOld);
const event = current().activeEvents[0];
const response = event.options.find(o => canAffordEventOption(current(), o).ok)!;
assert.ok(response);
gameStore.chooseEventOption(event.id, response.id);
assert.equal(current().activeEvents.length, 0);
const resolved = roundTrip(currentCampaign());
assert.equal(replayCampaign(resolved).macro.treasurySYP, current().macro.treasurySYP);
resolved.game.macro.treasurySYP += 1e9;
assert.throws(() => replayCampaign(resolved));
assert.throws(() => roundTrip(resolved));

// First, winter and last half-year closes keep their causal calendar.
const failed = { ...getDefaultTurnDirectives(), gridCapExUSD: 80e6, importSurge: true,
  remittanceCaptureSpread: 5, nassibTransitFeeUSD: 200, wheatProcurement: 'SUBSIDIZED_LOW' as const,
  golanBorderStance: 'UN_LIAISON' as const, dollarAuctionUSD: 190e6 };
for (const turn of [1, 2, MAX_TURNS]) {
  const initial = createInitialGameState(101);
  initial.turnNumber = turn;
  if (turn % 2 === 0) initial.season = 'H2_WINTER';
  const after = executeTurnLifecycle(initial, failed);
  assert.ok(after.failState?.isFailed);
  assert.equal(after.failState.failedYear, initial.calendarYear);
  assert.equal(playedTurn(after), turn);
  assert.equal(buildMainRunRecord(after)?.score, turn * 20);
  // A crisis choice has not advanced the calendar.
  delete after.failState.failedTurn;
  delete after.failState.failedYear;
  assert.equal(playedTurn(after), Math.min(turn + 1, MAX_TURNS));
}

gameStore.restart(101);
const opening = roundTrip(currentCampaign());
gameStore.commitTurn(failed);
const loss = buildMainRunRecord(current())!;
assert.equal(loss.turns, 1);
assert.equal(loss.score, 20);
assert.equal(mainRecords.getRunRank(loss.id), 1);
gameStore.restore(opening);
assert.notEqual(current().runMeta?.runId, loss.id);
while (!current().isGameOver) {
  const event = current().activeEvents[0];
  if (!event) gameStore.commitTurn(phoenixPolicy(current()));
  else {
    const choices = event.options.filter(o => canAffordEventOption(current(), o).ok);
    if (!choices.length) gameStore.triggerUnresolvedCrisisPenalty(event.id);
    else gameStore.chooseEventOption(event.id, survivalEventPicker(choices, current(), 'phoenix').id);
  }
}
const win = buildMainRunRecord(current())!;
assert.equal(win.outcome, 'complete');
assert.equal(playedTurn(current()), MAX_TURNS);
assert.equal(mainRecords.getRunRank(win.id), 1);
assert.equal(mainRecords.getRunRank(loss.id), 2);
gameStore.restore(roundTrip(currentCampaign()));
assert.equal(current().runMeta?.runId, win.id);
assert.equal(mainRecords.getRunsSnapshot().length, 2);
assert.equal(playedTurn(replayCampaign(currentCampaign())), MAX_TURNS);
console.log('Campaign validation, migration, restored commitments, collapse dates and independent rankings passed.');
