import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { applyRepair, commissionCapital, migrateProvincialCapital, quoteRepair, recordDamage } from '../src/lib/engine/provincial-capital';
import { resolveProvincialExecution } from '../src/lib/engine/revenues';
import { executeTurnLifecycle, getDefaultTurnDirectives } from '../src/lib/engine/turn-manager';
import { calculateTurnBudget } from '../src/lib/stores/draft-store';
import { governorateDamagePct } from '../src/lib/ui/map/map-modes';

const state = createInitialGameState(11);
const gov = state.governorates.aleppo;
const p = gov.strategicProject;
const plain = getDefaultTurnDirectives();
const one = { ...plain, provincialProjects: [p.id] };
const twice = { ...plain, provincialProjects: [p.id, p.id] };
const quote = quoteRepair(gov, p.damageRepairedUSD);
const executed = executeTurnLifecycle(state, one);
assert.equal(gov.unrepairedDamageUSD, 30_860_000_000);
const repaired = executed.governorates.aleppo;
assert.equal(repaired.unrepairedDamageUSD, 30_060_000_000);
assert.equal(repaired.unrepairedDamageUSD, quote.remainingUSD);
assert.equal(repaired.reconstructionScore, quote.recovery);
assert.equal(repaired.repairedCapitalUSD, 800_000_000);
assert.equal(governorateDamagePct(repaired), 50);
assert.deepEqual(executed, executeTurnLifecycle(state, twice));
const loaded = JSON.parse(JSON.stringify(executed));
migrateProvincialCapital(loaded);
assert.deepEqual(executeTurnLifecycle(loaded, one), executeTurnLifecycle(executed, plain));
for (const key of ['committedPC', 'committedUSD', 'committedSYP', 'grantAvailableUSD'] as const) {
  assert.equal(calculateTurnBudget(state, twice)[key], calculateTurnBudget(state, one)[key]);
  assert.equal(calculateTurnBudget(executed, one)[key], calculateTurnBudget(executed, plain)[key]);
}

for (const [damage, request, after] of [
  [0, 400, 0], [100, 25, 75], [100, 100, 0], [100, 101, 0],
  [100, -1, 100], [100, NaN, 100],
]) {
  const local = { ...gov, unrepairedDamageUSD: damage };
  applyRepair(local, request);
  assert.equal(local.unrepairedDamageUSD, after);
  assert.equal(local.repairedCapitalUSD, damage - after);
  assert.ok(local.reconstructionScore >= 0 && local.reconstructionScore <= 1);
  if (after === damage) assert.equal(local.reconstructionScore, gov.reconstructionScore);
}
const local = { ...repaired };
recordDamage(local, 40_000_000);
assert.equal(local.unrepairedDamageUSD, 30_100_000_000);
commissionCapital(local, 70_000_000);
assert.equal(local.newCapitalUSD, 70_000_000);
assert.equal(local.unrepairedDamageUSD, 30_100_000_000);
recordDamage(local, 99_000_000_000);
assert.equal(local.unrepairedDamageUSD, 60_170_000_000);
assert.equal(local.unrepairedDamageUSD, gov.unrepairedDamageUSD + local.additionalDamageUSD! - local.repairedCapitalUSD!);

for (const opening of [gov.unrepairedDamageUSD, 30_000_000_000]) {
  const legacy = createInitialGameState();
  const g = legacy.governorates.aleppo;
  delete g.repairedCapitalUSD;
  g.unrepairedDamageUSD = opening;
  g.strategicProject.isExecuted = true;
  migrateProvincialCapital(legacy);
  migrateProvincialCapital(legacy);
  assert.equal(g.unrepairedDamageUSD, Math.min(30_060_000_000, opening));
  assert.equal(g.reconstructionScore, gov.reconstructionScore);
}
const all = createInitialGameState();
for (const g of Object.values(all.governorates)) applyRepair(g, g.strategicProject.damageRepairedUSD);
assert.equal(Object.values(all.governorates).reduce((a, g) => a + g.unrepairedDamageUSD, 0), 103_766_000_000);

const restricted = createInitialGameState();
Object.assign(restricted.macro, { grantBucketUSD: 150_000_000, reservesUSD: 1_000_000, treasurySYP: 0 });
assert.deepEqual(resolveProvincialExecution(restricted, one).projectIds, []);
restricted.macro.treasurySYP = p.costSYP;
assert.deepEqual(resolveProvincialExecution(restricted, one).projectIds, [p.id]);
console.log('PASS provincial repair ledger, migration, duplicate orders and restricted grants');
