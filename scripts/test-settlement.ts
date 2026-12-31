import assert from 'node:assert/strict';
import { get } from 'svelte/store';
import { validatePlayerLegalDirectives as validate } from './endings-legal-play';
import { decreePcCost } from '../src/lib/ui/decrees/decree-meta';
import { buildReviewGroups } from '../src/lib/ui/flow/review-items';
import { carryForward } from '../src/lib/engine/directives';
import { repaymentLeverage } from '../src/lib/engine/financing';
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
  assert.throws(() => validate(crisis, request), /signedLoanIds/);
  const blocked = close(crisis, request);
  assert.deepEqual(blocked.foreignLoans, crisis.foreignLoans);
  while (blocked.activeEvents.length) choose(blocked);
  validate(blocked, request);
  assert.ok(close(blocked, request).foreignLoans.find(l => l.id === loan)!.isSigned);
}
{
  let state = initial(12345);
  for (let i = 1; i <= 4; i++) {
    state = close(state, { gridCapExUSD: 0, dieselSmuggling: 'CRACKDOWN', signedFacilityIds: i === 1 ? [imf] : [] });
    while (state.activeEvents.length) choose(state);
    assert.equal(activeFacilityLocks(state).dieselTurnsLeft, 4 - i);
    const reviewItem = buildReviewGroups(state, draft({ dieselSmuggling: 'CRACKDOWN' }))
      .flatMap(group => group.items).find(item => item.id === 'dieselSmuggling');
    assert.equal(reviewItem?.locked, i < 4);
    const switchOff = draft({ gridCapExUSD: 0, dieselSmuggling: 'PERMISSIVE' });
    if (i < 4) assert.throws(() => validate(state, switchOff), /CRACKDOWN lock/);
    else validate(state, switchOff);
    assert.equal(draftStore.setFieldGuarded(state, 'dieselSmuggling', 'PERMISSIVE').applied, i === 4);
  }
  draftStore.reset();
}
{
  const s = initial(26);
  const sign = draft({signedFacilityIds: [iran]});
  const cancel = draft({activePoliticalActions: [revoke]});
  const conflict = { ...cancel, signedFacilityIds: [iran] };
  validate(s, sign);
  validate(s, cancel);
  assert.throws(() => validate(s, conflict), /signedFacilityIds/);
  const cancelled = close(s, cancel);
  assert.equal(canSignFacility(s, iran, 100, conflict).ok, false);
  assert.deepEqual(close(s, conflict).macro, cancelled.macro);
  choose(cancelled, 'opt_absorb');
  assert.equal(canSignFacility(cancelled, iran, 100).ok, false);
  assert.throws(() => validate(cancelled, sign), /signedFacilityIds/);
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

const review = (s: GameState, d: TurnDirectives) => buildReviewGroups(s, d).flatMap(g => g.items);
const charge = (s: GameState, category: string, currency = 'USD') => s.transactions!
  .filter(t => t.category === category && t.account === (currency === 'USD' ? 'reservesUSD' : 'treasurySYP')).reduce((n, t) => n + t.amount, 0);
const gulf = 'loan_gulf_swf', east = 'loan_eastern_credit';
const commission = 'ANTI_CORRUPTION_COMMISSION', portal = 'PROPERTY_RESTITUTION_PORTAL';
const council = 'TRIBAL_CUSTOMS_COUNCIL', sweep = 'SMUGGLING_BORDER_SWEEP', hearing = 'CABINET_HEARING';
{
  const open = draft({ activePoliticalActions: [commission, portal, council, sweep], borderSweepRecurring: true });
  const opening = initial();
  opening.macro.politicalCapital -= 3; // Keep 5 spendable after the opening recovery.
  const s = choose(close(opening, open), 'opt_absorb');
  assert.equal(s.macro.politicalCapital, 5);
  const carried = carryForward(open);
  assert.throws(() => validate(s, carried), /over-budget/);
  assert.ok(decreePcCost(hearing) <= calculateTurnBudget(s, carried).remainingPC);
  assert.ok(calculateTurnBudget(s, carried).blockingReasons.some(reason => reason.includes('الحدود')));
  for (const extra of [{ populistGrant: true }, { activePoliticalActions: [sweep, hearing] }, { activePoliticalActions: [hearing, sweep] }]) {
    const d = { ...carried, ...extra };
    validate(s, d);
    const plan = calculateTurnBudget(s, d);
    assert.equal(plan.overBudget, false);
    assert.equal(plan.remainingPC, 1);
    const n = close(s, d);
    assert.equal(charge(n, 'sweep'), 15e6);
    assert.equal(n.lastTurnAudit?.politicalRecoveryPC, 3);
    assert.equal(n.macro.politicalCapital, 4);
    assert.equal(charge(n, 'allowance', 'SYP'), extra.populistGrant ? 7.5e9 : 0);
    const control = close(s, { ...d, activePoliticalActions: d.activePoliticalActions.filter(a => a !== sweep) });
    assert.equal(control.macro.systemicCorruption - n.macro.systemicCorruption, 4);
  }
}
{
  const s = choose(close(choose(close(initial(16)), 'opt_swap')), 'opt_oem_repair');
  assert.equal(s.macro.politicalCapital, 35);
  for (const action of ['FOREIGN_LIQUIDATION', 'SETTLEMENT_80_20'] as const) {
    const ab = draft({ activePoliticalActions: [commission, portal],
      oligarchDecisions: { syriatel_mtn: action, marota_city: 'NATIONALIZE_SOE' } });
    const ba = { ...ab, oligarchDecisions: Object.fromEntries(Object.entries(ab.oligarchDecisions).reverse()) };
    validate(s, ab);
    validate(s, ba);
    const n = close(s, ab);
    assert.deepEqual(close(s, ba), n);
    assert.equal(calculateTurnBudget(s, ab).remainingPC, n.macro.politicalCapital - (n.lastTurnAudit?.politicalRecoveryPC ?? 0));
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
  const opening = initial(26);
  opening.macro.politicalCapital -= 3;
  const s = choose(close(opening, { signedLoanIds: [loan, east] }), 'opt_absorb');
  assert.equal(s.macro.politicalCapital, 15);
  const queued = draft({ activePoliticalActions: [council], terminatedLoanIds: [east] });
  assert.equal(calculateTurnBudget(s, queued).remainingPC, 7);
  const request = { ...queued, signedLoanIds: [gulf], dollarAuctionUSD: 700e6 };
  assert.throws(() => validate(s, request), /signedLoanIds/);
  const b = calculateTurnBudget(s, request);
  assert.ok(b.overBudget);
  assert.equal(b.remainingUSD, s.macro.reservesUSD - 1085e6);
  assert.equal(b.loanIds.length, 0);
  assert.match(review(s, request).find(i => i.id === 'loan_' + gulf)!.costText!, /مرفوض/);
  const control = { ...request, activePoliticalActions: [] };
  validate(s, control);
  assert.equal(calculateTurnBudget(s, control).overBudget, false);
  assert.equal(charge(close(s, control), 'loan'), 400e6);
}
{
  const s = choose(close(initial(917), { dollarAuctionUSD: 155e6 }), 'opt_absorb');
  const aleppo = s.governorates.aleppo.strategicProject;
  for (const funds of [{ signedFacilityIds: [imf] }, { signedLoanIds: [gulf] }, {}]) {
    const d = draft({ ...funds, dieselSmuggling: 'CRACKDOWN', provincialProjects: [aleppo.id] });
    const financed = Boolean(funds.signedFacilityIds || funds.signedLoanIds);
    if (financed) validate(s, d);
    else assert.throws(() => validate(s, d), /over-budget/);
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
  validate(s, hire);
  const n = close(s, hire);
  assert.equal(n.lastTurnAudit!.expendedUSD - close(s, baseline).lastTurnAudit!.expendedUSD, 20e6);
  while (n.activeEvents.length) choose(n);
  for (const x of [n, close(n, carryForward(hire))]) {
    const fees = x.transactions!.filter(t => t.category === 'experts');
    assert.deepEqual(fees.map(f => f.amount), [20e6, 3.5e9]);
    assert.ok(fees.every(f => f.recurring && f.balanceBefore - f.balanceAfter === f.amount));
  }
  const both = draft({ terminatedLoanIds: [loan, loan], extraDebtRepaymentUSD: 50e6 });
  assert.throws(() => validate(s, { ...both, terminatedLoanIds: [loan] }), /extraDebtRepaymentUSD/);
  validate(s, draft({terminatedLoanIds: [loan]}));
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

{
  const open = initial(26);
  const mortgages = open.sovereignMortgages.map(m => m.id);
  const jordan = choose(close(open, { partner: 'jordan' }), 'opt_absorb');
  const controls = draft({ executedMortgageIds: mortgages });
  const healthy = close(jordan, controls);
  assert.equal(healthy.lastTurnAudit!.tradeSettlement!.leverage, 37);
  assert.equal(charge(healthy, 'trade'), 4.65e6);
  const risk = { ...controls, signedLoanIds: [gulf] };
  const broken = close(jordan, risk);
  const breach = broken.lastTurnAudit!.tradeSettlement!;
  assert.deepEqual(breach, calculateTurnBudget(jordan, risk).tradeSettlement);
  assert.deepEqual(breach.reasons, ['leverage']);
  assert.deepEqual(breach.suspended, ['jordan']);
  assert.equal(breach.withheldUSD, 4.65e6);
  assert.equal(breach.leverage, 29);
  assert.equal(charge(broken, 'trade'), 0);
  assert.equal(broken.relations!.trust.jordan, 47);
  const items = review(jordan, risk);
  assert.match(items.find(i => i.id === 'loan_' + gulf)!.note!, /−8.*29.*30/);
  assert.ok(items.filter(i => i.id.startsWith('mortgage_')).every(i => /−14.*−5.*الأردن/.test(i.note!)));
  const iraq = choose(close(open, { ...risk, partner: 'iraq' }), 'opt_absorb');
  const up = close(iraq, { extraDebtRepaymentUSD: 100e6 });
  assert.equal(up.lastTurnAudit!.tradeSettlement!.leverage, 29);
  assert.equal(up.macro.sovereignLeverage, 31);
  assert.equal(charge(up, 'trade'), 0);
  const down = close(jordan, { ...controls, signedFacilityIds: [iran] });
  assert.equal(down.lastTurnAudit!.tradeSettlement!.leverage, 37);
  assert.equal(down.macro.sovereignLeverage, 29);
  assert.equal(charge(down, 'trade'), 4.65e6);
}
console.log('PASS settlement leverage across both threshold crossings, financing disclosures and withheld trade');
{
  const s = choose(close(initial(26)), 'opt_swap');
  const construction = { province: 'aleppo', sector: 'rail', builder: 'local' } as const;
  const auction = { dollarAuctionUSD: 285e6 };
  const d = draft({ ...auction, construction });
  const b = calculateTurnBudget(s, d);
  assert.equal(b.constructionCoverUSD, 52e6);
  assert.ok(b.remainingUSD >= 0 && b.remainingUSD < b.constructionCoverUSD);
  for (const order of [d, draft({ construction, ...auction })]) {
    assert.throws(() => validate(s, order), /unaffordable contract/);
    const plan = calculateTurnBudget(s, order);
    assert.ok(plan.overBudget);
    assert.equal(plan.constructionCovered, false);
    assert.equal(charge(close(s, order), 'development'), 0);
    assert.equal(close(s, order).industry!.assets.length, 0);
  }
  assert.equal(close(s, { construction }).industry!.assets.length, 1);
  const poor = choose(close(s, { dollarAuctionUSD: 300e6 }), 'opt_quiet_rotation');
  for (const funds of [
    draft({ oligarchDecisions: { syriatel_mtn: 'SETTLEMENT_80_20' } }),
    draft({ signedFacilityIds: [imf], dieselSmuggling: 'CRACKDOWN' }),
    draft({ signedLoanIds: [loan] }),
  ]) {
    const control = close(poor, funds);
    for (const builder of ['joint', 'local', 'public', 'foreign', 'concession'] as const) {
      const offer = { ...funds, construction: { ...construction, builder } };
      validate(poor, offer);
      const budget = calculateTurnBudget(poor, offer);
      const n = close(poor, offer);
      const funded = !!funds.signedLoanIds.length;
      assert.equal(budget.constructionCovered, true);
      assert.equal(budget.constructionFunded, funded);
      assert.equal(n.industry!.assets.length, Number(funded));
      assert.equal(n.transactions!.filter(t => t.category === 'development').length, funded ? 2 : 0);
      assert.equal(budget.bidCorruption, n.macro.systemicCorruption - control.macro.systemicCorruption);
      const cost = builder === 'joint' ? '0.1' : '0.3';
      assert.equal(budget.bidCorruption.toFixed(1), cost);
      const row = review(poor, offer).find(i => i.id === 'construction')!;
      assert.ok(row.note?.includes('+' + cost));
      if (!funded) assert.match(row.costText!, /لن يبدأ/);
    }
  }
}
console.log('PASS auction order, reserve backing, all builder and funding pairs, exposure on failed bids');
