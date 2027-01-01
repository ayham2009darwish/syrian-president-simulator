import type { GameState, MacroeconomicState } from './types';

export const ACCOUNT_NAMES = {
  reservesUSD: 'الاحتياطي',
  treasurySYP: 'الخزينة',
  m2MoneySupplySYP: 'الكتلة النقدية',
  sovereignDebtUSD: 'الدين الخارجي',
  iranOilDebtUSD: 'دين النفط',
  overdraftSYP: 'الدين المحلي (السحب المكشوف)',
  grantBucketUSD: 'المنح المخصّصة',
} as const;

export const CATEGORY_NAMES = {
  trade: 'عائد الاتفاقات', agreements: 'التزامات الاتفاقات', taxes: 'الضرائب الإضافية',
  development: 'التعاقد والإنشاء', machinery: 'صيانة الأصول', materials: 'استيراد مستلزمات الإنتاج', output: 'عائد المنشآت',
  staffing: "تكاليف إعادة الهيكلة",
  sweep: 'إيراد ضبط الحدود', loan: 'قرض جديد', mortgage: 'رهن سيادي',
  mortgageCost: 'عائد متنازل عنه', repudiation: 'إسقاط الدين', principal: 'سداد أصل الدين',
  buyback: 'إغلاق القرض', coupon: 'فوائد الدين القديم', interest: 'فوائد القروض',
  oilInterest: 'خدمة دين النفط', grants: 'منح للمشاريع', facilities: 'دفعات التسهيلات',
  phosphate: 'الفوسفات', oil: 'النفط', flight: 'المجال الجوي', transit: 'معبر نصيب',
  ports: 'الموانئ', remittances: 'الحوالات', assets: 'تسويات وبيع أصول', land: 'استثمار الأراضي',
  wheat: 'استيراد القمح بعد المعونة العينية', fuel: 'استيراد الوقود',
  grid: 'استثمار الشبكة', inspection: 'رقابة الأغذية', clearance: 'إزالة التلوث', power: 'تطوير شبكة محلية',
  imports: 'استيراد طارئ', liaison: 'بعثة الارتباط', auction: 'مزاد الدولار',
  projects: 'المشاريع الاستراتيجية', corporate: 'ضريبة الشركات', telecom: 'ضريبة الاتصالات',
  surcharge: 'رسوم الوقود', utilities: 'تحصيل الفواتير', dividends: 'أرباح شركات الدولة',
  productivity: 'عائد الطاقة الإنتاجية', projectIncome: 'إيرادات المشاريع',
  salaries: 'رواتب مدنية', military: 'رواتب عسكرية', subsidy: 'دعم الغذاء',
  administration: 'تشغيل الوزارات', border: 'نفقات الحدود', overdraftInterest: 'فائدة العجز',
  procurement: 'شراء القمح محلياً', experts: 'استقطاب الخبرات', allowance: 'منحة اجتماعية',
  charity: 'صندوق التكافل', printing: 'إصدار نقدي', overdraft: 'تغيّر السحب المكشوف',
  crisis: 'تسوية أزمة', fxCoverage: 'تغطية نفقات الأزمة بالدولار',
  uncovered: 'التزامات غير مغطاة عند نفاد الاحتياطي',
} as const;

type Account = keyof typeof ACCOUNT_NAMES;
type Category = keyof typeof CATEGORY_NAMES;
export interface GovernmentTransaction {
  id: string;
  turn: number;
  account: Account;
  currency: 'SYP' | 'USD';
  category: Category;
  source: Account | Category;
  destination: Account | Category;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  recurring: boolean;
  relatedDecisionId?: string;
}

export type Entry = [category: Category, amount: number, recurring?: boolean, decision?: string];

function balances(macro: MacroeconomicState): Record<Account, number> {
  return {
    reservesUSD: macro.reservesUSD, treasurySYP: macro.treasurySYP,
    m2MoneySupplySYP: macro.m2MoneySupplySYP,
    sovereignDebtUSD: macro.sovereignDebtUSD ?? 0, iranOilDebtUSD: macro.iranOilDebtUSD ?? 0,
    overdraftSYP: Math.max(0, -macro.treasurySYP), grantBucketUSD: macro.grantBucketUSD ?? 0,
  };
}

/** A temporary journal for one transition. Keep the receipt on state, never the class. */
export class Journal {
  readonly rows: GovernmentTransaction[];
  private running: Record<Account, number>;
  private turn: number;

  constructor(state: GameState, appendEvent = false) {
    this.turn = state.turnNumber;
    this.running = balances(state.macro);
    // Keep only the latest signed budget and all following crisis receipts.
    // The following rehearsal starts from the already settled cash balances.
    this.rows = appendEvent ? [...(state.transactions ?? [])] : [];
    this.phase = appendEvent ? 'event' : 'turn';
  }
  private phase: 'turn' | 'event';

  post(account: Account, category: Category, delta: number, recurring = false, decision?: string) {
    if (delta === 0) return;
    if (!Number.isFinite(delta)) throw new RangeError('Non-finite transaction: ' + category);
    const before = this.running[account];
    this.running[account] += delta;
    this.rows.push({
      id: this.turn + '-' + this.phase + '-' + this.rows.length,
      turn: this.turn, account, category, currency: account.endsWith('USD') ? 'USD' : 'SYP',
      source: delta > 0 ? category : account, destination: delta > 0 ? account : category,
      amount: Math.abs(delta), balanceBefore: before, balanceAfter: this.running[account],
      recurring, ...(decision ? { relatedDecisionId: decision } : {}),
    });
  }

  /** For mutations made in place, record the exact realized change, including clamps. */
  capture(macro: MacroeconomicState, account: Account, category: Category, decision?: string) {
    this.post(account, category, balances(macro)[account] - this.running[account], false, decision);
  }

  close(state: GameState) {
    this.capture(state.macro, 'overdraftSYP', 'overdraft');
    // The engine floors FX at zero on insolvency. Report the shortfall
    // explicitly so gross obligations remain visible, without booking revenue.
    if (this.running.reservesUSD < 0 && state.macro.reservesUSD === 0) {
      this.post('reservesUSD', 'uncovered', -this.running.reservesUSD);
    }
    state.transactions = this.rows;
  }
}

/** Audit totals and receipts are built from exactly the same ordered entries. */
export function postTotal(
  journal: Journal | undefined, account: 'treasurySYP' | 'reservesUSD',
  sign: 1 | -1, entries: Entry[]
): number {
  let total = 0;
  for (const [category, amount, recurring, decision] of entries) {
    journal?.post(account, category, sign * amount, recurring, decision);
    total += amount;
  }
  return total;
}
