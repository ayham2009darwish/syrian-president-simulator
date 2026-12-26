import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { payroll } from '../src/lib/engine/payroll';
import { getDefaultTurnDirectives, executeTurnLifecycle } from '../src/lib/engine/turn-manager';
import { advanceDraftLikeStore } from './endings-legal-play';

for (const wageRecurring of [false, true]) {
  const d = { ...getDefaultTurnDirectives(), wageRecurring, wageBumpPercent: 120 };
  const raised = executeTurnLifecycle(createInitialGameState(), d);
  assert.equal(raised.macro.civilServiceWageSYP, 8910);
  const next = executeTurnLifecycle(raised, advanceDraftLikeStore(d));
  assert.equal(next.macro.civilServiceWageSYP, wageRecurring ? 19602 : 8910);
}
assert.deepEqual(payroll(4050, 5, 1_400_000), { monthlySYP: 4253, costSYP: 35_725_200_000 });
console.log('Payroll recurrence and monthly rounding passed');
