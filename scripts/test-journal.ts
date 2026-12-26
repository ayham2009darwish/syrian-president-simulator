import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { resolveEventOption } from '../src/lib/engine/events';
import { ACCOUNT_NAMES, type GovernmentTransaction } from '../src/lib/engine/ledger';
import { executeTurnLifecycle, getDefaultTurnDirectives, previewTurn } from '../src/lib/engine/turn-manager';
import type { GameState, TurnDirectives } from '../src/lib/engine/types';

type Account = GovernmentTransaction['account'];
function balance(s: GameState, account: Account) {
  return account === 'overdraftSYP' ? Math.max(0, -s.macro.treasurySYP) : s.macro[account] ?? 0;
}
function close(a: number, b: number, key: string) {
  // Fractional USD conversions and cash-flow summation can differ by sub-cent rounding.
  assert.ok(Math.abs(a - b) < 0.005, key + ': ' + a + ' vs ' + b);
}
function reconcile(before: GameState, after: GameState, start = 0) {
  const rows = after.transactions!.slice(start);
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
  for (const account of Object.keys(ACCOUNT_NAMES) as Account[]) {
    let v = balance(before, account);
    for (const r of rows.filter(r => r.account === account)) {
      close(v, r.balanceBefore, account);
      assert.ok(r.amount > 0);
      assert.ok(r.account === r.destination || r.account === r.source);
      assert.ok(r.account.endsWith(r.currency));
      v += r.account === r.destination ? r.amount : -r.amount;
      close(v, r.balanceAfter, account);
    }
    close(v, balance(after, account), account);
  }
}
function run(s: GameState, overrides: Partial<TurnDirectives>) {
  const d = { ...getDefaultTurnDirectives(), ...overrides };
  const snapshot = structuredClone(s);
  const projected = previewTurn(s, d);
  assert.deepEqual(s, snapshot, 'preview mutated opening state');
  const next = executeTurnLifecycle(s, d);
  assert.deepEqual(projected.transactions, next.transactions, 'guaranteed receipts must match');
  assert.deepEqual(projected.audit, next.lastTurnAudit);
  reconcile(s, next);
  return next;
}

const initial = createInitialGameState(26);
initial.macro.treasurySYP = -100_000_000_000;
initial.macro.grantBucketUSD = 50_000_000;
const t = run(initial, {
  activePoliticalActions: ['SMUGGLING_BORDER_SWEEP', 'REPUDIATE_IRAN_FORMAL'],
  signedLoanIds: ['loan_imf_wb'], executedMortgageIds: [initial.sovereignMortgages[0].id],
  dollarAuctionUSD: 25_000_000, moneyPrintingSYP: 40_000_000_000,
  provincialProjects: ['proj_aleppo_power'], signedFacilityIds: ['facility_gulf_reconstruction_grant'],
  propertyRestitution: 'MONETIZE_AS_STATE_LAND', oligarchDecisions: { syriatel_mtn: 'NATIONALIZE_SOE' },
});
assert.equal(t.transactions!.find(r => r.category === 'projects' && r.account === 'grantBucketUSD')?.amount, 50_000_000);
assert.equal(t.transactions!.find(r => r.category === 'projects' && r.account === 'reservesUSD')?.amount, 25_000_000);
assert.equal(t.transactions!.filter(r => r.category === 'printing').length, 2);
assert.equal(t.transactions!.filter(r => r.category === 'auction').length, 2);
const noPrint = run(t, { extraDebtRepaymentUSD: 20_000_000 });
assert.ok(noPrint.macro.treasurySYP < 0);
assert.ok(!noPrint.transactions!.some(r => r.category === 'printing'));
run(noPrint, { terminatedLoanIds: ['loan_imf_wb'] });
const dried = run(initial, { dollarAuctionUSD: 320_000_000, gridCapExUSD: 80_000_000 });
if (dried.macro.reservesUSD === 0) assert.ok(dried.transactions!.some(r => r.category === 'uncovered'));

const opening = createInitialGameState(7);
opening.macro.treasurySYP = 150_000;
const settled = structuredClone(opening);
resolveEventOption(settled, 'event_25_cement_cartel', 'opt_rehab_state_cement_factory');
assert.equal(settled.transactions!.filter(r => r.category === 'fxCoverage').length, 1);
reconcile(opening, settled);
const after = run(settled, {});
assert.ok(!after.transactions!.some(r => r.category === 'fxCoverage'));
const afterEvent = structuredClone(after);
resolveEventOption(afterEvent, 'event_25_cement_cartel', 'opt_cement_zero_duty_import');
assert.deepEqual(after.transactions, afterEvent.transactions, 'settled event was posted twice');
console.log('PASS: multicurrency postings and stock reconciliation, events, grants, projected receipts');
