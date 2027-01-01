import { CATEGORY_NAMES } from '../../engine/ledger';
import { foodRegister } from '../../engine/food-safety';
import type { GameState } from '../../engine/types';
import type { previewTurn } from '../../engine/turn-manager';
import { number, usd } from '../sections/treasury/development-view';

export const sectorNames = {
  finance: 'المالية', integrity: 'الحوكمة', power: 'البنية التحتية', health: 'الصحة والغذاء',
  services: 'التعليم والخدمات', production: 'الإنتاج', safety: 'الأمن والعدل', relations: 'العلاقات الخارجية',
};
export type SectorId = keyof typeof sectorNames;
type Metric = { current?: number; projected?: number };
export interface SectorLine extends Metric {
  id: SectorId; metric: string; caption: string; detail: string; link: string; option: string;
  format: (value: number) => string; lowerBetter?: boolean;
}
const points = (v: number) => number(v) + '/100';
const pct = (v: number) => number(v) + '%';

// Descriptive readings from the existing forecast. No extra points or synthetic score.
export function sectorLines(game: GameState, forecast: ReturnType<typeof previewTurn>): SectorLine[] {
  const { summary: p, economy, transactions, industry } = forecast;
  const debit = transactions.filter(t => t.account === 'treasurySYP' && t.balanceAfter < t.balanceBefore)
    .sort((a,b) => b.amount - a.amount)[0];
  const pending = foodRegister(game).filter(f => f.status === 'pending' || f.status === 'recalled');
  const sites = industry?.assets ?? [];
  const active = sites.filter(a => a.progress < a.duration);
  const relief = Object.keys(p.energy.reliefByProvince ?? {}).length;
  return [
    { id: 'finance', metric: 'الخزينة بمليارات الليرات', ...p.treasurySYP, format: v => number(v / 1e9) + 'B',
      caption: debit ? 'أكبر دفعة متوقعة من الخزينة · ' + CATEGORY_NAMES[debit.category] + ' (' + number(debit.amount / 1e9) + ' مليار ل.س)' : 'لا دفعات مسجلة في التوقع.',
      detail: 'الرصيد بعد احتساب الإيرادات والمصروفات والتمويل. راجع صافي التشغيل قبل زيادة الإنفاق.',
      link: 'مراجعة الإيرادات', option: 'corporateTaxRate' },
    { id: 'integrity', metric: 'الفساد المؤسسي', ...p.systemicCorruption, format: points, lowerBetter: true,
      caption: 'الامتثال الضريبي المتوقع ' + pct(p.taxCompliancePct.projected),
      detail: 'القيمة الأقل أفضل. تؤثر الرقابة والمناقصات في الفساد، ويؤثر الفساد في التحصيل.',
      link: 'مراسيم النزاهة', option: 'ANTI_CORRUPTION_COMMISSION' },
    { id: 'power', metric: 'ساعات الكهرباء اليومية', ...p.dailyPowerHours, format: v => number(v) + 'h',
      caption: relief ? 'تطوير محلي في ' + relief + ' من المحافظات.' : 'لا طلبات تطوير محلي ممولة هذا الدور.',
      detail: 'متوسط التغذية مرجّح بعدد السكان. الإغاثة المحلية المؤقتة محدودة بساعات الانقطاع الفعلية.',
      link: 'استثمار الشبكة', option: 'gridCapExUSD' },
    { id: 'health', metric: 'مؤشر الرعاية الصحية', current: game.economy?.healthPct, projected: economy?.healthPct, format: points,
      caption: pending.length ? 'ملفّات غذائية تتطلب متابعة · ' + pending.length : 'لا مخالفات موثّقة بانتظار التصحيح.',
      detail: 'يعكس المؤشر جاهزية المشافي والكهرباء والإدارة ونتائج الرقابة. يُرجّح بعدد السكان.',
      link: 'جولات رقابة الأغذية', option: 'foodInspection' },
    { id: 'services', metric: 'مؤشر التعليم', current: game.economy?.educationPct, projected: economy?.educationPct, format: points,
      caption: 'موظفون على جدول الرواتب · ' + number(p.civilServiceHeadcount.projected),
      detail: 'تدخل التغذية الكهربائية وكفاءة الإدارة والجامعات العاملة في حساب التعليم، ثم تُرجّح النتائج بعدد السكان.',
      link: 'مشاريع الخدمات', option: 'construction' },
    { id: 'production', metric: 'قيمة الإنتاج الصناعي', current: game.economy?.industryUSD, projected: economy?.industryUSD, format: usd,
      caption: 'قيد التنفيذ · ' + active.length + ' من أصل ' + sites.length + ' منشأة',
      detail: 'يُقدّر الإنتاج من الناتج الحقيقي والكهرباء وإنتاج المنشآت. لا يمثّل إيراداً صافياً للخزينة.',
      link: 'إدارة المنشآت', option: 'maintainAssets' },
    { id: 'safety', metric: 'الاحتقان الوطني', ...p.nationalRRI, format: points, lowerBetter: true,
      caption: 'الثقة المتوقعة · ' + pct(p.civicTrust.projected),
      detail: 'ارتفاع الاحتقان إشارة إلى الضغط الاجتماعي. لا يقيس معدل الجريمة أو جودة القضاء.',
      link: 'المصالحة والمواقف', option: 'MARTIAL_LAW' },
    { id: 'relations', metric: 'الرافعة السيادية', ...p.sovereignLeverage, format: pct,
      caption: 'الدين الخارجي المتوقع · ' + usd(p.sovereignDebtUSD.projected),
      detail: 'تؤثر شروط التمويل والرهون في هامش الاستقلال. راجع شروط الاتفاقات قبل التوقيع.',
      link: 'مراجعة الاتفاقات', option: 'partner' },
  ];
}

export function trend(row: SectorLine) {
  const {current, projected, format} = row;
  if (current == null || projected == null) return 'first';
  if (format(current) === format(projected)) return 'flat';
  return ((projected < current) === !!row.lowerBetter) ? 'better' : 'worse';
}
