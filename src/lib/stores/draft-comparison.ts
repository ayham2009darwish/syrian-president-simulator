import { get, writable } from 'svelte/store';
import type { GovernmentTransaction } from '../engine/ledger';
import type { GameState, TurnDirectives } from '../engine/types';
import type { previewTurn } from '../engine/turn-manager';
import { progressionBlocked } from './campaign';
import { gameStore } from './game-store';
import { budgetStore, draftStore, previewStore } from './draft-store';

type Projection = ReturnType<typeof previewTurn>;
type Snapshot = { opening: GameState; draft: TurnDirectives; forecast: Projection };

// Private to this tab. Changing the campaign, turn or event decision invalidates
// the pin even while the review is unmounted. A seed and turn number alone can
// match a different event outcome or a newly restarted game.
const pin = writable<Snapshot | null>(null);
gameStore.subscribe(() => pin.set(null));

export const draftComparison = {
  subscribe: pin.subscribe,
  save() {
    const opening = get(gameStore);
    if (progressionBlocked() || opening.isGameOver || opening.activeEvents.length ||
        get(budgetStore).overBudget) return false;
    pin.set({ opening, draft: structuredClone(get(draftStore)), forecast: get(previewStore) });
    return true;
  },
  restore() {
    const saved = get(pin);
    return !!saved && !progressionBlocked() && draftStore.restorePinnedDraft(saved.opening, saved.draft);
  },
  clear() { pin.set(null); },
};

// Compare realized changes in cash, including removed or newly added entries.
// The opening rate only determines sort order. Display original currencies.
export function largestCashChanges(
  reference: GovernmentTransaction[], current: GovernmentTransaction[], openingRate: number
) {
  type Change = Pick<GovernmentTransaction, 'category' | 'currency'> & { delta: number };
  const totals = new Map<string, Change>();
  function accumulate(entries: GovernmentTransaction[], sign: number) {
    for (const { account, category, currency, balanceAfter, balanceBefore } of entries) {
      if (account !== 'treasurySYP' && account !== 'reservesUSD') continue;
      const key = account + '/' + category;
      const entry = totals.get(key) ?? { category, currency, delta: 0 };
      entry.delta += sign * (balanceAfter - balanceBefore);
      totals.set(key, entry);
    }
  }
  accumulate(reference, -1);
  accumulate(current, 1);
  const magnitude = (change: Change) =>
    Math.abs(change.delta) * (change.currency === 'USD' ? Math.max(1, openingRate) : 1);
  return [...totals.values()].filter(row => Math.abs(row.delta) >= .01)
    .sort((a, b) => magnitude(b) - magnitude(a)).slice(0, 2);
}

export const services = {
  dailyPowerHours: 'الكهرباء · ساعة يومياً',
  healthPct: 'مؤشر الصحة · من 100',
  educationPct: 'مؤشر التعليم · من 100',
};
export type Service = keyof typeof services;

export function comparisonRows(reference: Projection, current: Projection, service: Service | '') {
  function row(label: string, a: number | undefined, b: number | undefined, scale = 1) {
    return { label, values: a != null && b != null && Number.isFinite(a) && Number.isFinite(b)
      ? [a / scale, b / scale, (b - a) / scale] : null };
  }
  const a = reference.summary, b = current.summary;
  const rows = [
    row('الخزينة · مليار ل.س', a.treasurySYP.projected, b.treasurySYP.projected, 1e9),
    row('الاحتياطي · مليون دولار', a.reservesUSD.projected, b.reservesUSD.projected, 1e6),
    row('الرصيد السياسي · نقطة', a.politicalCapital.projected, b.politicalCapital.projected),
  ];
  if (service) {
    const read = (p: Projection) => service === 'dailyPowerHours'
      ? p.summary.dailyPowerHours.projected : p.economy?.[service];
    rows.push(row(services[service], read(reference), read(current)));
  }
  return rows;
}
