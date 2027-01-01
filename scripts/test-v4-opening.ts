import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { difficultySummary } from '../src/lib/engine/difficulty';
import { setDifficulty, taxDefaults } from '../src/lib/engine/policy';
import { executeTurnLifecycle, getDefaultTurnDirectives, previewTurn } from '../src/lib/engine/turn-manager';
import { decodeCampaign, startCampaign } from '../src/lib/stores/campaign';
import { replayCampaign } from '../src/lib/stores/replay';
import { budgetOptions } from '../src/lib/ui/flow/budget-options';
import { validatePlayerLegalDirectives } from './endings-legal-play';

const draft = getDefaultTurnDirectives();
for (const [level, cash, net] of [
  ['sandbox', 110, 60.28], ['easy', 60, 8.71], ['normal', 42, -10.33],
  ['hard', 42, -10.84], ['realistic', 42, -11.14],
] as const) {
  const opening = createInitialGameState(20241208);
  setDifficulty(opening, level);
  assert.equal(opening.macro.treasurySYP, cash * 1e9);
  assert.ok(difficultySummary(level).includes(cash + ' مليار'));
  const legacy = structuredClone(opening);
  legacy.macro.treasurySYP = 42e9;
  for (const game of [legacy, opening]) {
    const saved = decodeCampaign(JSON.stringify(startCampaign(game)));
    assert.equal(replayCampaign(saved).macro.treasurySYP, game.macro.treasurySYP);
  }
  const p = previewTurn(opening, draft);
  const c = executeTurnLifecycle(opening, draft);
  assert.equal(Number((c.macro.treasurySYP / 1e9).toFixed(2)), net);
  assert.equal(p.summary.treasurySYP.projected, c.macro.treasurySYP);
  assert.equal(p.audit.seignioragePrintedSYP, 0);
  assert.equal(p.audit.grossCapturedSYP, previewTurn(legacy, draft).audit.grossCapturedSYP);
  assert.equal(c.macro.treasurySYP - opening.macro.treasurySYP, p.audit.grossCapturedSYP - p.audit.expendedSYP);
  if (net > 0) assert.deepEqual(budgetOptions(opening, draft, p), []);
}

const game = createInitialGameState(20241208);
setDifficulty(game, 'sandbox');
game.macro.treasurySYP = 42e9; // Existing phone save at rules 2.4.
const phone = previewTurn(game, draft);
assert.equal(phone.summary.treasurySYP.projected, -7721373314);
const phoneRates = budgetOptions(game, draft, phone);
assert.equal(phoneRates.length, 3);
assert.equal(phoneRates[0].draft.telecomExciseRate, 23);
assert.equal(phoneRates[0].closing, 1078626686);
assert.equal(phoneRates[2].unrestDelta, 15);
assert.equal(phoneRates[0].investorDelta.toFixed(1), '-0.8');

let compared = 0;
for (const treasurySYP of [-88.1e9, 0, 40e9, 42e9, 49.72e9, 51e9]) {
  const state = createInitialGameState(73);
  state.macro.treasurySYP = treasurySYP;
  for (const plan of [draft, { ...draft, telecomExciseRate: 27, foodSubsidyLevel: 'GENEROUS' as const,
    taxes: { ...taxDefaults, personal: 3, property: 2, allowance: 'farm' as const }, powerBoostGovId: 'aleppo' }]) {
    const frozen = structuredClone([state,plan]);
    const baseline = previewTurn(state,plan);
    for (const option of budgetOptions(state, plan, baseline)) {
      compared++;
      const d = option.draft;
      validatePlayerLegalDirectives(state, d);
      const n = executeTurnLifecycle(state,d);
      assert.equal(option.closing, n.macro.treasurySYP);
      assert(option.closing > baseline.summary.treasurySYP.projected);
      assert.deepEqual({ ...d, [option.field]: plan[option.field] }, { ...plan, [option.field]: plan[option.field] });
      if (option.field === 'foodSubsidyLevel') continue;
      const income = option.field === 'taxes';
      const amount = income ? d.taxes!.personal : d.telecomExciseRate;
      if (income) assert.deepEqual({ ...d.taxes, personal: 0 }, { ...taxDefaults, ...plan.taxes, personal: 0 });
      if (option.closing < 0) assert.equal(amount, income ? 20 : 30);
      else {
        const lower = income ? { ...plan, taxes: { ...d.taxes!, personal: amount - 1 } } :
          { ...plan, telecomExciseRate: amount - 1 };
        assert(previewTurn(state, lower).summary.treasurySYP.projected < 0);
      }
    }
    assert.deepEqual([state,plan],frozen);
  }
}
assert(compared >= 18);
const exhausted = { ...draft, foodSubsidyLevel:'AUSTERE' as const, taxes: { ...taxDefaults, personal:20 }, telecomExciseRate:30 };
game.macro.treasurySYP = -100e9;
assert.deepEqual(budgetOptions(game, exhausted, previewTurn(game,exhausted)), []);
console.log('PASS | 5 difficulty starts and prior saves, phone replay,', compared, 'draft changes and rate boundaries');
