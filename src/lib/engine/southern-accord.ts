import type { GameState, SouthernPolicy } from './types';

export const SOUTHERN_TERMS = {
  upkeepPC: 4,
  integrationThreshold: 80,
  secessionThreshold: 60,
  stableTurns: 2,
  strainThreshold: 80,
  strainGraceTurns: 1,
  strainLoss: 2,
} as const;

/** A ceiling limits the new benefit, never the existing balance. */
export function cappedImprovement(current: number, gain: number, ceiling: number): number {
  return Math.max(current, Math.min(ceiling, current + gain));
}

export function signedSouthernAccord(state: GameState): boolean {
  return (state.flags?.Flag_Southern_Accord_Progress ?? 0) >= 100 &&
    (state.flags?.Flag_Bedouin_Restitution_Paid ?? 0) >= 1;
}

function stableAtClose(state: GameState): boolean {
  const gov = state.governorates.as_suwayda;
  return (gov?.suwaydaIntegrationIndex ?? 0) >= SOUTHERN_TERMS.integrationThreshold &&
    (gov?.suwaydaSecessionProb ?? 100) < SOUTHERN_TERMS.secessionThreshold;
}

/** A lasting settlement may also be reached through sustained diplomacy.
 * The signature itself persists even if a later setback suspends eligibility. */
export function hasSouthernReconciliation(state: GameState): boolean {
  return stableAtClose(state) &&
    (state.southernProgress?.stableTurns ?? 0) >= SOUTHERN_TERMS.stableTurns;
}

/** Sample after provincial projects so all effects count once at period close.
 * Vouchers do not erase gains. Persistent high tension without paid mediation
 * erodes a signed accord gradually. A blockade already has a distinct penalty. */
export function closeSouthernPeriod(state: GameState, requested: SouthernPolicy, effective: SouthernPolicy) {
  const gov = state.governorates.as_suwayda;
  const previous = state.southernProgress;
  const strained = signedSouthernAccord(state) &&
    effective !== 'HISTORIC_ACCORD' && effective !== 'BLOCKADE' &&
    (gov?.tribalRageIndex ?? 0) >= SOUTHERN_TERMS.strainThreshold;
  const strainTurns = strained ? (previous?.strainTurns ?? 0) + 1 : 0;
  const loss = strainTurns > SOUTHERN_TERMS.strainGraceTurns
    ? Math.min(gov.suwaydaIntegrationIndex ?? 0, SOUTHERN_TERMS.strainLoss)
    : 0;
  if (loss > 0) gov.suwaydaIntegrationIndex = (gov.suwaydaIntegrationIndex ?? 0) - loss;
  state.southernProgress = {
    effective,
    fellBack: requested !== effective,
    strainTurns,
    loss,
    stableTurns: stableAtClose(state) ? (previous?.stableTurns ?? 0) + 1 : 0,
  };
}
