import { PARIS_DEBT_USD, RUSSIA_DEBT_USD } from './constants';
import type { GameState, TurnDirectives } from './types';

export const FINANCING_COST = {
  loanLeverage: 8,
  mortgageLeverage: 14,
  mortgageTrust: 5,
  parisLeverage: 8,
} as const;

export function repaymentLeverage(paidUSD: number, leverage: number): number {
  return Math.max(0, Math.min(65 - leverage, Math.floor(paidUSD / 100_000_000) * 2));
}

export const PARIS_BLOCKED_LOAN_IDS = ['loan_imf_wb', 'loan_gulf_swf'];
export function loanRestriction(state: GameState, directives: TurnDirectives, id: string): string {
  if (state.flags?.foreignLoanFreezeTurn === state.turnNumber)
    return 'تجمّدت القروض الخارجية حتى الدور التالي بسبب رفض التسوية مع الدائنين';
  const parisClosed = state.flags?.Debt_Repudiated_Paris === 1 ||
    directives.activePoliticalActions?.includes('REPUDIATE_PARIS');
  return parisClosed && PARIS_BLOCKED_LOAN_IDS.includes(id) ? 'مغلق بسبب التنصل من الديون الباريسية' : '';
}

/** Distinct available contracts in player order, before reserving political capital. */
export function requestedLoans(state: GameState, directives: TurnDirectives) {
  const requests = [];
  for (const id of new Set(directives.signedLoanIds ?? [])) {
    if (loanRestriction(state, directives, id)) continue;
    const loan = state.foreignLoans?.find((candidate) => candidate.id === id);
    if (loan && !loan.isSigned) requests.push(loan);
  }
  return requests;
}

/** Pass the state at the start of the financing phase. This never mutates a loan. */
export function acceptedLoans(state: GameState, directives: TurnDirectives) {
  let pc = state.macro.politicalCapital;
  return requestedLoans(state, directives).filter((loan) => {
    if (pc < loan.politicalCapitalCost) return false;
    pc -= loan.politicalCapitalCost;
    return true;
  });
}

/**
 * The old Paris/Russia coupon cannot be revived by signing a new contract.
 * Historical saves predating signedTurn did not consistently include those
 * contracts in the aggregate stock. Preserve their original legacy treatment.
 */
export function legacyDebtCouponUSD(state: GameState): number {
  const original = PARIS_DEBT_USD + RUSSIA_DEBT_USD;
  const ceiling = (state.flags?.Debt_Repudiated_Paris === 1 ? 0 : PARIS_DEBT_USD)
    + (state.flags?.Debt_Repudiated_Russia === 1 ? 0 : RUSSIA_DEBT_USD);
  const contractDebt = (state.foreignLoans ?? []).reduce((sum, loan) =>
    loan.isSigned && loan.signedTurn !== undefined
      ? sum + (loan.remainingPrincipalUSD ?? loan.disbursementUSD)
      : sum, 0);
  const legacyStock = Math.min(ceiling, Math.max(0,
    (state.macro.sovereignDebtUSD ?? original) - contractDebt));
  return Math.round(45_000_000 * (legacyStock / original));
}
