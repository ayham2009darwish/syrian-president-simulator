import { publicDebt } from './public-debt';
import type { GameState } from './types';

/** A row contains the eleven *unrounded* pillar contributions at one close.
 * The column order and targets are part of the versioned scoring rules. */
export const SCORE_VERSION = 3;
export const EXCELLENCE_TARGET = 94.9;
export type ScoreHistory = { version: typeof SCORE_VERSION; rows: number[][] };

type Indicators = {
  realGDPUSD: number;
  growthPct: number;
  employmentPct: number;
  povertyPct: number;
  coverageMonths: number;
  industryUSD: number;
  educationPct: number;
  healthPct: number;
  environmentPct: number;
  debtRatioPct: number;
  inflationPct: number;
};

export function mean(values: number[]) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

/** Older campaigns have no output accounts. Use explicit proxies, never
 * manufacture observations for turns before the scoring upgrade. */
export function nationalIndicators(state: GameState): Indicators {
  const { macro: m } = state;
  const e = (state as GameState & { economy?: Partial<Indicators> }).economy;
  const capacity = m.productiveCapacityPct ?? 20;
  const provinces = Object.values(state.governorates);
  const hospitals = mean(provinces.map(g => g.activeHospitalsPct));
  const realGDPUSD = e?.realGDPUSD ?? (12 + capacity * 0.35) * 1e9;
  return {
    realGDPUSD,
    growthPct: e?.growthPct ?? capacity / 16,
    employmentPct: e?.employmentPct ?? 55 + capacity * 0.4,
    povertyPct: e?.povertyPct ?? 85 - m.civicTrust * 0.56,
    coverageMonths: e?.coverageMonths ?? m.reservesUSD / (320e6 / 2.4),
    industryUSD: e?.industryUSD ?? realGDPUSD * (0.08 + capacity / 600),
    educationPct: e?.educationPct ?? 40 + capacity * 0.48,
    healthPct: e?.healthPct ?? hospitals,
    environmentPct: e?.environmentPct ?? 100 - mean(provinces.map(g => g.mineSaturationPct)),
    debtRatioPct: e?.debtRatioPct ?? 100 * publicDebt(m).total / Math.max(1, realGDPUSD),
    inflationPct: e?.inflationPct ?? m.annualInflationPct,
  };
}

function metric(label: string, value: number, target: number, zero = 0, unit = '%', diminishing = false) {
  const linear = Math.max(0, Math.min(1, (value - zero) / (target - zero)));
  const fraction = diminishing ? Math.sqrt(linear) : linear;
  return { label, value, target, zero, unit, diminishing, fraction };
}

function pillar(label: string, maximum: number, ...metrics: ReturnType<typeof metric>[]) {
  return { label, maximum, metrics, points: maximum * mean(metrics.map(m => m.fraction)) };
}

function pillars(state: GameState) {
  const { macro: m } = state;
  const e = nationalIndicators(state);
  const provinces = Object.values(state.governorates);
  const recovery = provinces.map(g => g.reconstructionScore * 100);
  const localPower = provinces.map(g => 24 - g.dailyBlackoutHours);
  // A floor rewards closing a regional gap by lifting underserved areas.
  // Lowering service in the best province cannot increase this measure.
  const floor = (values: number[]) => values.length ? Math.min(...values) : 0;
  return [
    pillar('الإنتاجية الاقتصادية', 15,
      metric('القدرة الإنتاجية', m.productiveCapacityPct ?? 20, 75),
      metric('الناتج الصناعي بمليارات الدولارات', e.industryUSD / 1e9, 6, 0, ''),
      metric('النمو الحقيقي', e.growthPct, 5, -5)),
    pillar('الاستدامة المالية', 10,
      metric('الدين من الناتج', e.debtRatioPct, 15, 100),
      metric('تغطية الواردات', e.coverageMonths, 6, 0, ' شهر', true)),
    pillar('إعادة الإعمار', 15, metric('متوسط تعافي المحافظات', mean(recovery), 82)),
    pillar('الخدمات العامة', 10,
      metric('ساعات الكهرباء الوطنية', m.dailyPowerHours, 24, 0, ' س'),
      metric('متوسط التغذية المحلية', mean(localPower), 24, 0, ' س')),
    pillar('مستوى المعيشة', 10,
      metric('التوظيف', e.employmentPct, 98, 65),
      metric('الفقر', e.povertyPct, 15, 60),
      metric('مقدار التضخم أو الانكماش', Math.abs(e.inflationPct), 4, 75)),
    pillar('النزاهة المؤسسية', 10,
      metric('الفساد', m.systemicCorruption, 5, 100),
      metric('الثقة الشعبية', m.civicTrust, 90)),
    pillar('التكامل الوطني', 10,
      metric('تعافي المحافظة الأقل تأهيلاً', floor(recovery), 65),
      metric('التغذية في المحافظة الأقل خدمة', floor(localPower), 22, 0, ' س'),
      metric('اندماج السويداء', state.governorates.as_suwayda?.suwaydaIntegrationIndex ?? 0, 80)),
    pillar('الأمن والاستقرار', 5, metric('مخاطر الاضطرابات', m.nationalRRI, 10, 100)),
    pillar('التعليم والصحة', 5, metric('التعليم', e.educationPct, 80), metric('الصحة', e.healthPct, 80)),
    pillar('الاستدامة البيئية', 5, metric('جودة البيئة', e.environmentPct, 80)),
    pillar('الاستقلال الاستراتيجي', 5, metric('الرافعة السيادية', m.sovereignLeverage, 65)),
  ];
}

/** Called once per committed half-year, never in the preview path. */
export function recordNationalScore(state: GameState): void {
  const rows = state.scoreHistory?.version === SCORE_VERSION ? state.scoreHistory.rows : [];
  state.scoreHistory = { version: SCORE_VERSION, rows: [...rows, pillars(state).map(p => p.points)] };
}

export function nationalScore(state: GameState) {
  const current = pillars(state);
  const rows = state.scoreHistory?.version === SCORE_VERSION ? state.scoreHistory.rows : [];
  const recent = rows.slice(-10);
  const breakdown = current.map((p, index) => {
    const average = (samples: number[][]) => samples.length ? mean(samples.map(row => row[index])) : p.points;
    const last10 = average(recent);
    const campaign = average(rows);
    const weighted = 0.50 * p.points + 0.30 * last10 + 0.20 * campaign;
    return { ...p, last10, campaign, weighted };
  });
  const sum = (field: 'points' | 'last10' | 'campaign' | 'weighted') =>
    breakdown.reduce((total, p) => total + p[field], 0);
  const weighted = sum('weighted');
  return {
    version: SCORE_VERSION, breakdown, samples: rows.length, ending: sum('points'),
    last10: sum('last10'), campaign: sum('campaign'), weighted,
    finalScore: Math.min(100, Math.round(100 * weighted / EXCELLENCE_TARGET)),
  };
}

export function validScoreHistory(history: ScoreHistory, state: GameState): boolean {
  const limits = pillars(state);
  return (Number(history?.version) === 2 || history?.version === SCORE_VERSION) && Array.isArray(history.rows) &&
    history.rows.length < state.turnNumber && history.rows.every(row =>
      Array.isArray(row) && row.length === limits.length &&
      row.every((x, i) => Number.isFinite(x) && x >= 0 && x <= limits[i].maximum));
}
