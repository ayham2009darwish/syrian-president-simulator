import { simulateTurnTransitions } from '../../engine/turn-manager';
import type { GameState, TurnDirectives } from '../../engine/types';

/** Compare two closes, holding the rest of the draft fixed. Applying raw
 * design deltas to today's values misses expiring relief and shared floors. */
export function projectEffects(game: GameState, draft: TurnDirectives, id: string) {
  const p = game.governorates[id]?.strategicProject;
  if (!p || p.isExecuted) return [];
  const without = draft.provincialProjects.filter(project => project !== p.id);
  const withProject = without.length === draft.provincialProjects.length
    ? [...without, p.id] : draft.provincialProjects;
  const planned = simulateTurnTransitions(game, { ...draft, provincialProjects: withProject });
  const b = planned.governorates[id];
  if (!b.strategicProject.isExecuted) return [];
  const control = simulateTurnTransitions(game, { ...draft, provincialProjects: without });
  const a = control.governorates[id];
  const rows: { label: string; before: string; after: string; delta: string; good: boolean }[] = [];
  function add(label: string, before: number, after: number, up = false, precision = 1) {
    const from = Number(before.toFixed(precision));
    const to = Number(after.toFixed(precision));
    const diff = Number((to - from).toFixed(precision));
    const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: precision });
    rows.push({ label, before: fmt(from), after: fmt(to),
      delta: diff ? (diff > 0 ? '+' : '') + fmt(diff) : '', good: up ? diff >= 0 : diff <= 0 });
  }
  add('الاحتقان', a.prri, b.prri);
  add('التقنين سا/يوم', a.dailyBlackoutHours, b.dailyBlackoutHours);
  if (p.mineClearancePct) add('الألغام %', a.mineSaturationPct, b.mineSaturationPct);
  if (p.damageRepairedUSD) {
    add('الضرر بمليون دولار', a.unrepairedDamageUSD / 1e6, b.unrepairedDamageUSD / 1e6);
    add('تعافي الخدمات %', a.reconstructionScore * 100, b.reconstructionScore * 100, true);
  }
  const amount = (s: GameState, category: 'projectIncome' | 'wheat' | 'transit') =>
    s.transactions?.find(t => t.category === category)?.amount ?? 0;
  if (p.recurringRevenueSYPPerTurn) add('إيراد المشاريع بمليار ل.س',
    amount(control, 'projectIncome') / 1e9, amount(planned, 'projectIncome') / 1e9, true, 2);
  if (p.wheatImportSavingsUSD) add('فاتورة القمح بمليون دولار',
    amount(control, 'wheat') / 1e6, amount(planned, 'wheat') / 1e6, false, 2);
  if (p.revenueCaptureBoost) add('العبور بمليون دولار',
    amount(control, 'transit') / 1e6, amount(planned, 'transit') / 1e6, true, 2);
  if (p.sectarianAnxietyDelta) add('القلق الطائفي', a.sectarianAnxiety, b.sectarianAnxiety);
  if (p.tribalRageDelta) add('الغضب العشائري', a.tribalRageIndex ?? 0, b.tribalRageIndex ?? 0);
  if (p.golanTensionDelta) add('توتر الجولان', a.golanTensionIndex ?? 0, b.golanTensionIndex ?? 0);
  if (p.defianceDelta) add('التمرّد في درعا', a.daraaDefianceIndex ?? 0, b.daraaDefianceIndex ?? 0);
  if (p.suwaydaIntegrationBonus) {
    add('اندماج السويداء', a.suwaydaIntegrationIndex ?? 0, b.suwaydaIntegrationIndex ?? 0, true);
    add('احتمال الانفصال %', a.suwaydaSecessionProb ?? 0, b.suwaydaSecessionProb ?? 0);
  }
  if (p.skilledLaborBonus) add('الكفاءات', a.skilledLaborCount, b.skilledLaborCount, true, 0);
  return rows;
}
