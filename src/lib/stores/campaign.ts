import { carryForward } from '../engine/directives';
import { validCouncil, type Council } from '../engine/council';
import { get, writable } from 'svelte/store';
import { createInitialGameState } from '../engine/baseline';
import { getDefaultTurnDirectives } from '../engine/turn-manager';
import type { GameState, TurnDirectives } from '../engine/types';
import { MAX_TURNS } from '../engine/constants';
import { replayCampaign } from './replay';
import { withStorageLock } from './storage-lock';
import { attachFreshMainRunMeta, separateRestoredRun } from './main-records';
import {
  CAMPAIGN_KEY, LEGACY_DRAFT, LEGACY_GAME, needsRulesUpgrade, RULES_VERSION, parseSave, readDraft, readGame, requireSave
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
  council?: Council;
}

export function startCampaign(game: GameState, draft = getDefaultTurnDirectives()): Campaign {
  return {
    schema: 2, engineVersion: RULES_VERSION, name: 'العهد الرئاسي', autosave: true,
    ironman: false, initial: structuredClone(game), game, draft, decisions: []
  };
}

export function decodeCampaign(raw: string): Campaign {
  const data = parseSave(raw) as Campaign;
  const upgrading = needsRulesUpgrade(data?.engineVersion);
  requireSave(data?.schema === 2 && (upgrading || data.engineVersion === RULES_VERSION) &&
    typeof data.name === 'string' && data.name.length <= 80 &&
    typeof data.autosave === 'boolean' && typeof data.ironman === 'boolean' &&
    Array.isArray(data.decisions) && data.decisions.length <= 512);
  requireSave(data.council === undefined || validCouncil(data.council));
  data.game = readGame(data.game, false, upgrading);
  data.initial = readGame(data.initial, false, upgrading);
  requireSave(data.initial.seed === data.game.seed && data.initial.turnNumber <= data.game.turnNumber);
  data.draft = readDraft(data.draft);
  let turn = data.initial.turnNumber;
  let queue = data.initial.activeEvents.map(event => event.id);
  for (const step of data.decisions) {
    requireSave(step?.turn === turn && turn <= MAX_TURNS && Array.isArray(step.pending) &&
      step.pending.every(id => typeof id === 'string') &&
      [step.treasurySYP, step.reservesUSD, step.trust, step.power].every(Number.isFinite));
    const a = step.action;
    if (a?.kind === 'turn') {
      requireSave(!queue.length);
      a.directives = readDraft(a.directives);
      turn++;
    } else {
      requireSave((a?.kind === 'penalty' || (a?.kind === 'option' && typeof a.optionId === 'string')) &&
        typeof a.eventId === 'string' && queue.includes(a.eventId));
      requireSave(JSON.stringify(queue.filter(id => id !== a.eventId)) === JSON.stringify(step.pending));
    }
    queue = step.pending;
  }
  // Old logs cannot be re-simulated under revised economics. Check their
  // chronology and final receipt before rebasing from the actual checkpoint.
  const final = data.decisions.at(-1);
  const { game, initial } = data;
  // Only a new or upgraded baseline can legitimately predate the journal.
  if (data.engineVersion !== '2.0' && data.decisions.some(step => step.action.kind === 'turn')) {
    requireSave(Array.isArray(game.transactions));
  }
  requireSave(turn === game.turnNumber && JSON.stringify(queue) === JSON.stringify(game.activeEvents.map(e => e.id)) &&
    game.macro.treasurySYP === (final?.treasurySYP ?? initial.macro.treasurySYP) &&
    game.macro.reservesUSD === (final?.reservesUSD ?? initial.macro.reservesUSD) &&
    game.macro.civicTrust === (final?.trust ?? initial.macro.civicTrust) &&
    game.macro.dailyPowerHours === (final?.power ?? initial.macro.dailyPowerHours) &&
    game.isGameOver === Boolean(game.failState?.isFailed || game.centuryEnding) &&
    (turn <= MAX_TURNS || game.isGameOver) && (!game.centuryEnding || turn === MAX_TURNS + 1));
  if (upgrading) {
    if (game.failState?.isFailed && final?.action.kind === 'turn') {
      game.failState.failedTurn = final.turn;
      game.failState.failedYear = game.calendarYear - (game.season === 'H1_HARVEST' ? 1 : 0);
    }
    if (data.engineVersion !== '2.3') {
      // Older versions never resumed uncommitted local orders. Preserve the
      // other fields for archive inspection and leave the source copy intact.
      data.draft.provincialProjects = [];
      data.draft.powerBoostGovId = data.draft.deminingPriorityId = null;
      delete data.draft.construction;
      delete data.draft.additionalContracts;
      delete data.draft.additionalPowerGovIds;
      delete data.draft.additionalDeminingGovIds;
      delete data.draft.constructionActions;
      delete data.draft.foodInspection;
    }
    data.engineVersion = RULES_VERSION;
    data.initial = structuredClone(game);
    data.decisions = [];
  }
  return data;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function loadCampaign(storage: StorageLike): Campaign {
  const current = storage.getItem(CAMPAIGN_KEY);
  if (current !== null) {
    const decoded = decodeCampaign(current);
    replayCampaign(decoded);
    return decoded;
  }
  const old = storage.getItem(LEGACY_GAME);
  if (old === null) return startCampaign(attachFreshMainRunMeta(createInitialGameState()));
  const game = readGame(parseSave(old), true);
  const draft = readDraft(parseSave(storage.getItem(LEGACY_DRAFT) ?? '{}'), true);
  return startCampaign(game, carryForward(draft));
}

export const saveWarning = writable('');
export const saveConflict = writable(false);
export const retryNeeded = writable(false);
export const recoveryPrefix = CAMPAIGN_KEY + '_recovery_';
const fallbackKey = CAMPAIGN_KEY + '_pending';
const conflictMessage = 'تغيّرت الحملة في نافذة أخرى. أعد تحميل آخر حفظ قبل المتابعة.';
let storage: StorageLike | undefined;
// Compare the full serialized revision, including identity and uncommitted drafts.
let expected: string | null = null;
let backupNeeded = false;

function markConflict() {
  saveConflict.set(true);
  saveWarning.set(conflictMessage);
}

function openCampaign(): Campaign {
  if (typeof window !== 'undefined') {
    try {
      const local = window.localStorage;
      expected = local.getItem(CAMPAIGN_KEY);
      const loaded = loadCampaign(local);
      backupNeeded = !!expected && needsRulesUpgrade(JSON.parse(expected).engineVersion);
      storage = local;
      separateRestoredRun(loaded.game, loaded.initial);
      // A quota failure may have left a newer locked checkpoint in this tab.
      // Ignore it if any tab has advanced or replaced the durable campaign.
      try {
        const pending = JSON.parse(window.sessionStorage.getItem(fallbackKey) ?? 'null');
        if (pending && pending.base === expected) {
          const recovered = decodeCampaign(pending.raw);
          if (recovered.ironman && recovered.game.runMeta?.runId === loaded.game.runMeta?.runId) {
            replayCampaign(recovered);
            retryNeeded.set(true);
            return recovered;
          }
        }
      } catch { /* disabled session storage or an unusable fallback */ }
      return loaded;
    } catch {
      // Never bind the initial subscriptions to an unreadable checkpoint.
      storage = undefined;
      backupNeeded = expected !== null;
      saveWarning.set('تعذّر فتح الحفظ. بقي الملف الأصلي محفوظاً. نزّل بيانات الاسترداد أو استعد حملة من قائمة الحفظ.');
    }
  }
  return startCampaign(attachFreshMainRunMeta(createInitialGameState()));
}

let active = openCampaign();
const members = writable<Council>(active.council ?? {});
export const councilStore = {
  subscribe: members.subscribe,
  save(value: Council) {
    if (progressionBlocked() || !validCouncil(value)) return false;
    active.council = structuredClone(value);
    members.set(active.council);
    scheduleSave();
    return true;
  },
};
export function currentCampaign(): Campaign {
  return active;
}

export function progressionBlocked(): boolean {
  return get(saveConflict) || (active.ironman && get(retryNeeded));
}

if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('storage', event => {
    if (event.key !== CAMPAIGN_KEY && event.key !== null) return;
    if (storage && storage.getItem(CAMPAIGN_KEY) !== expected) markConflict();
  });
  window.addEventListener('beforeunload', event => {
    if (!get(retryNeeded)) return;
    event.preventDefault();
    event.returnValue = true;
  });
}

function writeCheckpoint(local: StorageLike, raw: string) {
  if (get(saveConflict) || local.getItem(CAMPAIGN_KEY) !== expected) {
    markConflict();
    throw new Error(conflictMessage);
  }
  if (backupNeeded && expected !== null) {
    // Failure here leaves the original in place, including the old decision log.
    const key = recoveryPrefix + Date.now();
    local.setItem(key, expected);
    backupNeeded = false;
  }
  if (raw !== expected) local.setItem(CAMPAIGN_KEY, raw);
  expected = raw;
  storage = local;
  retryNeeded.set(false);
  saveWarning.set('');
  try { window.sessionStorage.removeItem(fallbackKey); } catch { /* optional */ }
}

function warnFailedAutosave() {
  if (get(saveConflict)) return;
  retryNeeded.set(true);
  if (active.ironman) {
    try {
      window.sessionStorage.setItem(fallbackKey, JSON.stringify({ base: expected, raw: JSON.stringify(active) }));
    } catch { /* Retry still holds the full checkpoint in memory. */ }
    saveWarning.set('تعذّر حفظ المسار المغلق. توقّفت القرارات مؤقتاً. أبقِ النافذة مفتوحة ووفّر مساحة ثم أعد محاولة الحفظ.');
  } else {
    saveWarning.set('تعذّر الحفظ التلقائي. أعد المحاولة أو صدّر نسخة من الحملة قبل إغلاق اللعبة.');
  }
}

// Svelte publishes game and draft synchronously in succession. A single write
// at the end of that call stack checkpoints both, including ordered crises.
let queued = false;
function scheduleSave(): void {
  if (!storage || queued || get(saveConflict)) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    const run = active;
    if (!run.autosave && !run.ironman && !backupNeeded) return;
    void withStorageLock(CAMPAIGN_KEY, () => {
      if (run !== active || (!run.autosave && !run.ironman && !backupNeeded)) return;
      writeCheckpoint(storage!, JSON.stringify(run));
    }).catch(warnFailedAutosave);
  });
}

export function saveDraft(draft: TurnDirectives): void {
  active.draft = draft;
  scheduleSave();
}

export function activateCampaign(campaign: Campaign): void {
  separateRestoredRun(campaign.game, campaign.initial);
  active = campaign;
  members.set(active.council ?? {});
  scheduleSave();
}

export function recordDecision(action: Action, next: GameState): void {
  const m = next.macro;
  active.decisions.push({
    action: structuredClone(action), turn: active.game.turnNumber, pending: next.activeEvents.map(e => e.id),
    treasurySYP: m.treasurySYP, reservesUSD: m.reservesUSD, trust: m.civicTrust, power: m.dailyPowerHours
  });
  if (action.kind === 'turn') active.draft = carryForward(action.directives);
  active.game = next;
  if (active.council?.reminder && active.council.reminder.due < next.turnNumber) {
    delete active.council.reminder;
    members.set(active.council);
  }
  scheduleSave();
}

/** Persist a switch or autosave preference immediately. If storage is unavailable or
 * contains an unreadable save, avoid replacing it. Named saves remain independent. */
export async function checkpoint(c: Campaign, restoring = false): Promise<void> {
  const local = storage ?? (restoring && typeof window !== 'undefined' ? window.localStorage : null);
  if (!local) throw new Error('تعذّر الوصول إلى الحفظ التلقائي.');
  if (restoring) {
    replayCampaign(c);
    separateRestoredRun(c.game, c.initial);
  }
  const raw = JSON.stringify(c);
  decodeCampaign(raw);
  await withStorageLock(CAMPAIGN_KEY, () => writeCheckpoint(local, raw));
}
