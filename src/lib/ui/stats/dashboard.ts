import { INITIAL_YEAR } from '../../engine/constants';
import type { Observation, Region } from '../../engine/economy';

export type Metric = Exclude<keyof Observation, 'turn' | 'notes'>;
type Descriptor = [label: string, unit: string];

export const national = {
  gdp: ['الناتج المحلي الحقيقي', 'دولار'],
  perCapita: ['نصيب الفرد من الناتج', 'دولار'],
  treasury: ['رصيد الخزينة', 'ل.س'],
  reserves: ['الاحتياطي الأجنبي', 'دولار'],
  fx: ['سعر الصرف الموازي', 'ل.س للدولار'],
  inflation: ['التضخم السنوي', '%'],
  debt: ['الدين العام مع السحب المكشوف', 'دولار'],
  taxes: ['إيرادات الضرائب', 'ل.س'],
  spending: ['الإنفاق العام', 'ل.س'],
  jobs: ['معدل التوظيف', '%'],
  poverty: ['معدل الفقر', '%'],
  trust: ['الثقة العامة', 'نقطة'],
  corruption: ['الفساد المؤسسي', 'نقطة'],
  power: ['التغذية الكهربائية', 'ساعة يومياً'],
  restoration: ['متوسط إعادة الإعمار', '%'],
  industry: ['الإنتاج الصناعي', 'دولار'],
  agriculture: ['الإنتاج الزراعي', 'دولار'],
  imports: ['الواردات', 'دولار'],
  exports: ['الصادرات', 'دولار'],
  people: ['عدد السكان', 'نسمة'],
  returns: ['عودة اللاجئين', 'عائد'],
} satisfies Record<Metric, Descriptor>;

export const provincial = {
  gdpUSD: ['الناتج المحلي الحقيقي', 'دولار'],
  employmentPct: ['التوظيف', '%'],
  industryUSD: ['الإنتاج الصناعي', 'دولار'],
  agricultureUSD: ['الإنتاج الزراعي', 'دولار'],
  budgetSYP: ['حصة الإنفاق التقديرية', 'ل.س'],
  poverty: ['الفقر', '%'],
  housing: ['المساكن', 'مسكن'],
  rentUSD: ['الإيجار', 'دولار'],
  education: ['التعليم', 'نقطة'],
  health: ['الصحة', 'نقطة'],
  water: ['المياه', 'نقطة'],
  roads: ['الطرق', 'نقطة'],
  environment: ['البيئة', 'نقطة'],
  satisfaction: ['الرضا العام', 'نقطة'],
  corruption: ['الفساد', 'نقطة'],
} satisfies Record<keyof Region, Descriptor>;

export const metrics = Object.keys(national) as Metric[];
export const regionMetrics = Object.keys(provincial) as (keyof Region)[];
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const short = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, notation: 'compact' });
const signed = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });

export function valueText(value: number, compact = false) {
  return Number.isFinite(value) ? (compact ? short : decimal).format(value) : '—';
}

export function changeText(value: number, base?: number) {
  // A falling deficit is an increase in the balance. A zero base has no growth rate.
  if (!base || !Number.isFinite(value) || !Number.isFinite(base)) return '—';
  return signed.format((value - base) * 100 / Math.abs(base)) + '%';
}

export function period(turn: number) {
  return (turn % 2 ? 'الحصاد ' : 'الشتاء ') + (INITIAL_YEAR + Math.floor((turn - 1) / 2));
}

export function yearAgo(rows: Observation[], turn: number) {
  return rows.find(row => row.turn === turn - 2);
}

export function plot(values: number[], width: number, height: number) {
  const high = Math.max(...values);
  const low = Math.min(...values);
  const padding = high === low ? Math.max(Math.abs(high) * .05, 1) : (high - low) * .1;
  const min = low - padding;
  const max = high + padding;
  const y = (v: number) => height * (max - v) / (max - min);
  const points = values.map((value, i) => ({
    x: values.length === 1 ? width / 2 : width * i / (values.length - 1),
    y: y(value),
  }));
  const ticks = Array.from({ length: 5 }, (_, i) => max - i * (max - min) / 4);
  // A narrow range may have identical compact tick labels. Keep finer precision then.
  const labels = ticks.map(v => valueText(v, true));
  if (new Set(labels).size < ticks.length) {
    const precise = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 8 });
    ticks.forEach((v, i) => { labels[i] = precise.format(v); });
  }
  return {
    points,
    line: points.map(p => p.x + ',' + p.y).join(' '),
    ticks: ticks.map((v, i) => ({ y: y(v), text: labels[i] })),
    zero: min < 0 && max > 0 ? y(0) : null,
  };
}

export function csv(rows: (string | number)[][]): string {
  // UTF-8 BOM for Arabic spreadsheet applications. Guard text cells from formulas.
  return '\uFEFF' + rows.map(row => row.map(cell => {
    if (typeof cell === 'number') return Number.isFinite(cell) ? String(cell) : '';
    const safe = /^\s*[=+@-]/.test(cell) ? "'" + cell : cell;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
}

export function historyCsv(rows: Observation[], notes: string[][]) {
  return csv([
    ['الدور', 'الموسم', ...metrics.map(k => national[k].join(' · ')), 'القرارات'],
    ...rows.map((row, i) => [row.turn, period(row.turn), ...metrics.map(k => row[k]), notes[i].join(' | ')]),
  ]);
}

export function download(name: string, text: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function regionalData(regions: Record<string, Region>, names: Record<string, { nameAr: string }>, key: keyof Region) {
  return Object.entries(regions)
    .map(([id, region]) => ({ id, name: names[id]?.nameAr ?? id, region }))
    .sort((a, b) => b.region[key] - a.region[key]);
}

export function regionalCsv(data: ReturnType<typeof regionalData>, turn: number, forecast: boolean) {
  return csv([
    ['الدور', 'الموسم', 'نوع القراءة', 'المحافظة', ...regionMetrics.map(k => provincial[k].join(' · '))],
    ...data.map(({ name, region }) => [
      turn, period(turn), forecast ? 'توقّعات المسوّدة' : 'حصيلة', name, ...regionMetrics.map(k => region[k])
    ]),
  ]);
}
