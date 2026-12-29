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

import { buildReviewGroups } from '../src/lib/ui/flow/review-items';
import { carryForward } from '../src/lib/engine/directives';
import { repaymentLeverage } from '../src/lib/engine/financing';
const review = (s: GameState, d: TurnDirectives) => buildReviewGroups(s, d).flatMap(g => g.items);
const charge = (s: GameState, category: string, currency = 'USD') => s.transactions!
  .filter(t => t.category === category && t.account === (currency === 'USD' ? 'reservesUSD' : 'treasurySYP')).reduce((n, t) => n + t.amount, 0);
const gulf = 'loan_gulf_swf', east = 'loan_eastern_credit';
const commission = 'ANTI_CORRUPTION_COMMISSION', portal = 'PROPERTY_RESTITUTION_PORTAL';
const council = 'TRIBAL_CUSTOMS_COUNCIL', sweep = 'SMUGGLING_BORDER_SWEEP', hearing = 'CABINET_HEARING';
{
  const open = draft({ activePoliticalActions: [commission, portal, council, sweep] });
  const s = choose(close(initial(), open), 'opt_absorb');
  assert.equal(s.macro.politicalCapital, 5);
  const carried = carryForward(open);
  assert.ok(calculateTurnBudget(s, carried).blockingReasons.some(reason => reason.includes('الحدود')));
  for (const extra of [{ populistGrant: true }, { activePoliticalActions: [sweep, hearing] }, { activePoliticalActions: [hearing, sweep] }]) {
    const d = { ...carried, ...extra };
    const plan = calculateTurnBudget(s, d);
    assert.equal(plan.overBudget, false);
    assert.equal(plan.remainingPC, 1);
    const n = close(s, d);
    assert.equal(charge(n, 'sweep'), 15e6);
    assert.equal(n.macro.politicalCapital, 1);
    assert.equal(charge(n, 'allowance', 'SYP'), extra.populistGrant ? 7.5e9 : 0);
    const control = close(s, { ...d, activePoliticalActions: d.activePoliticalActions.filter(a => a !== sweep) });
    assert.equal(control.macro.systemicCorruption - n.macro.systemicCorruption, 4);
  }
}
{
  const s = choose(close(choose(close(initial()), 'opt_swap')), 'opt_oem_repair');
  assert.equal(s.macro.politicalCapital, 35);
  for (const action of ['FOREIGN_LIQUIDATION', 'SETTLEMENT_80_20'] as const) {
    const ab = draft({ activePoliticalActions: [commission, portal],
      oligarchDecisions: { syriatel_mtn: action, marota_city: 'NATIONALIZE_SOE' } });
    const ba = { ...ab, oligarchDecisions: Object.fromEntries(Object.entries(ab.oligarchDecisions).reverse()) };
    const n = close(s, ab);
    assert.deepEqual(close(s, ba), n);
    assert.equal(calculateTurnBudget(s, ab).remainingPC, n.macro.politicalCapital);
    assert.equal(charge(n, 'assets'), action === 'FOREIGN_LIQUIDATION' ? 520e6 : 350e6);
    assert.equal(charge(n, 'assets', 'SYP'), action === 'FOREIGN_LIQUIDATION' ? 0 : 40e9);
    const short = { ...ab, oligarchDecisions: { syriatel_mtn: action } };
    const b = calculateTurnBudget(s, short);
    assert.equal(b.initialUSD, s.macro.reservesUSD);
    assert.ok(b.overBudget);
    assert.equal(charge(close(s, short), 'assets'), 0);
  }
  for (const asset of s.confiscatedAssets) {
    assert.equal(charge(close(s, { oligarchDecisions: { [asset.id]: 'FOREIGN_LIQUIDATION' } }), 'assets'), asset.liquidationYieldUSD);
  }
}
{
  const s = choose(close(initial(26), { signedLoanIds: [loan, east] }), 'opt_absorb');
  assert.equal(s.macro.politicalCapital, 15);
  const queued = draft({ activePoliticalActions: [council], terminatedLoanIds: [east] });
  assert.equal(calculateTurnBudget(s, queued).remainingPC, 7);
  const request = { ...queued, signedLoanIds: [gulf], dollarAuctionUSD: 700e6 };
  const b = calculateTurnBudget(s, request);
  assert.ok(b.overBudget);
  assert.equal(b.remainingUSD, s.macro.reservesUSD - 1085e6);
  assert.equal(b.loanIds.length, 0);
  assert.match(review(s, request).find(i => i.id === 'loan_' + gulf)!.costText!, /مرفوض/);
  const control = { ...request, activePoliticalActions: [] };
  assert.equal(calculateTurnBudget(s, control).overBudget, false);
  assert.equal(charge(close(s, control), 'loan'), 400e6);
}
{
  const s = choose(close(initial(917), { dollarAuctionUSD: 155e6 }), 'opt_absorb');
  const aleppo = s.governorates.aleppo.strategicProject;
  for (const funds of [{ signedFacilityIds: [imf] }, { signedLoanIds: [gulf] }, {}]) {
    const d = draft({ ...funds, dieselSmuggling: 'CRACKDOWN', provincialProjects: [aleppo.id] });
    const financed = Boolean(funds.signedFacilityIds || funds.signedLoanIds);
    assert.equal(calculateTurnBudget(s, d).overBudget, !financed);
    const n = close(s, d);
    assert.equal(n.governorates.aleppo.strategicProject.isExecuted, financed);
    assert.equal(charge(n, 'projects'), financed ? aleppo.costUSD : 0);
    assert.equal(charge(n, 'projects', 'SYP'), financed ? aleppo.costSYP : 0);
    assert.equal(charge(n, 'facilities'), funds.signedFacilityIds ? 200e6 : 0);
  }
}
{
  const s = choose(close(initial(917), { dollarAuctionUSD: 50e6, signedLoanIds: [loan] }), 'opt_absorb');
  const baseline = draft({ gridCapExUSD: 50e6, importSurge: true, powerBoostGovId: 'hama',
    provincialProjects: [s.governorates.idlib.strategicProject.id], golanBorderStance: 'UN_LIAISON' });
  const hire = { ...baseline, expatriateBrainGainIncentive: true };
  const n = close(s, hire);
  assert.equal(n.lastTurnAudit!.expendedUSD - close(s, baseline).lastTurnAudit!.expendedUSD, 20e6);
  while (n.activeEvents.length) choose(n);
  for (const x of [n, close(n, carryForward(hire))]) {
    const fees = x.transactions!.filter(t => t.category === 'experts');
    assert.deepEqual(fees.map(f => f.amount), [20e6, 3.5e9]);
    assert.ok(fees.every(f => f.recurring && f.balanceBefore - f.balanceAfter === f.amount));
  }
  const both = draft({ terminatedLoanIds: [loan, loan], extraDebtRepaymentUSD: 50e6 });
  const b = calculateTurnBudget(s, both);
  assert.equal(b.maxDebtRepaymentUSD, 0);
  assert.equal(b.remainingUSD, s.macro.reservesUSD - 535e6);
  assert.equal(charge(close(s, both), 'principal'), 0);
  for (const [amount, gain] of [[50, 0], [100, 2], [150, 2]]) {
    const paid = close(s, { extraDebtRepaymentUSD: amount * 1e6 });
    assert.equal(paid.macro.sovereignLeverage - s.macro.sovereignLeverage, gain);
    assert.equal(paid.lastTurnAudit!.repaymentLeverage, gain);
  }
  assert.equal(repaymentLeverage(150e6, 64), 1);
  const poor = choose(close(initial(917), { dollarAuctionUSD: 155e6 }), 'opt_absorb');
  assert.equal(charge(close(poor, { expatriateBrainGainIncentive: true }), 'experts'), 0);
}
{
  const s = initial();
  for (const dollarAuctionUSD of [50e6, 100e6, 200e6]) {
    const auction = close(s, { dollarAuctionUSD });
    assert.equal(auction.lastTurnAudit!.auctionAbsorbedSYP, s.macro.m2MoneySupplySYP - auction.macro.m2MoneySupplySYP);
  }
}
console.log('PASS political order, asset proceeds, tranche funding, expert fees, buybacks, leverage and auction');
