import { PARIS_DEBT_USD, RUSSIA_DEBT_USD } from './constants';
import type { GameState, TurnDirectives } from './types';

/** Distinct available contracts in player order, before reserving political capital. */
export function requestedLoans(state: GameState, directives: TurnDirectives) {
  const parisClosed = state.flags?.Debt_Repudiated_Paris === 1 ||
    directives.activePoliticalActions?.includes('REPUDIATE_PARIS');
  const requests = [];
  for (const id of new Set(directives.signedLoanIds ?? [])) {
    if (parisClosed && (id === 'loan_imf_wb' || id === 'loan_gulf_swf')) continue;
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
