import assert from 'node:assert/strict';
import { createInitialGameState as initial } from '../src/lib/engine/baseline';
import { calculateTurnBudget } from '../src/lib/engine/budget';
import { ALL_EVENTS, FOOD_EVENTS } from '../src/lib/engine/deck';
import { carryForward } from '../src/lib/engine/directives';
import { drawEventsForTurn, resolveEventOption } from '../src/lib/engine/events';
import {
  closeFoodInspection, foodFile, foodRegister, quoteFoodInspection, validFoodInspection,
  type FoodInspection, type FoodVenue,
} from '../src/lib/engine/food-safety';
import { PRNG } from '../src/lib/engine/prng';
import {
  executeTurnLifecycle, getDefaultTurnDirectives, previewTurn, simulateTurnTransitions,
} from '../src/lib/engine/turn-manager';

const base = getDefaultTurnDirectives();
const inspect: FoodInspection = { province: 'aleppo', venue: 'factory', action: 'inspect' };
const verify: FoodInspection = { ...inspect, action: 'verify' };
const seed = initial();
for (const value of [null, [], 0, {}, { ...inspect, province: 'missing' }, { ...inspect, action: 'constructor' },
  { ...inspect, venue: '__proto__' }, { ...inspect, venue: ['bakery'] }]) {
  assert.equal(validFoodInspection(value), false);
}
assert.ok(validFoodInspection(inspect));
assert.equal(foodRegister(seed).length, Object.keys(seed.governorates).length * 4);
assert.equal(quoteFoodInspection(seed, verify), null);
assert.equal(calculateTurnBudget(seed, { ...base, foodInspection: verify }).overBudget, true);
assert.equal(quoteFoodInspection(seed, inspect)?.costSYP, 90e6);

// A routine sample and an unfounded complaint both close without rewards.
for (const [venue, result] of [['restaurant', 'clean'], ['bakery', 'dismissed']] as const) {
  const s = initial();
  const old = structuredClone(s.macro);
  const order = { ...inspect, venue };
  closeFoodInspection(s, order);
  assert.equal(foodFile(s, order).status, result);
  assert.deepEqual(s.macro, old);
  assert.equal(quoteFoodInspection(s, inspect), null, 'one field team per turn');
  s.turnNumber++;
  for (const action of ['inspect', 'recall', 'verify'] as const) {
    assert.equal(quoteFoodInspection(s, { ...order, action }), null);
  }
}

// The preview, settlement and the treasury receipt must agree for each stage.
function commit(s: ReturnType<typeof initial>, order: FoodInspection, cost: number) {
  const d = { ...base, foodInspection: order };
  const without = simulateTurnTransitions(s, base);
  const snapshot = JSON.stringify(s);
  const forecast = previewTurn(s, d);
  assert.equal(JSON.stringify(s), snapshot, 'no pre-emptive inspection during preview');
  const next = executeTurnLifecycle(s, d);
  assert.equal(carryForward(d).foodInspection, undefined);
  assert.equal(calculateTurnBudget(s, d).committedSYP - calculateTurnBudget(s, base).committedSYP, cost);
  assert.equal(forecast.summary.treasurySYP.projected, next.macro.treasurySYP);
  assert.equal(forecast.summary.civicTrust.projected, next.macro.civicTrust);
  assert.equal(forecast.summary.politicalCapital.projected, next.macro.politicalCapital);
  assert.equal(forecast.economy?.healthPct, next.economy?.healthPct);
  assert.equal(next.macro.treasurySYP, without.macro.treasurySYP - cost);
  const receipt = next.transactions!.filter(x => x.category === 'inspection');
  assert.equal(receipt.length, 1);
  assert.equal(receipt[0].amount, cost);
  assert.equal(receipt[0].recurring, false);
  assert.equal(receipt[0].relatedDecisionId, order.province);
  assert.equal(next.governorates[order.province].activeHospitalsPct, without.governorates[order.province].activeHospitalsPct);
  assert.equal(next.lastTurnAudit!.operatingExpendedSYP - without.lastTurnAudit!.operatingExpendedSYP, cost);
  return next;
}

const opened = commit(initial(), inspect, 90e6);
assert.equal(foodFile(opened, inspect).status, 'pending');
assert.equal(foodFile(opened, inspect).atRisk, false, 'one full response turn');
assert.equal(quoteFoodInspection(opened, inspect), null);
assert.equal(quoteFoodInspection(opened, { ...inspect, action: 'recall' }), null);
const restored = JSON.parse(JSON.stringify(opened));
const noReview = simulateTurnTransitions(restored, base);
const fixed = commit(restored, verify, 45e6);
assert.equal(foodFile(fixed, inspect).status, 'verified');
assert.equal(fixed.macro.civicTrust, noReview.macro.civicTrust + 1);
assert.equal(fixed.macro.politicalCapital, noReview.macro.politicalCapital + 1);
assert.equal(fixed.economy!.regions.aleppo.health, noReview.economy!.regions.aleppo.health + 2);
assert.equal(fixed.statistics!.at(-1)?.trust, fixed.macro.civicTrust);
const weighted = Object.entries(fixed.economy!.regions).reduce((sum, [id, r]) =>
  sum + r.health * fixed.governorates[id].population / fixed.economy!.population, 0);
assert.ok(Math.abs(fixed.economy!.healthPct - weighted) < 1e-8);
assert.equal(quoteFoodInspection(fixed, verify), null);
assert.deepEqual(simulateTurnTransitions(fixed, { ...base, foodInspection: verify }).transactions,
  simulateTurnTransitions(fixed, base).transactions);

// Objections take the same field team's time and are decided on the evidence.
// An overturned citation earns no budget, political or health benefit.
for (const [province, venue, result] of [
  ['damascus', 'factory', 'annulled'], ['quneitra', 'restaurant', 'verified'],
] as const) {
  const start = commit(initial(1), { province, venue, action: 'inspect' }, 90e6);
  assert.equal(foodFile(start, { province, venue }).appeal, true);
  const review = { province, venue, action: 'verify' } as const;
  const end = commit(start, review, 45e6);
  assert.equal(foodFile(end, review).status, result);
  const control = simulateTurnTransitions(start, base);
  const earned = Number(result === 'verified');
  assert.equal(end.macro.civicTrust, control.macro.civicTrust + earned);
  assert.equal(end.economy!.regions[province].health, control.economy!.regions[province].health + 2 * earned);
  assert.equal(quoteFoodInspection(end, review), null);
}

// A hazardous lot must first be withdrawn. A second verified file in the
// same province is not a second political bonus.
const bakery: FoodInspection = { province: 'homs', venue: 'bakery', action: 'inspect' };
const flagged = commit(initial(), bakery, 90e6);
assert.equal(quoteFoodInspection(flagged, { ...bakery, action: 'verify' }), null);
const recalled = commit(flagged, { ...bakery, action: 'recall' }, 180e6);
assert.equal(foodFile(recalled, bakery).status, 'recalled');
assert.equal(foodFile(recalled, bakery).atRisk, false);
assert.equal(quoteFoodInspection(recalled, { ...bakery, action: 'recall' }), null);
assert.equal(foodFile(commit(recalled, { ...bakery, action: 'verify' }, 45e6), bakery).status, 'verified');
const hama = initial();
for (const venue of ['restaurant', 'warehouse'] as const) {
  closeFoodInspection(hama, { ...inspect, province: 'hama', venue });
  hama.turnNumber++;
  closeFoodInspection(hama, { ...verify, province: 'hama', venue });
  assert.equal(foodFile(hama, { province: 'hama', venue }).status, 'verified');
  hama.turnNumber++;
}
assert.equal(hama.macro.politicalCapital, seed.macro.politicalCapital + 1);
assert.equal(hama.macro.civicTrust, seed.macro.civicTrust + 1);

// Each venue enters the stochastic pool only for its own outstanding risk.
// Retire unrelated cards to force a deterministic draw and settlement.
for (const event of FOOD_EVENTS) {
  const venue = event.id.slice('event_food_'.length) as FoodVenue;
  const s = initial();
  const chosen = foodRegister(s).find(f => {
    if (f.venue !== venue) return false;
    const trial = initial();
    closeFoodInspection(trial, { ...f, action: 'inspect' });
    return foodFile(trial, f).status === 'pending';
  })!;
  assert.ok(chosen);
  closeFoodInspection(s, { province: chosen.province, venue, action: 'inspect' });
  s.turnNumber = 4;
  assert.deepEqual(FOOD_EVENTS.filter(c => c.triggerCondition!(s)), [event]);
  for (const card of ALL_EVENTS) if (card.id !== event.id) s.flags['event_resolved_' + card.id] = 1;
  assert.equal(drawEventsForTurn(s, new PRNG(17))[0].id, event.id);
  const timely = structuredClone(s);
  closeFoodInspection(timely, { province: chosen.province, venue, action: foodFile(s, chosen).needsRecall ? 'recall' : 'verify' });
  assert.equal(event.triggerCondition!(timely), false);
  resolveEventOption(s, event.id, event.options[1].id);
  assert.equal(foodFile(s, chosen).atRisk, false);
  assert.equal(foodFile(s, chosen).status, 'pending', 'crisis response is not a field review');
}

const delayed = initial();
delayed.turnNumber = 8;
const complaint = { ...inspect, venue: 'bakery' as const };
delayed.governorates.aleppo.dailyBlackoutHours = 21;
delayed.governorates.aleppo.prri = 61;
assert.equal(foodFile(delayed, complaint).atRisk, true);
delayed.governorates.aleppo.dailyBlackoutHours = 20;
assert.equal(foodFile(delayed, complaint).atRisk, false);
console.log('Food safety passed: 56 files, clean and unfounded reports, billing, recall, verification, saved evidence and four conditional crises.');
