import { BASELINE_GOVERNORATES } from './constants';
import type { GameState, GovernorateNode, ProvincialCapital } from './types';

const dollars = (amount = 0) => Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
const fraction = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;

export function capitalStockUSD(gov: ProvincialCapital): number {
  return dollars(gov.totalCapitalUSD) + dollars(gov.newCapitalUSD);
}

export function remainingDamageUSD(gov: ProvincialCapital): number {
  return Math.min(capitalStockUSD(gov), dollars(gov.unrepairedDamageUSD));
}

/** The service index is a separate gameplay measure. Repairs restore a share
 * of the damage outstanding immediately before this action. */
export function quoteRepair(gov: GovernorateNode, requestedUSD: number) {
  const opening = remainingDamageUSD(gov);
  const repairedUSD = Math.min(dollars(requestedUSD), opening);
  const serviceGain = opening > 0 ? repairedUSD / opening : 0;
  return {
    repairedUSD,
    remainingUSD: opening - repairedUSD,
    recovery: fraction(fraction(gov.reconstructionScore) + serviceGain),
  };
}

export function applyRepair(gov: GovernorateNode, requestedUSD: number): void {
  const quote = quoteRepair(gov, requestedUSD);
  gov.repairedCapitalUSD = dollars(gov.repairedCapitalUSD) + quote.repairedUSD;
  gov.unrepairedDamageUSD = quote.remainingUSD;
  gov.reconstructionScore = quote.recovery;
}

/** Physical losses and new construction must be valued independently of service effects. */
export function recordDamage(gov: ProvincialCapital, requestedUSD: number): void {
  const opening = remainingDamageUSD(gov);
  const loss = Math.min(capitalStockUSD(gov) - opening, dollars(requestedUSD));
  gov.additionalDamageUSD = dollars(gov.additionalDamageUSD) + loss;
  gov.unrepairedDamageUSD = opening + loss;
}

export function commissionCapital(gov: ProvincialCapital, valueUSD: number): void {
  gov.newCapitalUSD = dollars(gov.newCapitalUSD) + dollars(valueUSD);
}

/** Old campaigns awarded services but left damage at the original balance.
 * Correct only that recognizable case. A different balance may already include
 * the repair, so preserve it as the opening balance of a new ledger. */
export function migrateProvincialCapital(state: GameState): void {
  for (const gov of Object.values(state.governorates)) {
    if (gov.repairedCapitalUSD !== undefined) continue;
    const baseline = BASELINE_GOVERNORATES[gov.id];
    const project = baseline?.strategicProject;
    const backfill = project && gov.strategicProject?.isExecuted &&
      gov.strategicProject.id === project.id &&
      gov.unrepairedDamageUSD === baseline.unrepairedDamageUSD;
    const opening = remainingDamageUSD(gov);
    const repaired = backfill ? Math.min(opening, project.damageRepairedUSD) : 0;
    gov.repairedCapitalUSD = repaired;
    gov.unrepairedDamageUSD = opening - repaired;
    gov.reconstructionScore = fraction(gov.reconstructionScore);
  }
}
