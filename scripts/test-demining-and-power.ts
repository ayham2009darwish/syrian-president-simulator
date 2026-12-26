import { createInitialGameState } from '../src/lib/engine/baseline';
import { executeTurnLifecycle, getDefaultTurnDirectives } from '../src/lib/engine/turn-manager';
import assert from 'node:assert/strict';
import { calculateTurnBudget } from '../src/lib/stores/draft-store';
import { applyDemining, quoteDemining } from '../src/lib/engine/spatial';
import { validatePlayerLegalDirectives } from './endings-legal-play';

console.log('=== TEST 1: Clearance of residual risk, proportional billing and service recovery ===');
const state1 = createInitialGameState(100);
for (const risk of [0, 1, 5, 8, 9, 16, 50, 100]) {
  const opening = createInitialGameState(100);
  const target = opening.governorates.damascus;
  target.mineSaturationPct = risk;
  const before = target.reconstructionScore;
  const covered = Math.min(8, risk);
  const base = getDefaultTurnDirectives();
  const order = { ...base, deminingPriorityId: 'damascus' };
  const expected = quoteDemining(target);
  assert.equal(expected.clearedPercent, covered);
  assert.equal(expected.costUSD, covered * 2_500_000);
  assert.equal(expected.costSYP, covered * 1_000_000_000);
  if (risk) validatePlayerLegalDirectives(opening, order);
  else assert.throws(() => validatePlayerLegalDirectives(opening, order), /ineligible/);
  const without = executeTurnLifecycle(opening, base);
  const next = executeTurnLifecycle(opening, order);
  const governorate = next.governorates.damascus;
  assert.equal(governorate.mineSaturationPct, risk - covered);
  assert.equal(governorate.reconstructionScore, Math.min(1, before + covered * 0.003));
  assert.equal(next.commissions.demining.clearedPoints, covered);
  assert.equal(next.lastTurnAudit!.expendedUSD - without.lastTurnAudit!.expendedUSD, expected.costUSD);
  assert.equal(next.lastTurnAudit!.expendedSYP - without.lastTurnAudit!.expendedSYP, expected.costSYP);
  const budget = calculateTurnBudget(opening, order);
  const control = calculateTurnBudget(opening, base);
  assert.equal(budget.committedUSD - control.committedUSD, expected.costUSD);
  assert.equal(budget.committedSYP - control.committedSYP, expected.costSYP);
  const copy = structuredClone(opening.governorates);
  assert.equal(applyDemining(copy, 'damascus').clearedPercent, covered);
  assert.equal(copy.damascus.reconstructionScore, governorate.reconstructionScore);
  assert.equal(target.mineSaturationPct, risk);
}
{
  // Latakia starts at 8. Its strategic project covers four points first.
  const base = { ...getDefaultTurnDirectives(), provincialProjects: [state1.governorates.latakia.strategicProject.id] };
  const order = { ...base, deminingPriorityId: 'latakia' };
  validatePlayerLegalDirectives(state1, order);
  const without = executeTurnLifecycle(state1, base);
  const next = executeTurnLifecycle(state1, order);
  assert.equal(next.governorates.latakia.mineSaturationPct, 0);
  assert.equal(next.commissions.demining.clearedPoints, 8);
  assert.equal(next.lastTurnAudit!.expendedUSD - without.lastTurnAudit!.expendedUSD, 10_000_000);
  assert.equal(next.lastTurnAudit!.expendedSYP - without.lastTurnAudit!.expendedSYP, 4_000_000_000);
  assert.equal(next.governorates.latakia.unrepairedDamageUSD, without.governorates.latakia.unrepairedDamageUSD);
  const again = executeTurnLifecycle(next, order);
  assert.equal(again.commissions.demining.clearedPoints, 8);
}
console.log('PASS: all eight risk levels and same-turn project/clearance pricing.');

console.log(`\n=== TEST 2: Demining > 8% Valid Execution ===`);
const initHomsMines = state1.governorates['homs'].mineSaturationPct;
console.log(`Homs initial mine saturation: ${initHomsMines}%`);
const directivesValidDemining = getDefaultTurnDirectives();
directivesValidDemining.deminingPriorityId = 'homs';

const afterState2 = executeTurnLifecycle(state1, directivesValidDemining);
const homsAfterMines = afterState2.governorates['homs'].mineSaturationPct;
console.log(`Homs after valid demining: ${homsAfterMines}% (Expected: ${initHomsMines - 8}%)`);
if (homsAfterMines === initHomsMines - 8) {
  console.log('PASS: Homs demining reduced mines by 8%.');
} else {
  console.error('FAIL: Homs demining did not reduce by 8%');
  process.exit(1);
}

console.log(`\n=== TEST 3: Power Supply Boost on Single Governorate ===`);
const baseDir = getDefaultTurnDirectives();
const stateWithoutBoost = executeTurnLifecycle(state1, baseDir);

const boostDir = getDefaultTurnDirectives();
boostDir.powerBoostGovId = 'damascus';
const stateWithBoost = executeTurnLifecycle(state1, boostDir);

const govWithout = stateWithoutBoost.governorates['damascus'];
const govWith = stateWithBoost.governorates['damascus'];

console.log(`Blackout: without=${govWithout.dailyBlackoutHours}h, with=${govWith.dailyBlackoutHours}h (diff=${govWithout.dailyBlackoutHours - govWith.dailyBlackoutHours})`);
console.log(`PRRI: without=${govWithout.prri}, with=${govWith.prri} (diff=${govWithout.prri - govWith.prri})`);
console.log(`Reconstruction: without=${govWithout.reconstructionScore}, with=${govWith.reconstructionScore} (diff=${(govWith.reconstructionScore - govWithout.reconstructionScore).toFixed(2)})`);
console.log(`Trust: without=${stateWithoutBoost.macro.civicTrust}, with=${stateWithBoost.macro.civicTrust} (diff=${stateWithBoost.macro.civicTrust - stateWithoutBoost.macro.civicTrust})`);

if (
  govWithout.dailyBlackoutHours - govWith.dailyBlackoutHours === 4 &&
  govWithout.prri - govWith.prri === 6 &&
  Math.abs(govWith.reconstructionScore - govWithout.reconstructionScore - 0.03) < 0.001 &&
  stateWithBoost.macro.civicTrust - stateWithoutBoost.macro.civicTrust === 1
) {
  console.log('PASS: Power supply boost net effects applied accurately!');
} else {
  console.error('FAIL: Net power boost effects mismatch');
  process.exit(1);
}

console.log(`\n=== TEST 4: Full 40-Turn Campaign With Both Power Boosts and Demining ===`);
let runState = createInitialGameState(777);
for (let turn = 1; turn <= 40; turn++) {
  const dir = getDefaultTurnDirectives();
  dir.wageBumpPercent = 5;
  dir.gridCapExUSD = 25_000_000;
  dir.southernPolicy = 'HISTORIC_ACCORD';

  // Include residual contamination.
  const mineCandidate = Object.values(runState.governorates).find((g) => g.mineSaturationPct > 0);
  if (mineCandidate) {
    dir.deminingPriorityId = mineCandidate.id;
  }

  // Boost power in Aleppo or Damascus
  dir.powerBoostGovId = turn % 2 === 1 ? 'aleppo' : 'damascus';

  runState = executeTurnLifecycle(runState, dir);
  if (runState.isGameOver) {
    break;
  }
}

console.log(`Completed campaign result: turnNumber = ${runState.turnNumber}, isGameOver = ${runState.isGameOver}`);
if (runState.centuryEnding) {
  console.log(`SUCCESS! Reached century ending: ${runState.centuryEnding.titleAr}`);
  console.log(`Score: ${runState.centuryEnding.finalScore}/100`);
} else if (runState.failState) {
  console.error(`FAIL: Game ended unexpectedly in fail state: ${runState.failState.titleAr}`);
  process.exit(1);
}

console.log('\nALL VERIFICATION TESTS PASSED!');
