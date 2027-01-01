import assert from 'node:assert/strict';
import { createInitialGameState as initial } from '../src/lib/engine/baseline';
import { SIEGE_ID, MEDIATION_ID } from '../src/lib/engine/deck/southern-events';
import { applyUnresolvedCrisisPenalty, drawEventsForTurn, resolveEventOption, seventhTurnCoverage } from '../src/lib/engine/events';
import { PRNG } from '../src/lib/engine/prng';
import { executeTurnLifecycle, getDefaultTurnDirectives, previewTurn } from '../src/lib/engine/turn-manager';
import { decodeCampaign, startCampaign } from '../src/lib/stores/campaign';
import { RULES_VERSION } from '../src/lib/stores/save-migration';

const draw = (s: ReturnType<typeof initial>) => drawEventsForTurn(s, new PRNG(14));
for (const pc of [0,14,15,30,45]) {
  for (const [cash, reserve] of [[-5e9,109999999],[0,110e6],[8e9,29999999],[8e9,30e6],[11e9,1],[38e9,35e6]]) {
    const s = initial();
    s.turnNumber = 7;
    Object.assign(s.macro, { treasurySYP: cash, reservesUSD: reserve, parallelRateSYP: 100, politicalCapital: pc });
    const covered = pc >= 15 && Math.max(cash,0) + 100 * reserve >= 11e9;
    const quote = seventhTurnCoverage(s);
    assert.equal(quote.available, covered);
    assert.equal(quote.missingPC, Math.max(0,15 - pc));
    assert.equal(quote.missingUSD, Math.max(0, (11e9 - Math.max(cash,0)) / 100 - reserve));
    s.activeEvents = draw(s);
    const card = s.activeEvents[0];
    assert.equal(card.id, SIEGE_ID);
    assert.equal(card.options.length, covered ? 3 : 4);
    assert.equal(card.options.some(o => o.id === MEDIATION_ID && o.canChoose), !covered);
    assert(card.options.some(o => o.canChoose));
    if (covered) {
      // Even if a stale client attempts to submit a hidden option, it cannot
      // substitute for a normal choice when resources are sufficient.
      const before = structuredClone(s);
      resolveEventOption(s, SIEGE_ID, MEDIATION_ID);
      assert.deepEqual(s, before);
    }
  }
}

const s = initial();
s.turnNumber = 6;
s.macro.politicalCapital = 0;
const d = getDefaultTurnDirectives();
const preview = previewTurn(s, d);
assert.equal(preview.seventhTurn?.missingPC, 12);
assert.equal(previewTurn(initial(), d).seventhTurn, null);
const seven = executeTurnLifecycle(s, d);
assert.deepEqual(seventhTurnCoverage(seven), preview.seventhTurn);
for (const version of ['2.0', '2.1', '2.2', '2.3', RULES_VERSION]) {
  const run = startCampaign(structuredClone(seven));
  run.engineVersion = version;
  // Old saves had just the three ordinary choices.
  run.game.activeEvents[0].options = run.game.activeEvents[0].options.slice(0, 3);
  const loaded = decodeCampaign(JSON.stringify(run));
  assert.equal(loaded.engineVersion, RULES_VERSION);
  const restored = loaded.game;
  assert.equal(restored.activeEvents[0].options.filter(o => o.canChoose).length, 1);
  assert.equal(restored.macro.politicalCapital, 3);
  const { civicTrust, nationalRRI } = restored.macro;
  resolveEventOption(restored, SIEGE_ID, MEDIATION_ID);
  assert.equal(restored.macro.civicTrust, civicTrust - 4);
  assert.equal(restored.macro.nationalRRI, nationalRRI + 4);
  assert.equal(restored.flags.event_due_event_lajat_review, 8);
  assert(!draw(restored).some(c => c.id === 'event_lajat_review'));
  const paid = structuredClone(restored);
  resolveEventOption(restored, SIEGE_ID, MEDIATION_ID);
  applyUnresolvedCrisisPenalty(restored, SIEGE_ID);
  assert.deepEqual(restored, paid);
  const saved = decodeCampaign(JSON.stringify(startCampaign(restored)));
  const eight = executeTurnLifecycle(saved.game, d);
  const review = eight.activeEvents.find(e => e.id === 'event_lajat_review')!;
  assert(review);
  assert(review.options.find(o => o.id === 'opt_lajat_hearings')?.canChoose);
  resolveEventOption(eight, review.id, 'opt_lajat_hearings');
  assert.equal(eight.flags.event_due_event_lajat_review, undefined);
  assert.equal(eight.flags.event_resolved_event_lajat_review, 1);
  assert(!draw(eight).some(c => c.id === review.id));
}
console.log('PASS | 30 resource combinations, stale choices, T6 warning, one cost, T8 review, five save versions');
