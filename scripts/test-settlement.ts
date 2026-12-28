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
