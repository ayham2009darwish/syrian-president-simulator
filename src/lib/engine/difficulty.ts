import { BASELINE_MACRO } from './constants';
import type { Difficulty } from './types';

/** Starting competence points, draw probabilities and added delay risk. */
export const difficultyRules = {
  sandbox:   { adjustment: 30,  respite: .6,  extra: 0,  delay: 0 },
  easy:      { adjustment: 12,  respite: .25, extra: 0,  delay: 0 },
  normal:    { adjustment: 0,   respite: 0,   extra: 0,  delay: 0 },
  hard:      { adjustment: -6,  respite: 0,   extra: .2, delay: 0 },
  realistic: { adjustment: -10, respite: 0,   extra: .4, delay: .06 },
} satisfies Record<Difficulty, object>;

/** New campaigns only. Initial liquidity buys roughly two or one periods
 * of default net spending. It is never a receipt in the turn ledger. */
export function openingTreasurySYP(level: Difficulty) {
  if (level === 'sandbox') return 110e9;
  if (level === 'easy') return 60e9;
  return BASELINE_MACRO.treasurySYP;
}

export function difficultySummary(level: Difficulty): string {
  const { adjustment, respite, extra, delay } = difficultyRules[level];
  const start = adjustment
    ? `تبدأ باحتياطي ${adjustment > 0 ? 'أعلى' : 'أقل'} بنسبة ${Math.abs(adjustment) * 2}٪ وكفاءة وزارية ${adjustment > 0 ? 'أعلى' : 'أقل'} بمقدار ${Math.abs(adjustment)} نقطة.`
    : 'تبدأ بالاحتياطي والكفاءة الوزارية الأساسيين.';
  const draws = respite
    ? `احتمال تخطّي السحب العشوائي ${respite * 100}٪.`
    : extra ? `عند توافر أزمات عشوائية إضافية، احتمال سحب أزمة ثانية ${extra * 100}٪.` : 'أزمة عشوائية واحدة عند توافرها.';
  const delays = delay ? ` يزيد خطر تأخّر البناء بمقدار ${delay * 100} نقاط مئوية.` : '';
  return `خزينة البداية ${openingTreasurySYP(level) / 1e9} مليار ل.س. ${start} ${draws}${delays} لا تتغيّر الأحداث الإلزامية.`;
}
