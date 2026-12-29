import type { GameState } from './types';

/** All liabilities at the same exchange rate, without netting reserves. */
export function publicDebt(m: GameState['macro']) {
  const external = m.sovereignDebtUSD;
  const oil = m.iranOilDebtUSD;
  const overdraft = Math.max(0, -m.treasurySYP) / Math.max(1, m.parallelRateSYP);
  return { external, oil, overdraft, total: external + oil + overdraft };
}
