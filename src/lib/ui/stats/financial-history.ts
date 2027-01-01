import { ACCOUNT_NAMES, CATEGORY_NAMES, type GovernmentTransaction } from '../../engine/ledger';
import type { Campaign } from '../../stores/campaign';
import { replaySteps } from '../../stores/replay';
import { csv, period } from './dashboard';

export interface FinancialStep {
  index: number;
  turn: number;
  title: string;
  crisis: boolean;
  beforeSYP: number;
  afterSYP: number;
  beforeUSD: number;
  afterUSD: number;
  wage?: { nominal: number; real: number; recurring: boolean; increase: number };
  entries: GovernmentTransaction[];
}

/** Rebuild only on request, never inside the live save. Event receipts append
 * to the last turn. Consuming just their new rows avoids double counting. */
export async function financialHistory(campaign: Campaign, signal?: AbortSignal) {
  const history: FinancialStep[] = [];
  let started = performance.now();
  for (const { previous, game, checkpoint, index } of replaySteps(campaign)) {
    signal?.throwIfAborted();
    const { turn, action } = checkpoint;
    const event = action.kind === 'turn' ? undefined : previous.activeEvents.find(e => e.id === action.eventId);
    const option = action.kind === 'option' ? event?.options.find(o => o.id === action.optionId) : undefined;
    const title = action.kind === 'turn' ? 'إقفال الموازنة' :
      [event?.titleAr, option?.labelAr ?? 'لم تُحسم'].filter(Boolean).join(' · ');
    const offset = action.kind === 'turn' ? 0 : previous.transactions?.length ?? 0;
    const entries = game.transactions?.slice(offset) ?? [];
    for (const key of ['treasurySYP', 'reservesUSD'] as const) {
      let balance = previous.macro[key];
      for (const row of entries) {
        if (row.account !== key) continue;
        if (Math.abs(balance - row.balanceBefore) > .005) throw new Error('انقطاع في تسلسل الأرصدة');
        balance = row.balanceAfter;
      }
      if (Math.abs(balance - game.macro[key]) > .005) throw new Error('اختلاف في رصيد الإقفال');
    }
    const wage = action.kind === 'turn' ? {
      nominal: game.macro.civilServiceWageSYP,
      real: game.macro.civilServiceWageSYP / (game.economy?.priceIndex ?? 1),
      recurring: !!action.directives.wageRecurring,
      increase: action.directives.wageBumpPercent,
    } : undefined;
    history.push({
      index, turn, title, crisis: action.kind !== 'turn', wage, entries,
      beforeSYP: previous.macro.treasurySYP, afterSYP: game.macro.treasurySYP,
      beforeUSD: previous.macro.reservesUSD, afterUSD: game.macro.reservesUSD,
    });
    if (performance.now() - started > 16) {
      await new Promise(resolve => setTimeout(resolve, 0));
      signal?.throwIfAborted();
      started = performance.now();
    }
  }
  return history;
}

export function financialCsv(history: FinancialStep[]) {
  return csv([
    ['الدور', 'الموسم', 'الخطوة', 'الحصيلة أو الأزمة', 'معرّف الحركة', 'الحساب', 'العملة', 'البند',
      'الرصيد السابق', 'صافي الحركة', 'الرصيد اللاحق', 'الدورية', 'القرار المرتبط'],
    ...history.flatMap(step => {
      const prefix = [step.turn, period(step.turn), step.index + 1, step.title];
      if (!step.entries.length) return [[...prefix, '', '', '', 'دون حركة مالية', '', '', '', '', '']];
      return step.entries.map(r => [...prefix, r.id, ACCOUNT_NAMES[r.account], r.currency, CATEGORY_NAMES[r.category],
        r.balanceBefore, r.balanceAfter - r.balanceBefore, r.balanceAfter, r.recurring ? 'متكرر' : 'مرة واحدة',
        r.relatedDecisionId ?? '']);
    }),
  ]);
}
