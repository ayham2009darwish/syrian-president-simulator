import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { getDefaultTurnDirectives, previewTurn, simulateTurnTransitions } from '../src/lib/engine/turn-manager';
import { additionalTax, setDifficulty, taxDefaults } from '../src/lib/engine/policy';
import { processInterProvincialMigration } from '../src/lib/engine/spatial';
const initial = createInitialGameState(26);
const d = { ...getDefaultTurnDirectives(), taxes: { ...taxDefaults, personal: 8 }, credit: 'farm' as const };
const policy = { ...d, partner: 'iraq' as const };
const view = previewTurn(initial, policy);
let next = simulateTurnTransitions(initial, policy);
assert.equal(initial.relations, undefined);
assert.equal(initial.statistics, undefined);
assert.deepEqual(next.relations, view.relations);
assert.deepEqual(next.economy, view.economy);
assert.equal(next.statistics?.length, 1);
assert.ok(next.transactions?.some(r => r.category === 'taxes' && r.amount > 0));
assert.ok(next.transactions?.some(r => r.category === 'agreements' && r.amount === 11e6));
assert.ok(additionalTax(initial,d)>additionalTax(initial,{...d,taxes:{...d.taxes, allowance:'farm'}}));
const opening = next.economy!;
assert.ok(Number.isFinite(opening.realGDPUSD));
assert.ok(Math.abs(Object.values(opening.regions).reduce((n,r)=>n+r.gdpUSD,0)-opening.realGDPUSD)<.01);
const half = opening.consumptionUSD + opening.investmentUSD + opening.governmentUSD + opening.exportsUSD - opening.importsUSD;
assert.equal(opening.nominalGDPUSD,half+10.7e9);
const breached = simulateTurnTransitions(next,{...policy,terminateDeal:true});
assert.equal(breached.relations?.breaches,1);
assert.equal(breached.relations?.deals.length,0);
for(let t=2;t<=6;t++){
  next.turnNumber = t;
  next = simulateTurnTransitions(next,d);
  assert.equal(next.statistics?.length,t);
  assert.ok(next.transactions?.some(r => r.category==='trade' && r.amount>0));
}
assert.equal(next.relations?.completed,1);
assert.equal(next.relations?.deals.length,0);
const before = initial.macro.reservesUSD;
setDifficulty(initial, 'hard');
assert.ok(initial.macro.reservesUSD < before);
const govs = initial.governorates;
for (const g of Object.values(govs)) {
  g.tier='CALM'; g.reconstructionScore=1; g.dailyBlackoutHours=0;
}
govs.aleppo.tier='REVOLT';
const population = () => Object.values(govs).reduce((n,g)=>n + g.population,0);
const start = population();
const report = processInterProvincialMigration(govs, {...opening,availableReturns:17});
assert.equal(report.totalReturnees,17);
assert.equal(population(), start+17);
assert.equal(report.flows.reduce((n,f)=>n+f.count,0), report.totalDisplacedMigrants);
console.log('Economy, diplomacy, difficulty, preview and demographic invariants passed.');
