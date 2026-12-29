import type { GameState } from './types';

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

// Positive amounts spend capital. Earnings are settled before discretionary spending.
export const POLITICAL_COST: Record<string, number> = {
  ANTI_CORRUPTION_COMMISSION: 15,
  PROPERTY_RESTITUTION_PORTAL: 10,
  SMUGGLING_BORDER_SWEEP: 12,
  TRIBAL_CUSTOMS_COUNCIL: 8,
  CABINET_HEARING: -8,
  UNITY_SPEECH: -4,
  OPPOSITION_SEATS: -18,
  MARTIAL_LAW: 0,
  REPUDIATE_IRAN_INFORMAL: -6,
  REPUDIATE_IRAN_FORMAL: -12,
  REPUDIATE_RUSSIA: -10,
  REPUDIATE_PARIS: -8,
};
