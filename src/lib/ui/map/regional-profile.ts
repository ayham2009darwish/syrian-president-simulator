import { contracts, sectors, type Sector } from '../../engine/development';
import { localIds } from '../../engine/local-orders';
import type { GameState, GovernorateNode, TurnDirectives } from '../../engine/types';
import { governoratePowerHours } from './map-modes';
import { layerLabel, regionalLayers } from './region-layers';

export const profilePages = {
  projects: 'المشاريع',
  services: 'الخدمات',
  economy: 'الاقتصاد',
  administration: 'الإدارة',
};

type MeasurePage = Exclude<keyof typeof profilePages, 'projects'>;
const layerGroups: Record<MeasurePage, string[]> = {
  services: ['recovery', 'health', 'education', 'water', 'roads', 'gas', 'pollution'],
  economy: ['gdp', 'industry', 'farm', 'jobs', 'poverty', 'homes'],
  administration: ['people', 'density', 'migration', 'satisfaction'],
};

export interface ProfileMeasure {
  label: string;
  value?: number;
  unit: string;
}

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export function formatMeasure({ value, unit }: ProfileMeasure): string {
  if (value == null || !Number.isFinite(value)) return '—';
  if (unit === 'ساعة' && Number.isInteger(value) && value >= 3 && value <= 10) unit = 'ساعات';
  const compact = unit === '%' || unit === '/100';
  return number.format(value) + (compact ? '' : ' ') + unit;
}

export function profileMeasures(game: GameState, g: GovernorateNode, page: MeasurePage): ProfileMeasure[] {
  const local = game.economy?.regions[g.id];
  const rows: ProfileMeasure[] = [];
  if (page === 'services') {
    rows.push({ label: 'الكهرباء اليومية الحالية', value: governoratePowerHours(g), unit: 'ساعة' });
    // Before the first settlement the map health layer is hospital availability alone.
    if (local) rows.push({ label: 'المشافي العاملة', value: g.activeHospitalsPct, unit: '%' });
  }
  for (const id of layerGroups[page]) {
    const layer = regionalLayers.find(item => item.id === id)!;
    rows.push({
      label: layerLabel(layer, game),
      value: layer.read(g, game),
      unit: layer.unit,
    });
  }
  if (page === 'economy') {
    rows.push(
      { label: 'الإيجار التقديري', value: local?.rentUSD, unit: 'دولار' },
      { label: 'العمالة الماهرة', value: g.skilledLaborCount, unit: 'شخص' },
    );
  }
  if (page === 'administration') {
    rows.push(
      { label: 'فاعلية الأمن', value: g.securityEfficacy, unit: '%' },
      { label: 'الفساد المؤسسي التقديري', value: local?.corruption, unit: '/100' },
      { label: 'حصة السكان التقديرية من الإنفاق التشغيلي', value: local && local.budgetSYP / 1e9, unit: 'مليار ل.س' },
    );
  }
  return rows;
}

// A read-only ranking of observed service gaps, never a new score or crisis.
// Skip unavailable indicators, and avoid inventing a problem for a healthy region.
export function localPriorities(game: GameState, g: GovernorateNode) {
  const local = game.economy?.regions[g.id];
  const hours = governoratePowerHours(g);
  const candidates: (ProfileMeasure & { gap: number; advice: string })[] = [
    { label: 'الكهرباء', value: hours, unit: 'ساعة', gap: (24 - hours) * 100 / 24,
      advice: 'راجع الشبكة المحلية وقدرة التوليد.' },
    { label: 'المشافي العاملة', value: g.activeHospitalsPct, unit: '%', gap: 100 - g.activeHospitalsPct,
      advice: 'راجع الحاجة إلى مستشفى جديد.' },
    { label: 'التلوث بالألغام', value: g.mineSaturationPct, unit: '%', gap: g.mineSaturationPct,
      advice: 'راجع أولوية الإزالة في المحافظة.' },
  ];
  if (local) {
    candidates.push(
      { label: 'المياه', value: local.water, unit: '%', gap: 100 - local.water,
        advice: 'قارن إنشاء محطة مياه بتأهيل الخدمات.' },
      { label: 'الربط الطرقي', value: local.roads, unit: '%', gap: 100 - local.roads,
        advice: 'قارن كلفة الطريق والجسر والسكك الحديدية.' },
      { label: 'التعليم', value: local.education, unit: '%', gap: 100 - local.education,
        advice: 'راجع كفاية الكوادر وإمكان إنشاء جامعة تقانية.' },
      { label: 'الضرر البيئي', value: 100 - local.environment, unit: '%', gap: 100 - local.environment,
        advice: 'راجع معالجة النفايات وأثر المنشآت الصناعية.' },
    );
  }
  return candidates.filter(item => item.gap > 25)
    .sort((a, b) => b.gap - a.gap).slice(0, 2);
}

export function localProjects(game: GameState, g: GovernorateNode, draft: TurnDirectives) {
  const strategic = g.strategicProject;
  const queued = contracts(draft).filter(order => order.province === g.id);
  const assets = game.industry?.assets.filter(asset => asset.province === g.id) ?? [];
  const available = (Object.keys(sectors) as Sector[]).filter(key => !queued.some(item => item.sector === key));
  return {
    strategicStatus: strategic.isExecuted ? 'منجز' : draft.provincialProjects.includes(strategic.id) ? 'في المسودة' : 'غير معتمد',
    queued, available,
    local: [
      ...(localIds(draft, 'power').includes(g.id) ? ['شبكة الكهرباء المحلية'] : []),
      ...(localIds(draft, 'demining').includes(g.id) ? ['أولوية إزالة الألغام'] : []),
    ],
    building: assets.filter(asset => asset.progress < asset.duration),
    completed: assets.filter(asset => asset.progress >= asset.duration),
  };
}
