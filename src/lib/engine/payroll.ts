/** Salaries are monthly integer SYP. A budget period covers six months. */
export function payroll(wageSYP: number, raisePct: number, paidPositions: number) {
  const monthlySYP = Math.round(wageSYP * (100 + raisePct) / 100);
  return { monthlySYP, costSYP: monthlySYP * paidPositions * 6 };
}

/** Scenario guardrail. Existing obligations stay in force. A new increase
 * must fit in 10% of annual real output for a half-year of staffing, with
 * only half that room under a large overdraft. Devaluation alone cannot
 * unlock unlimited appropriations. */
export function fundedPayroll(wage: number, raisePct: number, paid: number,
  outputUSD: number | undefined, fx: number, treasurySYP: number) {
  const capacity = (outputUSD ?? 21.4e9) * Math.max(1, Math.min(300, fx));
  const ceiling = Math.min(3e12, .10 * capacity) *
    Math.max(.5, 1 + Math.min(0, treasurySYP) / Math.max(1, capacity));
  const requested = payroll(wage, raisePct, paid);
  const suspended = raisePct > 0 && requested.costSYP > ceiling;
  return { ...(suspended ? payroll(wage, 0, paid) : requested), suspended, ceiling };
}
