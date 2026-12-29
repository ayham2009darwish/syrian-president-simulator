import { type Campaign, decodeCampaign } from './campaign';
import { playedTurn } from '../records/main-achievements';
import { MAX_TURNS } from '../engine/constants';
import { requireSave } from './save-migration';

export interface SlotInfo { id: number; name: string; turn: number; saved: number }
interface SlotData extends SlotInfo { raw: string }

/** Add-only save points. Same-name slots are kept independently. */
async function query<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('president-archive', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('slots', { keyPath: 'id', autoIncrement: true });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(open.result);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('slots', mode);
      const request = operation(tx.objectStore('slots'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export function storeSlot(c: Campaign) {
  requireSave(!c.ironman || c.game.isGameOver);
  const raw = JSON.stringify(c);
  decodeCampaign(raw);
  return query('readwrite', s => s.add({ name: c.name, turn: playedTurn(c.game), saved: Date.now(), raw }));
}

export async function listSlots(): Promise<SlotInfo[]> {
  const rows: SlotData[] = await query('readonly', s => s.getAll());
  return rows.reverse().map(({ id, name, turn, saved }) => ({ id, name, turn: Math.min(turn, MAX_TURNS), saved }));
}

export async function loadSlot(id: number) {
  const row: SlotData = await query('readonly', s => s.get(id));
  requireSave(row?.raw);
  return decodeCampaign(row.raw);
}
