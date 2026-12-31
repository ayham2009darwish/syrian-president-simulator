import type { RevenueAudit } from './types';
import type { GovernmentTransaction } from './ledger';

export const OVERDRAFT_RATE = .05;
export function overdraftInterest(balanceSYP: number) {
  return Math.round(Math.max(0, -balanceSYP) * OVERDRAFT_RATE);
}

/** Explain the signed SYP account. A foreign receipt, an overdraft mirror
 * and sterilised auction proceeds cannot settle a domestic invoice. */
export function treasuryStatement(
  opening: number, audit: RevenueAudit, rows: readonly GovernmentTransaction[]
) {
  const entries = rows.filter(r => r.account === 'treasurySYP');
  const interest = audit.overdraftInterestSYP;
  const operations = audit.operatingExpendedSYP - interest;
  const revenue = audit.grossCapturedSYP;
  const investment = audit.investmentExpendedSYP;
  const printing = audit.seignioragePrintedSYP;
  const closing = entries.at(-1)?.balanceAfter ?? opening;
  const once = entries.filter(r => r.destination === 'treasurySYP' && !r.recurring && r.category !== 'printing')
    .reduce((n,r) => n + r.amount, 0);
  const primary = revenue - operations;
  return {
    opening, revenue, once, operations, primary, investment, interest, printing,
    closing, change: closing - opening, nextInterest: overdraftInterest(closing),
    trend: closing >= 0 ? (opening < 0 ? 'recovered' : 'funded') :
      opening >= 0 ? 'new' : closing < opening ? 'growing' : closing > opening ? 'shrinking' : 'unchanged',
  } as const;
}
