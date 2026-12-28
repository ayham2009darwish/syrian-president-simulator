import assert from 'node:assert/strict';
import { get } from 'svelte/store';
import { createInitialGameState as initial } from '../src/lib/engine/baseline';
import { executeTurnLifecycle, getDefaultTurnDirectives, previewTurn } from '../src/lib/engine/turn-manager';
import { canAffordEventOption, resolveEventOption } from '../src/lib/engine/events';
import { activeFacilityLocks, canSignFacility, iranCouponUSD } from '../src/lib/engine/facilities';
import { calculateTurnBudget, draftStore } from '../src/lib/stores/draft-store';
import { iranRepudiation } from '../src/lib/ui/panels/shared';
import type { GameState, TurnDirectives } from '../src/lib/engine/types';

const draft = (d: Partial<TurnDirectives> = {}) => ({ ...getDefaultTurnDirectives(), ...d });
function close(state: GameState, changes: Partial<TurnDirectives> = {}) {
  const d = draft(changes);
  const preview = previewTurn(state, d);
  const next = executeTurnLifecycle(state, d);
  assert.deepEqual(next.lastTurnAudit, preview.audit);
  assert.deepEqual(next.transactions, preview.transactions);
  return next;
}
function choose(s: GameState, id?: string) {
  const event = s.activeEvents[0];
  const option = event.options.find(o => (!id || id === o.id) && canAffordEventOption(s, o).ok);
  assert.ok(option, id);
  resolveEventOption(s, event.id, option.id);
  return s;
}
const loan = 'loan_imf_wb';
const imf = 'facility_imf_stabilization';
const iran = 'facility_iran_reschedule';
const revoke = 'REPUDIATE_IRAN_FORMAL';

{
  const s = initial(126);
  const pledged = close(s, { executedMortgageIds: s.sovereignMortgages.map(m => m.id) });
  const crisis = close(choose(pledged, 'opt_absorb'));
  const event = crisis.activeEvents[0];
  const pledge = event.options.find(o => o.id === 'opt_asset_mortgage')!;
  assert.match(canAffordEventOption(crisis, pledge).reasonAr!, /مرهون/);
  const snapshot = JSON.stringify(crisis);
  resolveEventOption(crisis, event.id, pledge.id);
  assert.equal(JSON.stringify(crisis), snapshot);
  assert.equal(canAffordEventOption(s, pledge).ok, true);
  s.macro.sovereignDebtUSD = 0;
  assert.equal(canAffordEventOption(s, pledge).ok, false);
  choose(crisis, 'opt_sovereign_defiance');
  const request = draft({ signedLoanIds: [loan] });
  assert.equal(calculateTurnBudget(crisis, request).initialUSD, crisis.macro.reservesUSD);
  const blocked = close(crisis, request);
  assert.deepEqual(blocked.foreignLoans, crisis.foreignLoans);
  while (blocked.activeEvents.length) choose(blocked);
  assert.ok(close(blocked, request).foreignLoans.find(l => l.id === loan)!.isSigned);
}
{
  let state = initial(12345);
  for (let i = 1; i <= 4; i++) {
    state = close(state, { gridCapExUSD: 0, dieselSmuggling: 'CRACKDOWN', signedFacilityIds: i === 1 ? [imf] : [] });
    while (state.activeEvents.length) choose(state);
    assert.equal(activeFacilityLocks(state).dieselTurnsLeft, 4 - i);
    assert.equal(draftStore.setFieldGuarded(state, 'dieselSmuggling', 'PERMISSIVE').applied, i === 4);
  }
  draftStore.reset();
}
{
  const s = initial(26);
  const sign = draft({signedFacilityIds: [iran]});
  const cancel = draft({activePoliticalActions: [revoke]});
  const conflict = { ...cancel, signedFacilityIds: [iran] };
  const cancelled = close(s, cancel);
  assert.equal(canSignFacility(s, iran, 100, conflict).ok, false);
  assert.deepEqual(close(s, conflict).macro, cancelled.macro);
  choose(cancelled, 'opt_absorb');
  assert.equal(canSignFacility(cancelled, iran, 100).ok, false);
  assert.deepEqual(close(cancelled, sign).macro, close(cancelled).macro);
  for (const [state, coupon] of [[s, 25], [choose(close(s, sign), 'opt_absorb'), 10]] as const) {
    const card = iranRepudiation(iranCouponUSD(state));
    assert.ok(card.descAr.includes('$' + coupon + 'M'));
    assert.ok(card.effectsAr.some(e => e.text.includes('$' + coupon + 'M')));
    assert.equal(close(state).lastTurnAudit!.iranOilCouponUSD, coupon * 1e6);
    assert.equal(close(state, cancel).lastTurnAudit!.iranOilCouponUSD, 0);
  }
  for (const signFirst of [true, false]) {
    draftStore.reset();
    if (signFirst) draftStore.toggleFacility(iran);
    draftStore.togglePoliticalAction(revoke);
    if (!signFirst) draftStore.toggleFacility(iran);
    assert.deepEqual(get(draftStore).signedFacilityIds, []);
  }
  draftStore.reset();
}
console.log('PASS creditor collateral and freeze, IMF timer, oil credit eligibility and pricing');

{
  const s = initial();
  const martial = draft({ activePoliticalActions: ['MARTIAL_LAW'] });
  const control = close(s);
  const declared = close(s, martial);
  assert.equal(control.macro.civicTrust - declared.macro.civicTrust, 12);
  assert.equal(control.macro.nationalRRI - declared.macro.nationalRRI, 12);
  for (const id of Object.keys(s.governorates)) {
    assert.equal(control.governorates[id].prri - declared.governorates[id].prri, 12);
  }
  choose(declared, 'opt_absorb');
  const kept = close(declared, martial);
  const lifted = close(declared);
  assert.equal(kept.macro.civicTrust, declared.macro.civicTrust - 4);
  assert.equal(lifted.macro.civicTrust, declared.macro.civicTrust + 2);
  assert.equal(lifted.macro.nationalRRI - kept.macro.nationalRRI, 6);
  s.macro.nationalRRI = 89;
  for (const gov of Object.values(s.governorates)) gov.prri = 89;
  assert.ok(close(s).isGameOver);
  assert.equal(close(s, martial).isGameOver, false);
  s.flags.Martial_Law_Active = 1;
  assert.equal(close(s, martial).macro.nationalRRI, 84);
  assert.equal(close(s).macro.nationalRRI, 90);
}
{
  const s = initial();
  s.ministries = Object.fromEntries(Object.entries(s.ministries).reverse());
  const control = close(s);
  const seats = close(s, {activePoliticalActions: ['OPPOSITION_SEATS']});
  assert.deepEqual(Object.values(seats.ministries).filter(m => m.isOpposition).map(m => m.id).sort(), ['economy', 'local_admin']);
  for (const id of ['local_admin', 'economy']) {
    assert.equal(seats.ministries[id].performance!.independence - control.ministries[id].performance!.independence, 5);
  }
  const admin = (g: GameState) => g.transactions!.find(t => t.category === 'administration')!.amount;
  assert.equal(admin(seats) - admin(control), 1.8e9);
  assert.equal(admin(close(choose(seats, 'opt_absorb'))) - admin(close(choose(control, 'opt_absorb'))), 1.8e9);
}
console.log('PASS martial activation, maintenance and lifting, independent appointments and cost');
