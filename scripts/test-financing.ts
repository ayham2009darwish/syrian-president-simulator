import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { getDefaultTurnDirectives, executeTurnLifecycle } from '../src/lib/engine/turn-manager';
import { calculateTurnBudget } from '../src/lib/stores/draft-store';
import { resolveEventOption } from '../src/lib/engine/events';
import { ALL_EVENTS } from '../src/lib/engine/deck';

for (const reason of ['PC', 'Paris', 'same-turn Paris']) {
  const opening = createInitialGameState(1);
  const control = getDefaultTurnDirectives();
  if (reason === 'PC') opening.macro.politicalCapital = 0;
  if (reason === 'Paris') opening.flags.Debt_Repudiated_Paris = 1;
  if (reason === 'same-turn Paris') control.activePoliticalActions = ['REPUDIATE_PARIS'];
  const request = { ...control, signedLoanIds: ['loan_imf_wb', 'loan_gulf_swf'] };
  const expected = executeTurnLifecycle(opening, control);
  const rejected = executeTurnLifecycle(opening, request);
  assert.deepEqual(rejected.macro, expected.macro, 'rejected financing changed balances: ' + reason);
  assert.deepEqual(rejected.lastTurnAudit, expected.lastTurnAudit);
  assert.deepEqual(rejected.foreignLoans, expected.foreignLoans);
  if (reason !== 'PC') {
    assert.equal(calculateTurnBudget(opening, request).initialUSD, opening.macro.reservesUSD);
  }
}

{
  const opening = createInitialGameState(2);
  const d = getDefaultTurnDirectives();
  d.activePoliticalActions = ['REPUDIATE_PARIS', 'REPUDIATE_RUSSIA'];
  d.signedLoanIds = ['loan_eastern_credit', 'loan_eastern_credit'];
  const n = executeTurnLifecycle(opening, d);
  assert.equal(n.macro.sovereignDebtUSD, 350_000_000);
  assert.equal(n.lastTurnAudit!.debtServiceUSD, 0, 'signing must not restore a legacy coupon');
  const next = executeTurnLifecycle(n, getDefaultTurnDirectives());
  assert.equal(next.lastTurnAudit!.debtServiceUSD, 7_000_000, 'eastern credit interest only');
  d.signedLoanIds.pop();
  assert.deepEqual(executeTurnLifecycle(opening, d), n, 'duplicate signatures are folded');
}

{
  const opening = createInitialGameState(3);
  opening.macro.politicalCapital = 10;
  const d = getDefaultTurnDirectives();
  d.dieselSmuggling = 'CRACKDOWN';
  d.signedFacilityIds = [
    'facility_imf_stabilization', 'facility_imf_stabilization', 'facility_iran_reschedule',
  ];
  const n = executeTurnLifecycle(opening, d);
  assert.equal(n.lastTurnAudit!.facilityInflowUSD, 200_000_000, 'one tranche only');
  assert.equal(n.lastTurnAudit!.iranOilCouponUSD, 25_000_000, 'no unfunded rescheduling benefit');
}

{
  const s = createInitialGameState(4);
  const id = 'event_25_cement_cartel';
  const other = ALL_EVENTS.find(card => card.id === 'event_01_grain_corridor')!;
  s.activeEvents = [ALL_EVENTS.find(card => card.id === id)!, other];
  resolveEventOption(s, id, 'opt_rehab_state_cement_factory');
  assert.equal(s.macro.reservesUSD, 270_000_000);
  const loaded = JSON.parse(JSON.stringify(s));
  const once = structuredClone(loaded);
  resolveEventOption(loaded, id, 'opt_rehab_state_cement_factory');
  resolveEventOption(loaded, id, 'opt_cement_raid_confiscate');
  assert.deepEqual(loaded, once);
  assert.deepEqual(loaded.activeEvents.map((e: {id: string}) => e.id), [other.id]);
}
console.log('PASS: rejected/duplicate loans, legacy interest, tranches, one-shot crisis settlement');
