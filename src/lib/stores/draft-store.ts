import { carryForward, PERSISTENT_POLITICAL_ACTIONS } from '../engine/directives';
import { currentCampaign, saveDraft } from './campaign';
import { get, writable, derived } from 'svelte/store';
import type { TurnDirectives, OligarchPolicyAction, GameState } from '../engine/types';
import {
  getDefaultTurnDirectives,
  previewTurn,
} from '../engine/turn-manager';
import { gameStore } from './game-store';
import { activeFacilityLocks } from '../engine/facilities';
import { calculateTurnBudget } from '../engine/budget';
export { calculateTurnBudget, type TurnBudget } from '../engine/budget';

/**
 * Normalise a parsed draft payload: backfill new fields, then drop every
 * one-shot intent that must not survive a reload looking pre-selected while
 * keeping continuous/periodic decisions. Exported for the regression script.
 */
export function normalizeStoredDraft(parsed: Partial<TurnDirectives>): TurnDirectives {
  const normalized = { ...getDefaultTurnDirectives(), ...parsed } as TurnDirectives;
  normalized.activePoliticalActions = (normalized.activePoliticalActions || []).filter((a) =>
    PERSISTENT_POLITICAL_ACTIONS.includes(a)
  );
  normalized.wageRecurring = parsed.wageRecurring === true;
  if (!normalized.wageRecurring) normalized.wageBumpPercent = 0;
  normalized.workforceStrategy = 'MAINTAIN';
  normalized.construction = undefined;
  normalized.partner = undefined;
  normalized.terminateDeal = false;
  normalized.populistGrant = false;
  normalized.importSurge = false;
  normalized.terminatedLoanIds = [];
  normalized.extraDebtRepaymentUSD = 0;
  normalized.dollarAuctionUSD = 0;
  normalized.deminingPriorityId = null;
  normalized.powerBoostGovId = null;
  normalized.moneyPrintingSYP = 0;
  return normalized;
}

function createDraftStore() {
  const initial = normalizeStoredDraft(currentCampaign().draft);
  const { subscribe, set, update } = writable<TurnDirectives>(initial);
  subscribe(saveDraft);

  return {
    subscribe,
    restore: (draft: TurnDirectives) => set(normalizeStoredDraft(draft)),
    setField: <K extends keyof TurnDirectives>(field: K, value: TurnDirectives[K]) => {
      update((d) => ({
        ...d, [field]: value,
        ...(field === 'wageBumpPercent' && value === 0 ? { wageRecurring: false } : {}),
      }));
    },
    /**
     * Facility-conditionality locks live here (not just in the UI) so no
     * panel can silently break a signed condition: while the IMF diesel
     * lock is active, dieselSmuggling is forced to CRACKDOWN.
     */
    setFieldGuarded: <K extends keyof TurnDirectives>(
      game: GameState | null,
      field: K,
      value: TurnDirectives[K]
    ): { applied: boolean; blockedAr?: string } => {
      if (field === 'dieselSmuggling' && value !== 'CRACKDOWN' && game) {
        const locks = activeFacilityLocks(game, get({ subscribe }));
        if (locks.dieselLocked) {
          update((d) => ({ ...d, dieselSmuggling: 'CRACKDOWN' }));
          return {
            applied: false,
            blockedAr: `مقفل بشرط التسهيل — ${locks.dieselTurnsLeft} دورات متبقية`,
          };
        }
      }
      update((d) => ({ ...d, [field]: value }));
      return { applied: true };
    },
    reset: () => {
      set(getDefaultTurnDirectives());
    },
    advanceToNextTurn: () => {
      update(carryForward);
    },
    togglePoliticalAction: (action: string) => {
      update((d) => {
        const exists = d.activePoliticalActions.includes(action);
        const nextActions = exists
          ? d.activePoliticalActions.filter((a) => a !== action)
          : [...d.activePoliticalActions, action];
        return {
          ...d, activePoliticalActions: nextActions,
          signedFacilityIds: nextActions.includes('REPUDIATE_IRAN_FORMAL')
            ? d.signedFacilityIds.filter(id => id !== 'facility_iran_reschedule') : d.signedFacilityIds,
        };
      });
    },
    toggleProvincialProject: (projectId: string) => {
      update((d) => {
        const current = d.provincialProjects || [];
        const exists = current.includes(projectId);
        const next = exists
          ? current.filter((id) => id !== projectId)
          : [...current, projectId];
        return { ...d, provincialProjects: next };
      });
    },
    setOligarchDecision: (assetId: string, action: OligarchPolicyAction) => {
      update((d) => ({
        ...d,
        oligarchDecisions: {
          ...d.oligarchDecisions,
          [assetId]: action,
        },
      }));
    },
    removeOligarchDecision: (assetId: string) => {
      update((d) => {
        const nextDecisions = { ...d.oligarchDecisions };
        delete nextDecisions[assetId];
        return {
          ...d,
          oligarchDecisions: nextDecisions,
        };
      });
    },
    toggleLoan: (loanId: string) => {
      update((d) => {
        const current = d.signedLoanIds || [];
        const exists = current.includes(loanId);
        const next = exists
          ? current.filter((id) => id !== loanId)
          : [...current, loanId];
        return { ...d, signedLoanIds: next };
      });
    },
    toggleLoanTermination: (loanId: string) => {
      update((d) => {
        const current = d.terminatedLoanIds || [];
        const exists = current.includes(loanId);
        const next = exists
          ? current.filter((id) => id !== loanId)
          : [...current, loanId];
        return { ...d, terminatedLoanIds: next };
      });
    },
    toggleMortgage: (mortgageId: string) => {
      update((d) => {
        const current = d.executedMortgageIds || [];
        const exists = current.includes(mortgageId);
        const next = exists
          ? current.filter((id) => id !== mortgageId)
          : [...current, mortgageId];
        return { ...d, executedMortgageIds: next };
      });
    },
    toggleFacility: (facilityId: string) => {
      update((d) => {
        if (facilityId === 'facility_iran_reschedule' && d.activePoliticalActions.includes('REPUDIATE_IRAN_FORMAL')) return d;
        const current = d.signedFacilityIds || [];
        const exists = current.includes(facilityId);
        const next = exists
          ? current.filter((id) => id !== facilityId)
          : [...current, facilityId];
        return { ...d, signedFacilityIds: next };
      });
    },
  };
}

export const draftStore = createDraftStore();

export const budgetStore = derived(
  [gameStore, draftStore],
  ([$game, $draft]) => calculateTurnBudget($game, $draft)
);

const previewStore = derived(
  [gameStore, draftStore],
  ([$game, $draft]) => previewTurn($game, $draft)
);

export const projectedAuditStore = derived(previewStore, ($preview) => $preview.audit);
export const previewRangesStore = derived(previewStore, ($preview) => $preview.ranges);
export const industryPreview = derived(previewStore, ($preview) => $preview.industry);
export const projectedTurnStore = derived(previewStore, ($preview) => $preview.summary);
export const projectedTransactionsStore = derived(previewStore, ($preview) => $preview.transactions);
export const economyPreview = derived(previewStore, ($preview) => $preview.economy);
export const relationsPreview = derived(previewStore, ($preview) => $preview.relations);
