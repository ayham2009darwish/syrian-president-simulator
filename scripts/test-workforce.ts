import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { staffingQuote } from '../src/lib/engine/workforce';
import { getDefaultTurnDirectives, simulateTurnTransitions } from '../src/lib/engine/turn-manager';
let s = createInitialGameState();
for (let i = 0; i < 12; i++) {
  const { paid, workforce } = staffingQuote(s, 'PRUNE_CIVIL_SERVICE', 4050);
  assert.equal(paid, 1_400_000 - Math.min(10, i + 1) * 7000);
  assert.equal(workforce.units.reduce((n, u) => n + u.actualEmployees, 0), 1_330_000);
  s.workforce = workforce;
  s.macro.civilServiceHeadcount = paid;
}
assert.equal(s.workforce!.programSYP, 0);
const before = s.governorates.aleppo.activeHospitalsPct;
s = simulateTurnTransitions(s, { ...getDefaultTurnDirectives(), workforceStrategy: 'RETIRE' });
assert.equal(s.workforce!.capacity, .95);
assert.ok(s.governorates.aleppo.activeHospitalsPct < before);
assert.equal(s.workforce!.displaced + s.workforce!.retirees, 66_500);
const trained = staffingQuote(s, 'RETRAIN', 4050);
assert.ok(trained.workforce.capacity > .95 && trained.workforce.displaced < s.workforce!.displaced);
assert.ok(staffingQuote(s, 'RECRUIT', 4050).paid > s.macro.civilServiceHeadcount!);
console.log('Staffing conservation, audit exhaustion, job transitions and service effects passed.');
