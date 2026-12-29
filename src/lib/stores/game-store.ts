import { setDifficulty } from '../engine/policy';
import { writable } from 'svelte/store';
import type { GameState, TurnDirectives } from '../engine/types';
import { createInitialGameState } from '../engine/baseline';
import { activateCampaign, currentCampaign, progressionBlocked, recordDecision, startCampaign, type Campaign } from './campaign';
import { executeTurnLifecycle } from '../engine/turn-manager';
import { resolveEventOption, applyUnresolvedCrisisPenalty } from '../engine/events';
import { checkFailStates } from '../engine/fail-states';
import { cloneGameState } from '../engine/state-clone';
import { trackGameEventResolved, trackTurnCommitted } from './analytics-store';
import {
  applyMainRecordsTransition,
  attachFreshMainRunMeta,
} from './main-records';

/** Fresh PRNG seed for a new run (crypto when available, Math.random otherwise). */
function generateSeed(): number {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      return crypto.getRandomValues(new Uint32Array(1))[0] % 2_147_483_647;
    }
  } catch {
    /* fall through to Math.random */
  }
  return Math.floor(Math.random() * 2_147_483_647);
}

/**
 * structuredClone() throws DataCloneError on functions, and JSON cloning
 * silently turns a NaN into null. cloneGameState() handles both: it drops the
 * `triggerCondition` predicate that a card can still carry (drawn before the
 * strip in drawEventsForTurn, or restored from a stale session — resolution
 * re-resolves the canonical card from ALL_EVENTS by id and never needs it) and
 * coalesces non-finite numbers so they cannot propagate into a saved game.
 */
function clonePlayableState(current: GameState): GameState {
  return cloneGameState(current);
}

function createGameStore() {
  const { subscribe, set, update } = writable<GameState>(currentCampaign().game);

  return {
    subscribe,
    restore: (campaign: Campaign) => {
      activateCampaign(campaign);
      set(campaign.game);
    },
    commitTurn: (directives: TurnDirectives) => {
      if (progressionBlocked()) return;
      let prevState: GameState | null = null;
      let nextState: GameState | null = null;
      update((current) => {
        // A map alert is still a mandatory decision, including after a reload.
        // Keep this boundary identical to the replay verifier.
        if (current.isGameOver || current.activeEvents.length) return current;
        prevState = current;
        const transitioned = executeTurnLifecycle(current, directives);
        applyMainRecordsTransition(current, transitioned, true);
        recordDecision({ kind: 'turn', directives }, transitioned);
        nextState = transitioned;
        return transitioned;
      });
      if (prevState && nextState) {
        trackTurnCommitted(prevState, directives, nextState);
      }
    },
    chooseEventOption: (eventId: string, optionId: string) => {
      if (progressionBlocked()) return;
      let prevState: GameState | null = null;
      let nextState: GameState | null = null;
      update((current) => {
        if (current.isGameOver || !current.activeEvents.some(ev => ev.id === eventId)) return current;
        prevState = current;
        const cloned = clonePlayableState(current);
        resolveEventOption(cloned, eventId, optionId);
        if (cloned.activeEvents.some(ev => ev.id === eventId)) return current;
        const failCheck = checkFailStates(cloned);
        if (failCheck.isFailed) {
          cloned.isGameOver = true;
          cloned.failState = failCheck;
        }
        applyMainRecordsTransition(current, cloned, false);
        recordDecision({ kind: 'option', eventId, optionId }, cloned);
        nextState = cloned;
        return cloned;
      });
      if (prevState && nextState) {
        trackGameEventResolved({
          prevState,
          nextState,
          eventId,
          optionId,
          resolution: 'option_selected',
        });
      }
    },
    triggerUnresolvedCrisisPenalty: (eventId: string) => {
      if (progressionBlocked()) return;
      let prevState: GameState | null = null;
      let nextState: GameState | null = null;
      update((current) => {
        if (current.isGameOver || !current.activeEvents.some(ev => ev.id === eventId)) return current;
        prevState = current;
        const cloned = clonePlayableState(current);
        applyUnresolvedCrisisPenalty(cloned, eventId);
        const failCheck = checkFailStates(cloned);
        if (failCheck.isFailed) {
          cloned.isGameOver = true;
          cloned.failState = failCheck;
        }
        applyMainRecordsTransition(current, cloned, false);
        recordDecision({ kind: 'penalty', eventId }, cloned);
        nextState = cloned;
        return cloned;
      });
      if (prevState && nextState) {
        trackGameEventResolved({
          prevState,
          nextState,
          eventId,
          resolution: 'unresolved_penalty',
        });
      }
    },
    restart: (seed?: number, level: import('../engine/types').Difficulty = 'normal') => {
      // Every caller passes no seed: without a fresh one every replay drew the
      // same event deck and stochastic outcomes. An explicit seed is still
      // honoured (tests and share codes depend on it).
      const fresh = attachFreshMainRunMeta(createInitialGameState(seed ?? generateSeed()));
      setDifficulty(fresh, level);
      activateCampaign(startCampaign(fresh));
      set(fresh);
    },
  };
}

export const gameStore = createGameStore();
