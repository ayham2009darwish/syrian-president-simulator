import { setLocalOrder, type LocalOrder } from '../engine/local-orders';
import { withContracts, type Contract } from '../engine/development';
import { withoutDecision } from '../engine/decision-preview';
import { BORDER_SWEEP, carryForward } from '../engine/directives';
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

// A regional queue belongs to the open turn. recordDecision clears it before
// the checkpoint changes turns. Other one-off authorizations still expire.
export function normalizeStoredDraft(parsed: Partial<TurnDirectives>, resumeQueue = false): TurnDirectives {
  const d = { ...getDefaultTurnDirectives(), ...parsed, wageRecurring: parsed.wageRecurring === true };
  if (!resumeQueue) return carryForward(d);
  const { construction, additionalContracts, constructionActions, provincialProjects, foodInspection,
    deminingPriorityId, additionalDeminingGovIds, powerBoostGovId, additionalPowerGovIds } = d;
  return { ...carryForward(d), construction, additionalContracts, constructionActions, provincialProjects,
    foodInspection, deminingPriorityId, additionalDeminingGovIds, powerBoostGovId, additionalPowerGovIds };
}

function createDraftStore() {
  const initial = normalizeStoredDraft(currentCampaign().draft, true);
  const { subscribe, set, update } = writable<TurnDirectives>(initial);
  subscribe(saveDraft);

  return {
    subscribe,
    setLocalOrder: (kind: LocalOrder, id: string, selected: boolean) => update(d => setLocalOrder(d, kind, id, selected)),
    setContracts: (list: Contract[]) => update(d => withContracts(d, list)),
    removeOrder: (id: string) => update(d => withoutDecision(d, id)),
    restore: (draft: TurnDirectives) => set(normalizeStoredDraft(draft, true)),
    // A live alternative from this exact opening may include one-shot orders.
    // Save loading and turn advancement still use the carry-forward rules.
    restorePinnedDraft: (opening: GameState, draft: TurnDirectives) => {
      if (get(gameStore) !== opening || opening.isGameOver || opening.activeEvents.length ||
          calculateTurnBudget(opening, draft).overBudget) return false;
      set(structuredClone(draft));
      return true;
    },
    setField: <K extends keyof TurnDirectives>(field: K, value: TurnDirectives[K]) => {
      update((d) => ({
        ...d, [field]: value,
        ...(field === 'wageBumpPercent' && value === 0 ? { wageRecurring: false } : {}),
        ...(field === 'activePoliticalActions' && Array.isArray(value) && !value.some(item => item === BORDER_SWEEP)
          ? { borderSweepRecurring: false } : {}),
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
          ...(action === BORDER_SWEEP ? { borderSweepRecurring: false } : {}),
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

export const previewStore = derived(
  [gameStore, draftStore],
  ([$game, $draft]) => previewTurn($game, $draft)
);

export const projectedAuditStore = derived(previewStore, ($preview) => $preview.audit);
export const previewRangesStore = derived(previewStore, ($preview) => $preview.ranges);
export const staffingPreview = derived(previewStore, ($preview) => $preview.staffing);
export const industryPreview = derived(previewStore, ($preview) => $preview.industry);
export const projectedTurnStore = derived(previewStore, ($preview) => $preview.summary);
export const projectedTransactionsStore = derived(previewStore, ($preview) => $preview.transactions);
export const economyPreview = derived(previewStore, ($preview) => $preview.economy);
export const relationsPreview = derived(previewStore, ($preview) => $preview.relations);
