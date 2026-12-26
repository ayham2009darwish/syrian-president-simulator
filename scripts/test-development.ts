import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { develop, quoteContract, sectors, type Sector } from '../src/lib/engine/development';
import { getDefaultTurnDirectives, simulateTurnTransitions, previewTurn } from '../src/lib/engine/turn-manager';
import { resolveEventOption } from '../src/lib/engine/events';

const d = getDefaultTurnDirectives();
for (const sector of Object.keys(sectors) as Sector[]) {
  const state = createInitialGameState(5);
  state.macro.treasurySYP = 300e9;
  const construction = { province: 'aleppo', sector, builder: 'local' as const };
  const draft = { ...d, construction };
  const cost = quoteContract(state, construction)!;
  const view = previewTurn(state, draft);
  const next = simulateTurnTransitions(state, draft);
  assert.deepEqual(next.industry, view.industry);
  assert.equal(next.industry!.assets.length, 1);
  assert.equal(next.transactions!.find(t => t.category === 'development' && t.currency === 'USD')?.amount, cost.costUSD);
  assert.equal(next.transactions!.find(t => t.category === 'development' && t.currency === 'SYP')?.amount, cost.costSYP);
  assert.equal(state.industry, undefined);
  for (let i=0;i<10;i++) { next.turnNumber++; develop(next, d); }
  assert.equal(next.governorates.aleppo.newCapitalUSD, Math.round(cost.value * .88));
  assert.ok(Object.values(next.industry!.inventory).every(x=>x>=0));
}
for (const choice of ['opt_cement_raid_confiscate','opt_rehab_state_cement_factory']) {
  const state = createInitialGameState(45);
  resolveEventOption(state, 'event_25_cement_cartel', choice);
  state.governorates.aleppo.dailyBlackoutHours = 2;
  for (let i=1;i<=10;i++) {
    state.turnNumber = i;
    develop(state, d);
    if ([1,4,10].includes(i)) console.log(choice, i, state.industry?.outputUSD, state.industry?.jobs, state.industry?.constructionIndex);
  }
  assert.equal(state.industry!.assets.length, choice.includes('rehab') ? 1 : 0);
  if (choice.includes('rehab')) assert.ok(state.industry!.jobs > 0 && state.industry!.constructionIndex < 1);
}
