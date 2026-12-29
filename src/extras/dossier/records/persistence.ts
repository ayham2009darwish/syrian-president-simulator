import {
  createRecordsStore, getAchievementsStorageKey, getCountersStorageKey,
  getRunsStorageKey, type RecordsStorageLike,
} from '../../../lib/records';
import { withStorageLock } from '../../../lib/stores/storage-lock';
import { SAVE_KEY } from '../engine/engine';
import type { DossierCard, DossierState } from '../engine/types';
import { applyDossierRecordsTransition, dossierRecords } from './store';

export class DossierConflict extends Error {}

/** Keep all writes in memory until the decision and its rewards are known.
 * localStorage has no transactions. Under the origin lock, restore the original
 * values on quota errors and replace/remove the playable checkpoint LAST. */
export function persistDossierDecision(
  storage: RecordsStorageLike,
  previous: DossierState,
  next: DossierState,
  card: DossierCard | null,
) {
  const prior = storage.getItem(SAVE_KEY);
  if (prior !== JSON.stringify(previous)) throw new DossierConflict();
  const ns = dossierRecords.namespace;
  const keys = [getRunsStorageKey(ns), getAchievementsStorageKey(ns), getCountersStorageKey(ns)];
  const before = new Map(keys.map(key => [key, storage.getItem(key)]));
  const pending = new Map<string, string>();
  const staged = createRecordsStore(ns, {
    storage: {
      getItem: key => pending.get(key) ?? before.get(key) ?? null,
      setItem: (key, value) => { pending.set(key, value); },
      removeItem: key => { pending.delete(key); },
    },
  });
  // Postponing replaces the card but never awards a turn or achievements.
  if (card) applyDossierRecordsTransition(previous, next, card, staged);
  const written: string[] = [];
  try {
    for (const key of keys) {
      const value = pending.get(key);
      if (value === undefined) continue;
      storage.setItem(key, value);
      written.push(key);
    }
    if (next.isGameOver) storage.removeItem(SAVE_KEY);
    else storage.setItem(SAVE_KEY, JSON.stringify(next));
  } catch (error) {
    if (next.runMeta) next.runMeta.recorded = false;
    for (const key of written.reverse()) {
      const value = before.get(key);
      if (value == null) storage.removeItem(key);
      else storage.setItem(key, value);
    }
    throw error;
  }
}

export function saveDecision(previous: DossierState, next: DossierState, card: DossierCard | null) {
  return withStorageLock(SAVE_KEY, () => {
    persistDossierDecision(window.localStorage, previous, next, card);
    dossierRecords.reload(true);
  });
}
