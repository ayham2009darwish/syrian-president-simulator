import { taxDefaults } from '../../engine/policy';
import { previewTurn } from '../../engine/turn-manager';
import type { GameState, TurnDirectives } from '../../engine/types';

type Preview = ReturnType<typeof previewTurn>;
export type BudgetField = 'telecomExciseRate' | 'taxes' | 'foodSubsidyLevel';
export interface BudgetOption {
  field: BudgetField;
  label: string;
  draft: TurnDirectives;
  closing: number;
  investorDelta: number;
  unrestDelta: number;
}

/** Each example is one independent change to this exact draft. The simulation,
 * including exemptions and effective collection, determines the cash outcome. */
export function budgetOptions(game: GameState, draft: TurnDirectives, base: Preview): BudgetOption[] {
  const openingPlan = base.summary.treasurySYP.projected;
  if (openingPlan >= 0 || game.isGameOver || game.activeEvents.length) return [];
  const options: BudgetOption[] = [];
  function quote(field: BudgetField, label: string, next: TurnDirectives): BudgetOption {
    const p = previewTurn(game, next);
    return {
      field, label, draft: next, closing: p.summary.treasurySYP.projected,
      investorDelta: (p.economy?.confidence ?? 0) - (base.economy?.confidence ?? 0),
      unrestDelta: p.summary.nationalRRI.projected - base.summary.nationalRRI.projected,
    };
  }
  // With the rest of the draft fixed, each of these two taxes has monotonic
  // same-turn receipts. Find the first legal step that covers the overdraft,
  // or show the shortfall even at the ceiling. Never round the comparison.
  function findRate(current: number, max: number, at: (rate: number) => BudgetOption) {
    if (current >= max) return;
    let low = Math.floor(current) + 1;
    let best = at(max);
    if (best.closing <= openingPlan) return;
    if (best.closing >= 0) {
      let high = max;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        const trial = at(mid);
        if (trial.closing < 0) low = mid + 1;
        else { best = trial; high = mid; }
      }
    }
    options.push(best);
  }
  const taxes = draft.taxes ?? taxDefaults;
  findRate(draft.telecomExciseRate, 30, rate => quote('telecomExciseRate',
    `رسم الاتصالات من ${draft.telecomExciseRate}٪ إلى ${rate}٪`, { ...draft, telecomExciseRate: rate }));
  findRate(taxes.personal, 20, rate => quote('taxes',
    `ضريبة دخل الأفراد من ${taxes.personal}٪ إلى ${rate}٪`, { ...draft, taxes: { ...taxes, personal: rate } }));
  if (draft.foodSubsidyLevel !== 'AUSTERE') {
    const generous = draft.foodSubsidyLevel === 'GENEROUS';
    const saving = quote('foodSubsidyLevel', generous ? 'دعم الغذاء من موسّع إلى اعتيادي' : 'دعم الغذاء من اعتيادي إلى تقشّف',
      { ...draft, foodSubsidyLevel: generous ? 'STANDARD' : 'AUSTERE' });
    if (saving.closing > openingPlan) options.push(saving);
  }
  return options;
}
