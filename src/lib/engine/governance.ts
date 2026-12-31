import type { GameState } from './types';

export const OPENING_RECOVERY = { lastTurn: 6, ceiling: 20, step: 3 } as const;

export function openingRecoveryPC(turn: number, closingPC: number) {
  const { lastTurn, ceiling, step } = OPENING_RECOVERY;
  if (turn < 1 || turn > lastTurn || closingPC < 0) return 0;
  return Math.min(step, Math.max(0, ceiling - closingPC));
}

export const MARTIAL_LAW = {
  activation: { trust: 12, relief: 12 },
  upkeep: { trust: 4, relief: 6 },
  liftTrust: 2,
};

export const OPPOSITION_PORTFOLIOS = ['economy', 'local_admin'] as const;
export const oppositionPremiumSYP = (budget: number) => Math.round(budget * .15);
export function oppositionTerms(ministries: GameState['ministries']) {
  const seats = OPPOSITION_PORTFOLIOS.map(id => ministries[id]).filter(Boolean);
  return {
    names: seats.map(m => m.nameAr).join(' و'),
    extraSYP: seats.reduce((sum, m) => sum + (m.isOpposition ? 0 : oppositionPremiumSYP(m.allocatedBudgetSYP)), 0),
  };
}

// Repeated hearings are more credible under institutions already in office.
// Use the opening state so rearranging this turn's decrees cannot change funding.
export function hearingTerms(state?: GameState) {
  const repeated = !!state && state.flags.lastCabinetHearing === state.turnNumber - 1;
  const oversight = ['OPPOSITION_SEATS', 'ANTI_CORRUPTION_COMMISSION']
    .filter(id => state?.enactedDecrees?.includes(id)).length;
  return repeated
    ? { pc: 2 + 3 * oversight, trust: 2, competence: 1, relief: 1 }
    : { pc: 8, trust: 3, competence: 2, relief: 2 };
}

// Positive amounts spend capital. Earnings are settled before discretionary spending.
export const POLITICAL_COST: Record<string, number> = {
  ANTI_CORRUPTION_COMMISSION: 15,
  PROPERTY_RESTITUTION_PORTAL: 10,
  SMUGGLING_BORDER_SWEEP: 12,
  TRIBAL_CUSTOMS_COUNCIL: 8,
  CABINET_HEARING: -hearingTerms().pc,
  UNITY_SPEECH: -4,
  OPPOSITION_SEATS: -18,
  MARTIAL_LAW: 0,
  REPUDIATE_IRAN_INFORMAL: -6,
  REPUDIATE_IRAN_FORMAL: -12,
  REPUDIATE_RUSSIA: -10,
  REPUDIATE_PARIS: -8,
};
