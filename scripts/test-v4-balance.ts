import assert from 'node:assert/strict';
import { createInitialGameState as initial } from '../src/lib/engine/baseline';
import { calculateTurnBudget } from '../src/lib/engine/budget';
import { durationLabel, withoutDecision } from '../src/lib/engine/decision-preview';
import { BORDER_SWEEP, carryForward } from '../src/lib/engine/directives';
import { openingRecoveryPC } from '../src/lib/engine/governance';
import { overdraftInterest, treasuryStatement } from '../src/lib/engine/treasury';
import { executeTurnLifecycle, getDefaultTurnDirectives, previewTurn } from '../src/lib/engine/turn-manager';
import { normalizeStoredDraft } from '../src/lib/stores/draft-store';
import { readDraft } from '../src/lib/stores/save-migration';
import { hearingCredit } from '../src/lib/ui/panels/shared';

const base = getDefaultTurnDirectives();
for (const turn of [1, 6, 7, 40]) {
  for (const [pc, step] of [[0,3],[14,3],[15,3],[17,3],[18,2],[19,1],[20,0],[30,0],[45,0],[199,0],[200,0]]) {
    const s = initial();
    s.turnNumber = turn;
    s.macro.politicalCapital = pc;
    const frozen = structuredClone(s);
    const recovery = turn <= 6 ? step : 0;
    assert.equal(openingRecoveryPC(turn, pc), recovery);
    assert.equal(calculateTurnBudget(s, base).remainingPC, pc);
    const p = previewTurn(s, base);
    const n = executeTurnLifecycle(s, base);
    assert.equal(p.summary.politicalCapital.projected, pc + recovery);
    assert.equal(n.macro.politicalCapital, pc + recovery);
    assert.equal(n.lastTurnAudit?.politicalRecoveryPC ?? 0, recovery);
    assert.deepEqual(s, frozen);
  }
}
const sweep = { ...base, activePoliticalActions: [BORDER_SWEEP, 'CABINET_HEARING'] };
const repeating = { ...sweep, borderSweepRecurring: true };
for (const carry of [carryForward, normalizeStoredDraft]) {
  assert.deepEqual(carry(sweep).activePoliticalActions, ['CABINET_HEARING']);
  assert.deepEqual(carry(repeating).activePoliticalActions, sweep.activePoliticalActions);
  assert.equal(carry({ ...repeating, activePoliticalActions: [] }).borderSweepRecurring, false);
}
assert.throws(() => readDraft({ ...sweep, borderSweepRecurring: 'yes' }));
const item = 'decree_' + BORDER_SWEEP;
assert.match(durationLabel(sweep, item), /مرة واحدة/);
assert.match(durationLabel(repeating, item), /مستمر/);
assert.equal(withoutDecision(repeating, item).borderSweepRecurring, false);
const low = initial();
low.macro.politicalCapital = 10;
const request = {...base, activePoliticalActions: [BORDER_SWEEP]};
assert(calculateTurnBudget(low, request).overBudget);
const denied = executeTurnLifecycle(low, request);
assert.equal(denied.macro.politicalCapital, 13);
assert(!denied.transactions?.some(t => t.category === 'sweep'));
low.macro.systemicCorruption = 90;
low.macro.civilServiceWageSYP = 1;
const failed = executeTurnLifecycle(low, base);
assert(failed.failState?.isFailed);
assert.equal(failed.lastTurnAudit?.politicalRecoveryPC, undefined);
for (const [pc, credit] of [[0,8], [199,1], [200,0]]) {
  const s = initial();
  s.macro.politicalCapital = pc;
  assert.equal(hearingCredit(s, sweep), credit);
}
const committee = initial();
committee.turnNumber = 2;
committee.flags.lastCabinetHearing = 1;
for (const [i, id] of ['ANTI_CORRUPTION_COMMISSION', 'OPPOSITION_SEATS'].entries()) {
  assert.equal(hearingCredit(committee, sweep), 2 + i * 3);
  committee.enactedDecrees.push(id);
}
assert.equal(hearingCredit(committee, sweep), 8);

for (const opening of [-88.1e9, 0, 42e9, 200e9]) {
  for (const changes of [{}, { moneyPrintingSYP: 26e9 }, { dollarAuctionUSD: 15e6 },
    { signedLoanIds: ['loan_imf_wb'] }, { powerBoostGovId: 'aleppo' },
    { oligarchDecisions: { syriatel_mtn: 'SETTLEMENT_80_20' as const } },
    { taxes: { personal: 6, consumption: 5, customs: 4, property: 3, allowance: 'none' as const } }]) {
    const s = initial();
    s.macro.treasurySYP = opening;
    const draft = { ...base, ...changes };
    const p = previewTurn(s, draft);
    const n = executeTurnLifecycle(s, draft);
    const bill = treasuryStatement(opening, p.audit, p.transactions);
    assert.equal(bill.interest, Math.round(Math.max(0, -opening) * .05));
    assert.equal(bill.closing, n.macro.treasurySYP);
    assert.equal(bill.closing, opening + bill.primary - bill.interest - bill.investment + bill.printing);
    assert.equal(bill.nextInterest, overdraftInterest(n.macro.treasurySYP));
    assert.equal(bill.once, changes.oligarchDecisions ? 40e9 : 0);
    assert.equal(bill.printing, changes.moneyPrintingSYP ?? 0);
    const c = p.audit.compliance!;
    assert.equal(c.applied, Math.max(.12, Math.min(.88, c.base + c.power + c.competence + c.corruption + c.unrest + c.integration)));
    assert.deepEqual(n.transactions, p.transactions);
    assert.deepEqual(n.lastTurnAudit, p.audit);
  }
}
console.log('PASS | 44 capital boundaries, recovery after authorisation, optional sweep and 28 treasury reconciliations');
