import type { TurnDirectives } from './types';

/**
 * Decrees whose effect is a standing state (continuous toggle) or a per-turn
 * action the player can re-issue each turn. Everything else is a one-time
 * intent that must not survive a reload or a committed turn looking pre-set.
 * The political plan also excludes already enacted decrees.
 */
export const PERSISTENT_POLITICAL_ACTIONS = ['MARTIAL_LAW', 'CABINET_HEARING'];
export const BORDER_SWEEP = 'SMUGGLING_BORDER_SWEEP';

export function repeatsPoliticalAction(d: TurnDirectives, id: string): boolean {
  return PERSISTENT_POLITICAL_ACTIONS.includes(id) ||
    (id === BORDER_SWEEP && d.borderSweepRecurring === true);
}

// Only explicitly recurring instructions survive the close. This is shared
// by the live draft, decision comparisons and legal campaign simulations.
export function carryForward(d: TurnDirectives): TurnDirectives {
  const activePoliticalActions = (d.activePoliticalActions ?? []).filter(id => repeatsPoliticalAction(d, id));
  return {
    ...d,
    workforceStrategy: 'MAINTAIN',
    construction: undefined,
    constructionActions: undefined,
    additionalContracts: undefined,
    additionalPowerGovIds: undefined,
    additionalDeminingGovIds: undefined,
    foodInspection: undefined,
    partner: undefined,
    terminateDeal: false,
    wageBumpPercent: d.wageRecurring ? d.wageBumpPercent : 0,
    signedLoanIds: [],
    executedMortgageIds: [],
    signedFacilityIds: [],
    oligarchDecisions: {},
    provincialProjects: [],
    extraDebtRepaymentUSD: 0,
    populistGrant: false,
    importSurge: false,
    terminatedLoanIds: [],
    dollarAuctionUSD: 0,
    deminingPriorityId: null,
    powerBoostGovId: null,
    moneyPrintingSYP: 0,
    borderSweepRecurring: activePoliticalActions.includes(BORDER_SWEEP),
    activePoliticalActions,
  };
}
