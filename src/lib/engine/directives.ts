import type { TurnDirectives } from './types';

/**
 * Decrees whose effect is a standing state (continuous toggle) or a per-turn
 * action the player can re-issue each turn. Everything else is a one-time
 * intent that must not survive a reload or a committed turn looking pre-set.
 * Engine mirror: `ONE_TIME_DECREES` in turn-manager PHASE 0.
 */
export const PERSISTENT_POLITICAL_ACTIONS = [
  'MARTIAL_LAW',
  'SMUGGLING_BORDER_SWEEP',
  'CABINET_HEARING',
];

// Only explicitly recurring instructions survive the close. This is shared
// by the live draft, decision comparisons and legal campaign simulations.
export function carryForward(d: TurnDirectives): TurnDirectives {
  return {
    ...d,
    workforceStrategy: 'MAINTAIN',
    construction: undefined,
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
    activePoliticalActions: (d.activePoliticalActions || []).filter((a) =>
      PERSISTENT_POLITICAL_ACTIONS.includes(a)
    ),
  };
}

