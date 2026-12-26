import { writable } from 'svelte/store';
import { createInitialGameState } from '../engine/baseline';
import { getDefaultTurnDirectives } from '../engine/turn-manager';
import type { GameState, TurnDirectives } from '../engine/types';
import { attachFreshMainRunMeta } from './main-records';
import {
  CAMPAIGN_KEY, LEGACY_DRAFT, LEGACY_GAME, RULES_VERSION, parseSave, readDraft, readGame, requireSave
} from './save-migration';

export type Action =
  | { kind: 'turn'; directives: TurnDirectives }
  | { kind: 'option'; eventId: string; optionId: string }
  | { kind: 'penalty'; eventId: string };

export interface Decision {
  action: Action;
  turn: number;
  pending: string[];
  treasurySYP: number;
  reservesUSD: number;
  trust: number;
  power: number;
}

/** Outside GameState so previews never deep-clone 40 turns of decisions. */
export interface Campaign {
  schema: 2;
  engineVersion: string;
  name: string;
  autosave: boolean;
  ironman: boolean;
  initial: GameState;
  game: GameState;
  draft: TurnDirectives;
  decisions: Decision[];
}

export function startCampaign(game: GameState, draft = getDefaultTurnDirectives()): Campaign {
  return {
    schema: 2, engineVersion: RULES_VERSION, name: 'العهد الرئاسي', autosave: true,
    ironman: false, initial: structuredClone(game), game, draft, decisions: []
  };
}

export function decodeCampaign(raw: string): Campaign {
  const data = parseSave(raw) as Campaign;
  requireSave(data?.schema === 2 && data.engineVersion === RULES_VERSION &&
    typeof data.name === 'string' && data.name.length <= 80 &&
    typeof data.autosave === 'boolean' && typeof data.ironman === 'boolean' &&
    Array.isArray(data.decisions) && data.decisions.length <= 512);
  data.game = readGame(data.game);
  data.initial = readGame(data.initial);
  requireSave(data.initial.seed === data.game.seed && data.initial.turnNumber <= data.game.turnNumber);
  data.draft = readDraft(data.draft);
  for (const step of data.decisions) {
    requireSave(Number.isInteger(step?.turn) && Array.isArray(step.pending) &&
      step.pending.every(id => typeof id === 'string') &&
      [step.treasurySYP, step.reservesUSD, step.trust, step.power].every(Number.isFinite));
    const a = step.action;
    if (a?.kind === 'turn') a.directives = readDraft(a.directives);
    else requireSave((a?.kind === 'penalty' || (a?.kind === 'option' && typeof a.optionId === 'string')) &&
      typeof a.eventId === 'string');
  }
  return data;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function loadCampaign(storage: StorageLike): Campaign {
  const current = storage.getItem(CAMPAIGN_KEY);
  if (current !== null) return decodeCampaign(current);
  const old = storage.getItem(LEGACY_GAME);
  if (old === null) return startCampaign(attachFreshMainRunMeta(createInitialGameState()));
  const game = readGame(parseSave(old), true);
  const draft = readDraft(parseSave(storage.getItem(LEGACY_DRAFT) ?? '{}'), true);
  return startCampaign(game, draft);
}

export const saveWarning = writable('');
let storage: StorageLike | undefined;
function openCampaign(): Campaign {
  if (typeof window !== 'undefined') {
    try {
      const loaded = loadCampaign(window.localStorage);
      storage = window.localStorage;
      return loaded;
    } catch {
      // The subscriptions will start immediately. Do not bind a writer to
      // invalid or unknown data, including an invalid v1 draft.
      saveWarning.set('تعذّر فتح الحفظ. بقي الملف الأصلي محفوظاً. صدّر نسخة أو استعد حملة من قائمة الحفظ.');
    }
  }
  return startCampaign(attachFreshMainRunMeta(createInitialGameState()));
}

let active = openCampaign();
export function currentCampaign(): Campaign {
  return active;
}

// Svelte publishes game and draft synchronously in succession. A single write
// at the end of that call stack checkpoints both, including ordered crises.
let queued = false;
function scheduleSave(): void {
  if (!storage || queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    if (!active.autosave && !active.ironman) return;
    try {
      storage!.setItem(CAMPAIGN_KEY, JSON.stringify(active));
      saveWarning.set('');
    } catch {
      saveWarning.set('تعذّر الحفظ التلقائي. صدّر نسخة من الحملة قبل إغلاق اللعبة.');
    }
  });
}

export function saveDraft(draft: TurnDirectives): void {
  active.draft = draft;
  scheduleSave();
}

export function activateCampaign(campaign: Campaign): void {
  active = campaign;
  scheduleSave();
}

export function recordDecision(action: Action, next: GameState): void {
  const m = next.macro;
  active.decisions.push({
    action: structuredClone(action), turn: active.game.turnNumber, pending: next.activeEvents.map(e => e.id),
    treasurySYP: m.treasurySYP, reservesUSD: m.reservesUSD, trust: m.civicTrust, power: m.dailyPowerHours
  });
  active.game = next;
  scheduleSave();
}

/** Persist a switch or autosave preference immediately. If storage is unavailable or
 * contains an unreadable save, avoid replacing it. Named saves remain independent. */
export function checkpoint(c: Campaign, restoring = false): void {
  if (!storage && restoring && typeof window !== 'undefined') {
    // Recovery is the only explicit operation allowed to replace a bad v2
    // checkpoint. Back it up first. v1 inputs are never overwritten.
    const local = window.localStorage;
    const bad = local.getItem(CAMPAIGN_KEY);
    if (bad !== null) local.setItem(CAMPAIGN_KEY + '_recovery_' + Date.now(), bad);
    storage = local;
  }
  if (!storage) throw new Error('تعذّر الوصول إلى الحفظ التلقائي.');
  const raw = JSON.stringify(c);
  decodeCampaign(raw);
  storage.setItem(CAMPAIGN_KEY, raw);
  saveWarning.set('');
}
