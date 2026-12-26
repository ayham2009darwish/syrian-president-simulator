import { mean, nationalIndicators } from './national-score';
import { PRNG } from './prng';
import type { GameState } from './types';

export const SCENARIO_COUNT = 100;
export const YEARS = 80;
const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const rate = (x: number) => clamp(x, 0, 100);

/** Small serializable transfer object. No event predicates or save metadata. */
export function projectionInput(state: GameState) {
  const { macro: m } = state;
  const e = nationalIndicators(state);
  const provinces = Object.values(state.governorates);
  const capitalUSD = provinces.reduce((sum, p) =>
    sum + Math.max(0, p.totalCapitalUSD + (p.newCapitalUSD ?? 0) - p.unrepairedDamageUSD), 0);
  const power = clamp(m.dailyPowerHours / 24);
  const regions = provinces.map(p => ({
    name: p.nameAr,
    service: rate(60 * p.reconstructionScore + 40 * clamp(1 - p.dailyBlackoutHours / 24)),
    project: p.strategicProject.isExecuted,
    mines: clamp(p.mineSaturationPct / 100),
  }));
  return {
    seed: state.seed,
    autonomy: clamp(m.sovereignLeverage / 100),
    health: clamp(e.healthPct / 100),
    employment: clamp(e.employmentPct / 100),
    power, regions,
    initial: {
      year: state.calendarYear - 1,
      gdpUSD: Math.max(1, e.realGDPUSD),
      population: Math.max(1, provinces.reduce((sum, p) => sum + p.population, 0)),
      industryUSD: Math.max(0, e.industryUSD),
      capitalUSD,
      debtUSD: Math.max(0, m.sovereignDebtUSD + m.iranOilDebtUSD + Math.max(0, -m.treasurySYP) / Math.max(1, m.parallelRateSYP)),
      education: rate(e.educationPct),
      institutions: rate((m.civicTrust + 100 - m.systemicCorruption + 100 - m.nationalRRI) / 3),
      infrastructure: rate(50 * power + 0.5 * mean(regions.map(r => r.service))),
      environment: rate(e.environmentPct),
      climateExposure: rate(15 + 0.35 * (100 - e.environmentPct)),
      urbanPct: 60,
      netMigration: 0,
      technology: rate(0.55 * e.educationPct + 0.45 * (m.productiveCapacityPct ?? 20)),
      living: rate(100 - e.povertyPct),
    },
  };
}

export type ProjectionInput = ReturnType<typeof projectionInput>;
type Annual = ProjectionInput['initial'];

function classify(end: Annual) {
  if (end.institutions < 35 || end.debtUSD > end.gdpUSD) return 'تعثر مؤسسي ومالي';
  if (end.environment < 40 || end.infrastructure < 40) return 'خدمات تحت ضغط المناخ';
  if (end.living > 70 && end.industryUSD > end.gdpUSD * 0.275 && end.gdpUSD / end.population > 5000) return 'ازدهار صناعي واسع الأثر';
  if (end.living > 55 && end.gdpUSD / end.population > 1500) return 'تحسّن تدريجي في المعيشة';
  return 'نمو محدود وفرص عمل قليلة';
}

/** Stock values use constant game dollars. Indices are 0..100. Structural
 * assumptions persist within a path, annual shocks are drawn separately. */
export function simulateFuture(input: ProjectionInput, index: number) {
  const seed = (input.seed + Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  const rng = new PRNG(seed);
  const climate = 0.25 + rng.next() * 0.65;
  const trade = rng.next() - 0.5;
  const reforms = rng.next() - 0.5;
  const regions = input.regions.map(r => ({ ...r }));
  const years = [input.initial];
  for (let t = 1; t <= YEARS; t++) {
    const a = years[t - 1];
    const capacity = a.institutions / 100;
    const schools = a.education / 100;
    const technologyLevel = a.technology / 100;
    const burden = clamp(a.debtUSD / a.gdpUSD, 0, 2);
    const climateExposure = rate(a.climateExposure + climate - 0.26 * technologyLevel);
    const drought = rng.chance(climateExposure / 300) ? 1 : 0;
    const disruption = rng.chance(0.02 + 0.09 * (1 - capacity)) ? 1 : 0;

    // Interest accrual less payments from the budget. New borrowing covers shocks.
    const service = Math.min(a.debtUSD * 1.035, a.gdpUSD * (0.008 + 0.04 * capacity));
    const debtUSD = Math.max(0, a.debtUSD * 1.035 - service +
      a.gdpUSD * (0.018 * drought + 0.035 * disruption));
    const saving = clamp(0.11 + 0.13 * capacity + 0.045 * input.autonomy +
      0.06 * trade - 0.04 * burden - service / a.gdpUSD, 0.025, 0.32);
    const capitalUSD = a.capitalUSD * (0.972 - 0.008 * drought - 0.016 * disruption) + saving * a.gdpUSD;
    const maintenance = saving * (0.5 + capacity);
    for (const r of regions) {
      const repairs = maintenance * (1.1 + Number(r.project) * 0.4 - r.mines * 0.5);
      r.service = rate(r.service * 0.988 + repairs * (110 - r.service) * 0.15 -
        drought * (0.3 + r.mines) - disruption * rng.next() * 2);
    }
    const infrastructure = rate(a.infrastructure * 0.97 + maintenance * 6 +
      0.012 * mean(regions.map(r => r.service)) - drought * 0.7 - disruption * 1.2);
    const environment = rate(a.environment + 0.85 * technologyLevel + 0.4 * capacity -
      1.2 * a.industryUSD / a.gdpUSD - climateExposure / 100 - drought * 1.5);
    const institutions = rate(a.institutions + 0.02 * (a.living - a.institutions) +
      0.4 * input.autonomy + 1.15 * reforms - disruption * 3 - 0.45 * burden);
    const education = rate(a.education + 0.025 * (100 - a.education) * capacity +
      0.2 * input.health - disruption * 1.6 - 0.25 * burden);
    const technology = rate(a.technology + (100 - a.technology) * schools * 0.021 +
      0.25 * trade - disruption);
    const urbanPct = clamp(a.urbanPct + 0.014 * (90 - a.urbanPct) + 0.25 * drought, 0, 95);
    const netMigration = Math.round(a.population * clamp(
      (a.living - 55) * 0.00015 + 0.004 * trade - 0.002 * drought - 0.009 * disruption, -0.02, 0.01));
    const naturalGrowth = 0.019 + 0.004 * input.health - 0.014 * schools - 0.00011 * urbanPct;
    const population = Math.max(1, Math.round(a.population * (1 + naturalGrowth)) + netMigration);

    const growth = clamp(0.003 + 0.3 * (capitalUSD / Math.max(1, a.capitalUSD) - 1) +
      0.4 * (population / a.population - 1) + technology * 0.00016 + infrastructure * 0.00012 +
      trade * 0.022 - 0.03 * disruption - 0.017 * drought - 0.009 * burden +
      (rng.next() - 0.5) * 0.025, -0.08, 0.08);
    const gdpUSD = a.gdpUSD * (1 + growth);
    const targetShare = clamp(0.055 + 0.09 * input.power + technology * 0.001 +
      infrastructure * 0.0007 + trade * 0.1, 0.03, 0.4);
    const industryUSD = gdpUSD * (0.95 * a.industryUSD / a.gdpUSD + 0.05 * targetShare);
    const income = clamp(gdpUSD / population / 3000);
    const living = rate(a.living * 0.92 + 0.08 * (30 * income + 15 * input.employment +
      infrastructure * 0.2 + institutions * 0.15 + environment * 0.1 + education * 0.1) - disruption);
    years.push({ year: a.year + 1, gdpUSD, population, industryUSD, capitalUSD, debtUSD, education,
      institutions, infrastructure, environment, climateExposure, urbanPct, netMigration, technology, living });
  }
  const end = years[YEARS];
  return { seed, years, regions, outcome: classify(end), end };
}

type Path = ReturnType<typeof simulateFuture>;

/** Retain coherent example paths around the 10th, 50th and 90th percentiles
 * of final income per resident. Frequencies use all simulated futures. */
function summarize(paths: Path[]) {
  const counts = new Map<string, number>();
  for (const path of paths) counts.set(path.outcome, (counts.get(path.outcome) ?? 0) + 1);
  const ranking = Array.from(counts, ([outcome, count]) => ({ outcome, count }))
    .sort((a, b) => b.count - a.count);
  paths.sort((a, b) => a.end.gdpUSD / a.end.population - b.end.gdpUSD / b.end.population);
  return { ranking, examples: [0.1, 0.5, 0.9].map(p => paths[Math.ceil(paths.length * p) - 1]) };
}

export function projectFutures(input: ProjectionInput) {
  return summarize(Array.from({ length: SCENARIO_COUNT }, (_, i) => simulateFuture(input, i)));
}

export type Projection = ReturnType<typeof projectFutures>;

/** Limited batches keep navigation responsive on WebViews without workers. */
export function projectInBatches(input: ProjectionInput, publish: (result: Projection) => void) {
  const paths: Path[] = [];
  function batch() {
    for (let i = 0; i < 4 && paths.length < SCENARIO_COUNT; i++) {
      paths.push(simulateFuture(input, paths.length));
    }
    if (paths.length === SCENARIO_COUNT) publish(summarize(paths));
    else timer = setTimeout(batch, 0);
  }
  let timer = setTimeout(batch, 0);
  return () => clearTimeout(timer);
}
