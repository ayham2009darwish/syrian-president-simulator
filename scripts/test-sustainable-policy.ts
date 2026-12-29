import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { projectCenturyOutcome } from '../src/lib/engine/century-engine';
import { calculateTurnBudget } from '../src/lib/engine/budget';
import { cabinetHearing } from '../src/lib/ui/panels/shared';
import { decreePcCost } from '../src/lib/ui/decrees/decree-meta';
import { buildReviewGroups } from '../src/lib/ui/flow/review-items';
import { publicDebt } from '../src/lib/engine/public-debt';
import { getDefaultTurnDirectives, simulateTurnTransitions, previewTurn } from '../src/lib/engine/turn-manager';
import { runLegalGame, phoenixPolicy, survivalEventPicker } from './endings-legal-play';

const d = getDefaultTurnDirectives();
const base = createInitialGameState(606);
const plan = { ...d, workforceStrategy: 'ABSORB_MILITIAS' as const,
  oligarchDecisions: { syriatel_mtn: 'NATIONALIZE_SOE' as const } };
const quote = previewTurn(base, plan).staffing;
assert.equal(quote.paid, 1_443_000);
const first = simulateTurnTransitions(base, plan);
assert.deepEqual(first.workforce, quote.workforce);
let active = first;
for (let t = 2; t <= 40; t++) {
  active.turnNumber = t;
  active = simulateTurnTransitions(active, { ...d, workforceStrategy: 'ABSORB_MILITIAS' });
  assert.equal(active.macro.civilServiceHeadcount, 1_408_000 + 35_000 * Math.min(t, 4));
}
assert.equal(active.workforce!.integrationRemaining, 0);
assert.equal(active.macro.militiaAbsorptionBonus, 0);

const hearing = { ...d, activePoliticalActions: ['CABINET_HEARING'] };
const repeated = createInitialGameState(607);
repeated.turnNumber = 2;
const novel = simulateTurnTransitions(repeated, hearing);
repeated.flags.lastCabinetHearing = 1;
const consecutive = simulateTurnTransitions(repeated, hearing);
assert.equal(novel.macro.civicTrust, consecutive.macro.civicTrust + 1);
assert.equal(novel.macro.politicalCapital, consecutive.macro.politicalCapital + 6);
for (const seats of [false, true]) for (const commission of [false, true]) {
  const s = structuredClone(repeated);
  s.enactedDecrees = [...(seats ? ['OPPOSITION_SEATS'] : []), ...(commission ? ['ANTI_CORRUPTION_COMMISSION'] : [])];
  const gain = 2 + 3 * (Number(seats) + Number(commission));
  const balance = s.macro.politicalCapital + gain;
  assert.equal(calculateTurnBudget(s, hearing).remainingPC, balance);
  assert.equal(simulateTurnTransitions(s, hearing).macro.politicalCapital, balance);
  assert.equal(decreePcCost('CABINET_HEARING', s), -gain);
  assert.ok(cabinetHearing(s).effectsAr[0].text.includes('+' + gain));
  const item = buildReviewGroups(s, hearing).flatMap(group => group.items).find(i => i.id === 'decree_CABINET_HEARING');
  assert.equal(item?.costText, '+' + gain + ' رصيد');
}
repeated.turnNumber++;
assert.equal(decreePcCost('CABINET_HEARING', repeated), -8);

for (const pct of [20, 120, 400]) {
  const close = runLegalGame(606, s => ({ ...phoenixPolicy(s), wageRecurring: true, wageBumpPercent: pct }),
    (s, _, choices) => survivalEventPicker(choices, s, 'phoenix'));
  assert.equal(close.violations, 0);
  assert.ok(Number.isSafeInteger(close.state.macro.treasurySYP));
  assert.ok(close.state.macro.civilServiceWageSYP < 400_000);
  for (const t of close.state.transactions ?? []) if (t.account === 'treasurySYP') {
    assert.equal(Math.abs(t.balanceAfter - t.balanceBefore), t.amount);
  }
  if (close.state.economy!.debtRatioPct > 100) assert.notEqual(close.state.centuryEnding?.id, 'sovereign_phoenix');
}
const raise = { ...d, wageBumpPercent: 400 };
const approved = simulateTurnTransitions(base, raise);
assert.equal(approved.macro.civilServiceWageSYP, 20250);
const frozen = simulateTurnTransitions(approved, raise);
assert.equal(frozen.macro.civilServiceWageSYP, approved.macro.civilServiceWageSYP);
assert.deepEqual(frozen.macro, simulateTurnTransitions(approved, d).macro);
const debt = publicDebt({ ...base.macro, treasurySYP: -100e9, parallelRateSYP: 100 });
assert.equal(debt.total, base.macro.sovereignDebtUSD + base.macro.iranOilDebtUSD + 1e9);
const winner = runLegalGame(606, phoenixPolicy, (s, _, choices) => survivalEventPicker(choices, s, 'phoenix')).state;
assert.equal(projectCenturyOutcome(winner).id, 'sovereign_phoenix');
winner.economy!.debtRatioPct = 100.01;
assert.notEqual(projectCenturyOutcome(winner).id, 'sovereign_phoenix');
console.log('PASS | finite staffing, funded raises, repeated hearings and sovereign solvency');
