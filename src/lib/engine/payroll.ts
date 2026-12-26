/** Salaries are monthly integer SYP. A budget period covers six months. */
export function payroll(wageSYP: number, raisePct: number, paidPositions: number) {
  const monthlySYP = Math.round(wageSYP * (100 + raisePct) / 100);
  return { monthlySYP, costSYP: monthlySYP * paidPositions * 6 };
}
