import type { EventGovernorateDelta } from '../../engine/types';

type LocalMetric = Exclude<keyof EventGovernorateDelta, 'governorateId' | 'governorateNameAr' | 'customSummaryAr'>;

const labels: Record<LocalMetric, string> = {
  prri: 'احتقان محلي',
  blackoutHoursDelta: 'ساعات التقنين',
  sectarianAnxiety: 'القلق الطائفي',
  securityEfficacy: 'فاعلية الأمن',
  activeHospitalsPct: 'المشافي العاملة',
  reconstructionPercentagePoints: 'نقاط الإعمار',
  suwaydaIntegrationIndex: 'اندماج السويداء',
  suwaydaSecessionProb: 'احتمال الانفصال',
  tribalRageIndex: 'الغضب العشائري',
  golanTensionIndex: 'توتر الجولان',
  daraaDefianceIndex: 'عصيان درعا',
  nassibRevenueCapturePct: 'تحصيل إيرادات نصيب',
  skilledLaborCount: 'العمال المهرة',
};

/** Keep authored prose separate from the complete signed changes. */
export function localEffects(delta: EventGovernorateDelta): string {
  return (Object.keys(labels) as LocalMetric[]).flatMap((key) => {
    const value = delta[key];
    return value == null ? [] : [`${labels[key]} ${value > 0 ? '+' : ''}${value}`];
  }).join(' · ');
}
