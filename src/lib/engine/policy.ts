import { contracts } from './development';
import type { Difficulty, GameState, TurnDirectives } from './types';
import { difficultyRules, openingTreasurySYP } from './difficulty';
import { BASELINE_MINISTRIES } from './constants';

export const difficultyNames = {
  sandbox: 'تجريبي', easy: 'ميسّر', normal: 'عادي', hard: 'صعب', realistic: 'واقعي',
} as const;
export const partners = { jordan: 'الأردن', iraq: 'العراق', turkey: 'تركيا', gulf: 'دول الخليج', bank: 'البنك الدولي' };
export type Partner = keyof typeof partners;
export interface TradeDeal { partner: Partner; start: number; end: number; tradeUSD: number }
export const TRADE_LEVERAGE_MIN = 30;
export const TRADE_CUSTOMS_MAX = 10;
export interface TradeSettlement {
  leverage: number;
  customs: number;
  withheldUSD: number;
  suspended: Partner[];
  reasons: ('leverage' | 'customs')[];
}
export interface ExternalRelations {
  trust: Record<Partner, number>; deals: TradeDeal[]; breaches: number; completed: number;
}
export interface TaxPolicy {
  personal: number; consumption: number; customs: number; property: number;
  allowance: 'none' | 'small' | 'farm' | 'export' | 'industry';
}
export const taxLabels = { personal: 'دخل الأفراد', consumption: 'الاستهلاك', customs: 'الجمارك', property: 'العقارات' };
export const allowances = { none: 'دون إعفاء', small: 'المشروعات الصغيرة', farm: 'الزراعة', export: 'التصدير', industry: 'الصناعة' };
export const taxDefaults: TaxPolicy = { personal: 0, consumption: 0, customs: 0, property: 0, allowance: 'none' };
export const creditNames = { balanced: 'متوازن', cautious: 'حذر', housing: 'الإسكان', farm: 'الزراعة', industry: 'الصناعة' };
export type Credit = keyof typeof creditNames;
export const cap = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));
export function setDifficulty(s: GameState, level: Difficulty) {
  s.difficulty = level;
  s.macro.treasurySYP = openingTreasurySYP(level);
  const { adjustment } = difficultyRules[level];
  s.macro.reservesUSD = Math.round(s.macro.reservesUSD * (1 + adjustment / 50));
  for (const m of Object.values(s.ministries)) m.competence = cap(m.competence + adjustment);
}

function weightedRate(t: TaxPolicy) {
  return .32 * cap(t.personal, 0, 20) + .4 * cap(t.consumption, 0, 20) +
    .16 * cap(t.customs, 0, 20) + .12 * cap(t.property, 0, 20);
}

// An allowance has no effect until there is tax to waive.
export function allowanceStrength(t: TaxPolicy) {
  return t.allowance === 'none' ? 0 : Math.min(1, weightedRate(t) / 10);
}

export function additionalTax(s: GameState, d: TurnDirectives) {
  const t = d.taxes ?? taxDefaults;
  const taxBase = (s.economy?.nominalGDPUSD ?? 21.4e9) / 2 * s.macro.parallelRateSYP;
  const compliance = (s.macro.taxCompliancePct ?? 35) / 100 * (1 - s.macro.systemicCorruption / 150);
  const average = weightedRate(t);
  return Math.round(taxBase * compliance * average / 100 * (t.allowance === 'none' ? 1 : .85)
    * (1 - (s.economy?.informalPct ?? 40) / 100));
}

export function updateRelations(s: GameState, d: TurnDirectives) {
  const f: ExternalRelations = s.relations ??= { trust: {jordan: 55, iraq: 55, turkey: 55, gulf: 55, bank: 55}, deals: [], breaches: 0, completed: 0 };
  const t = s.turnNumber;
  const partner = d.partner;
  const cancelled = d.terminateDeal;
  const existing = f.deals.find(a => a.partner === partner);
  let feeUSD = 0;
  let revenueUSD = 0;
  if (existing && cancelled && partner) {
    f.trust[partner] = cap(f.trust[partner] - 25);
    f.breaches++;
    feeUSD += 5e6;
    f.deals = f.deals.filter(a => a !== existing);
  } else if (!cancelled && partner && Object.hasOwn(partners, partner) && !existing) {
    // At low trust, spend one period rebuilding credibility before signing.
    if (f.trust[partner] < 40) {
      f.trust[partner] = cap(f.trust[partner] + 10);
      feeUSD += 2e6;
    } else {
      feeUSD += 10e6;
      f.deals.push({ partner, start: t, end: t + 5, tradeUSD: Math.round(3e6 + f.trust[partner] * 30_000) });
    }
  }
  // Capture the eligibility inputs now. Facilities and principal payments
  // can move leverage across the threshold later in the same close.
  const settlement: TradeSettlement = {
    leverage: s.macro.sovereignLeverage, customs: d.taxes?.customs ?? 0,
    withheldUSD: 0, suspended: [], reasons: [],
  };
  if (settlement.leverage < TRADE_LEVERAGE_MIN) settlement.reasons.push('leverage');
  if (settlement.customs > TRADE_CUSTOMS_MAX) settlement.reasons.push('customs');
  for (const a of f.deals) {
    feeUSD += 1e6;
    if (t > a.start) {
      const compliant = !settlement.reasons.length;
      if (compliant) revenueUSD += a.tradeUSD;
      else {
        f.breaches++;
        settlement.suspended.push(a.partner);
        settlement.withheldUSD += a.tradeUSD;
      }
      f.trust[a.partner] = cap(f.trust[a.partner] + (compliant ? 2 : -8));
      if (t === a.end && compliant) f.completed++;
    }
  }
  f.deals = f.deals.filter(a => a.end > t);
  return { feeUSD, revenueUSD, settlement };
}

export function reviewCorruption(s: GameState, d: TurnDirectives) {
  // A persistent risk floor is conditional on payroll pressure, procurement and oversight.
  const wageCover = cap(s.macro.civilServiceWageSYP / Math.max(1, s.macro.monthlyFoodBasketSYP), 0, 1);
  const bidding = contracts(d).reduce((sum, order) => sum + (order.builder === 'joint' ? .5 : 1.5), 0);
  const oversight = Number(s.enactedDecrees?.includes('ANTI_CORRUPTION_COMMISSION') ?? false) +
    Number(d.activePoliticalActions.includes('CABINET_HEARING')) + Number(d.workforceStrategy === 'RETRAIN');
  const exposure = Math.max(0, 1 + (1 - wageCover) * 2 + bidding - oversight * .6);
  return cap(Math.max(exposure, s.macro.systemicCorruption + Math.max(0, exposure - 2) * .2));
}

export function institutionalReview(s: GameState, d: TurnDirectives) {
  s.macro.systemicCorruption = reviewCorruption(s, d);
  const capacity = s.workforce?.capacity ?? 1;
  for (const m of Object.values(s.ministries)) {
    const regular = BASELINE_MINISTRIES[m.id]?.allocatedBudgetSYP ?? 1;
    const funding = cap(m.allocatedBudgetSYP / Math.max(1, regular), 0, 1);
    m.competence = cap(m.competence - (1 - funding * capacity) * 2);
    m.performance = {
      capacity: Math.round(funding * capacity * m.competence),
      corruption: cap(s.macro.systemicCorruption + (50 - m.competence) / 4),
      independence: cap(s.macro.sovereignLeverage - (m.isOpposition ? 0 : 5)),
      satisfaction: Math.round((s.macro.civicTrust + funding * capacity * m.competence) / 2),
    };
  }
}
