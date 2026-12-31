import { calculateTurnBudget } from './budget';
import { MAX_TURNS } from './constants';
import { quoteContract, sectors, type Contract } from './development';
import { TRADE_CUSTOMS_MAX, TRADE_LEVERAGE_MIN } from './policy';
import type { previewTurn } from './turn-manager';
import type { GameState, TurnDirectives } from './types';

// Fictional staff already on the payroll. A seat prioritizes advice only.
export const advisors = {
  finance: { label: 'الاقتصاد والصناعة', name: 'سلمى', experience: 'موازنات المنشآت', conflict: 'تميل إلى تغطية العجز ولو تباطأ الاستثمار' },
  services: { label: 'الخدمات', name: 'كريم', experience: 'تشغيل شبكات المياه', conflict: 'عمل سابقاً مع مؤسسات المياه' },
  health: { label: 'الصحة', name: 'هند', experience: 'إدارة المشافي', conflict: 'تفضّل توسعة المشافي على الرعاية المنزلية' },
  education: { label: 'التعليم', name: 'مروان', experience: 'التعليم التقاني', conflict: 'درّس في معهد تقاني' },
  governance: { label: 'الحوكمة', name: 'ريم', experience: 'تدقيق المشتريات', conflict: 'شاركت في إعداد قواعد المساءلة' },
  foreign: { label: 'الخارجية', name: 'سامر', experience: 'اتفاقات التجارة', conflict: 'يميل إلى تجديد الاتفاقات القائمة' },
};
export type Specialty = keyof typeof advisors;
export const specialties = Object.keys(advisors) as Specialty[];
export const positions = ['coordinator', 'first', 'second'] as const;
export type Position = typeof positions[number];
export type Council = Partial<Record<Position, Specialty>> & {
  reminder?: { subject: Specialty; due: number; title: string; estimate: string };
};

export function validCouncil(value: unknown): value is Council {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const c = value as Council;
  const filled = positions.map(p => c[p]).filter(v => v !== undefined);
  const r = c.reminder;
  return filled.every(v => Object.hasOwn(advisors, v)) && new Set(filled).size === filled.length &&
    (r === undefined || (!!r && Object.hasOwn(advisors, r.subject) && Number.isInteger(r.due) &&
      r.due >= 2 && r.due <= MAX_TURNS && typeof r.title === 'string' && r.title.length <= 180 &&
      typeof r.estimate === 'string' && r.estimate.length <= 300));
}

export interface Advice {
  subject: Specialty;
  title: string;
  evidence: string;
  estimate: string;
  alternative: string;
  target: string;
  order?: Contract;
}
const figure = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat('en-US', { signDisplay: 'exceptZero', maximumFractionDigits: 2 });
const areas = { health: 'hospital', education: 'university', services: 'water' } as const;
const indicators = { health: 'health', education: 'education', services: 'water' } as const;
const costs = (syp: number, usd: number) =>
  figure.format(syp / 1e9) + ' مليار ل.س و' + figure.format(usd / 1e6) + ' مليون دولار';

// All estimates start from the live draft and the same opening, never the
// future deck. They do not consume random draws or authorize an instruction.
export function advise(subject: Specialty, game: GameState, draft: TurnDirectives,
  forecast: ReturnType<typeof previewTurn>, margin: number): Advice {
  const { summary, economy, audit } = forecast;
  if (subject === 'finance') {
    const balance = summary.treasurySYP.projected;
    const net = audit.grossCapturedSYP - audit.operatingExpendedSYP;
    const deferred = draft.construction && quoteContract(game, draft.construction);
    return {
      subject, title: net < 0 ? 'راجع فجوة التشغيل قبل التوسّع' : 'افصل فائض التشغيل عن التمويل',
      evidence: 'صافي التشغيل بعد الفائدة ' + signed.format(net / 1e9) +
        ' مليار ل.س. الرصيد دون إصدار نقدي ' + figure.format((balance - audit.seignioragePrintedSYP) / 1e9) + ' مليار ل.س.',
      estimate: deferred ? 'كلفة العقد المقترح عند البدء ' + costs(deferred.costSYP, deferred.costUSD) :
        'تكلفة الاستثمار والمشتريات في المسودة ' + figure.format(audit.investmentExpendedSYP / 1e9) + ' مليار ل.س.',
      alternative: deferred ? 'قارن تأجيل العقد دوراً بتعديل الإيرادات. يؤخّر التأجيل بدء الخدمة أيضاً.' :
        'جرّب توزيعاً ضريبياً وراقب ثقة المستثمرين. قد يتراكم عجز التشغيل حتى بلا مشروع جديد.',
      target: 'taxOverview'
    };
  }
  if (subject === 'governance') {
    const id = 'CABINET_HEARING';
    const on = draft.activePoliticalActions.includes(id);
    const alt = { ...draft, activePoliticalActions: on ? draft.activePoliticalActions.filter(a => a !== id) :
      [...draft.activePoliticalActions, id] };
    const plan = calculateTurnBudget(game, draft);
    const other = calculateTurnBudget(game, alt);
    const gain = (on ? 1 : -1) * (plan.remainingPC - other.remainingPC);
    return {
      subject, title: on ? 'راجع مردود جلسة المساءلة' : gain ? 'ادرس عقد جلسة مساءلة علنية' : 'لا مكسب سياسياً إضافياً من الجلسة',
      evidence: 'المتبقي بعد الحجز ' + figure.format(plan.remainingPC) + ' نقطة' +
        (margin ? ' وهامش التنبيه ' + margin + '.' : '.'),
      estimate: 'أثر الجلسة بعد سقف الرصيد ' + signed.format(gain) + ' نقطة قبل استرداد الإقفال. بلا رسم مباشر.',
      alternative: plan.remainingPC < margin ? 'أجّل إجراءً مكلّفاً. قد ينخفض عائد تكرار الجلسة في الدور التالي.' :
        'يمكن إبقاء الرصيد للأزمات. تكرار الجلسة يتأثر بوجود هيئة النزاهة ومشاركة المعارضة.',
      target: id,
    };
  }
  if (subject === 'foreign') {
    const trade = audit.tradeSettlement;
    const lost = trade?.withheldUSD ?? 0;
    return {
      subject, title: lost > 0 ? 'عالج تعليق عوائد التجارة' : 'راقب شروط الشركاء قبل التوقيع',
      evidence: 'الجمارك ' + (draft.taxes?.customs ?? 0) + '٪ وسقف الاتفاقات ' + TRADE_CUSTOMS_MAX +
        '٪. الحد الأدنى للاستقلال السيادي ' + TRADE_LEVERAGE_MIN + ' نقطة.',
      estimate: 'العائد المحجوب هذا الدور ' + figure.format(lost / 1e6) + ' مليون دولار. الاتفاقات القائمة عند البداية ' +
        (game.relations?.deals.length ?? 0) + '.',
      alternative: lost ? 'راجع الجمارك والاستقلال معاً. استمرار الإخلال يضرّ بثقة الشركاء.' :
        'قارن رسوم التوقيع بمدة الاتفاق. تأجيله يؤخّر أول دفعة ويمكن أن يحفظ السيولة الآن.',
      target: lost && (draft.taxes?.customs ?? 0) > TRADE_CUSTOMS_MAX ? 'taxes' : 'partner'
    };
  }
  const key = indicators[subject];
  const regions = Object.entries(economy?.regions ?? {}).sort(([,a],[,b]) => a[key] - b[key]);
  const weakest = regions[0];
  if (!weakest) return {subject, title: 'المؤشر غير محسوب', evidence: 'لا تتوفر بيانات إقليمية كافية.',
    estimate: 'لا تقدير للكلفة.', alternative: 'راجع بيانات المحافظات أولاً.', target: 'construction'};
  const [province, region] = weakest;
  const order: Contract = { province, sector: areas[subject], builder: 'local' };
  const existing = game.industry?.assets.find(a => a.province === province && a.sector === order.sector && a.progress < a.duration);
  const bid = quoteContract(game, order);
  const proposed = calculateTurnBudget(game, { ...draft, construction: order });
  const evidence = game.governorates[province].nameAr + ' · أدنى مؤشر متوقّع في هذا الاختصاص ' +
    figure.format(region[key]) + ' من 100. لا يثبت الترتيب وحده وجود نقص.';
  if (existing || region[key] >= 80 || !bid || game.turnNumber + bid.duration - 1 > MAX_TURNS) {
    return { subject, evidence, title: existing ? 'تابع المشروع الجاري قبل فتح عقد مماثل' :
      'راجع تشغيل المنشآت القائمة', estimate: existing ?
        'تقدّم العمل ' + figure.format(100 * existing.progress / existing.duration) + '٪. المراجعة بلا رسم.' :
        'لا أقترح عقداً جديداً مع ارتفاع المؤشر أو ضيق الوقت للتسليم.',
      alternative: 'تحقّق من الصيانة والتغذية الكهربائية قبل تخصيص تمويل إضافي.', target: 'maintainAssets' };
  }
  const delay = {
    health: 'التأجيل يؤخّر زيادة جاهزية المشافي التي تأتي عند التسليم.',
    education: 'التأجيل يؤخّر تخريج الكوادر. لا تُضاف العمالة الماهرة قبل التسليم.',
    services: 'تأجيل المحطة يؤخّر تحسّن مؤشر المياه المرتبط بالتشغيل والصيانة.',
  }[subject];
  const publicBid = quoteContract(game, { ...order, builder: 'public' })!;
  return {
    subject, evidence, order, target: 'construction',
    title: 'دراسة ' + sectors[order.sector].name + ' في ' + game.governorates[province].nameAr,
    estimate: costs(bid.costSYP, bid.costUSD) + ' عند البدء · ' + bid.duration * 6 + ' شهراً على الأقل.',
    alternative: proposed.overBudget || !proposed.constructionFunded ?
      'التمويل غير متاح في المسودة. أجّل العقد أو راجع عرضاً أقل كلفة.' :
      'عرض الشركة العامة ' + costs(publicBid.costSYP, publicBid.costUSD) + ' بمدة ' +
        publicBid.duration * 6 + ' شهراً على الأقل. ' + delay,
  };
}
