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
