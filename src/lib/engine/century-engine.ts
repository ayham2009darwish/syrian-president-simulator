import { hasSouthernReconciliation } from './southern-accord';
import type { GameState, CenturyEnding } from './types';
import { mean, nationalIndicators, nationalScore } from './national-score';

type Requirement = '≥' | '<' | '≤';

function goal(label: string, value: number, rule: Requirement, target: number, unit: string, scale = 1) {
  // Compare engine units first. In particular 0.6493 must not round up to 65%.
  const met = rule === '≥' ? value >= target : rule === '<' ? value < target : value <= target;
  return { label, value, rule, target, unit, scale, met, gap: met ? 0 : Math.abs(target - value) };
}

/** The live report and the handover share the exact same requirements. */
export function phoenixCriteria(state: GameState) {
  const { macro } = state;
  const { finalScore, version: scoreVersion } = nationalScore(state);
  const avgReconstruction = mean(Object.values(state.governorates).map(g => g.reconstructionScore));
  const goals = [
    goal('التقييم الوطني', finalScore, '≥', 80, 'نقطة'),
    goal('الفساد', macro.systemicCorruption, '<', 40, 'نقطة'),
    goal('متوسط تعافي المحافظات', avgReconstruction, '≥', 0.65, '٪', 100),
    goal('الرافعة السيادية', macro.sovereignLeverage, '≥', 50, 'نقطة'),
    goal('الدين السيادي', macro.sovereignDebtUSD, '≤', 10_000_000_000, 'دولار'),
    goal('إجمالي الدين من الناتج', nationalIndicators(state).debtRatioPct, '≤', 100, '٪'),
    goal('التغذية الكهربائية اليومية', macro.dailyPowerHours, '≥', 12, 'ساعة'),
  ];
  return { goals, met: goals.every(g => g.met), finalScore, scoreVersion, avgReconstruction };
}

/**
 * Preserve the campaign achievement IDs at handover. The subsequent 80 years
 * are simulated independently by the projection worker.
 * Runs upon successful survival of all 40 turns.
 */
export function projectCenturyOutcome(state: GameState): CenturyEnding {
  const { macro, governorates } = state;
  const { met, avgReconstruction, finalScore, scoreVersion } = phoenixCriteria(state);

  const suwayda = governorates['as_suwayda'];
  const hasHistoricAccord = hasSouthernReconciliation(state);
  const hasHighSecession = (suwayda?.suwaydaSecessionProb ?? 0) >= 60;

  // Determine National Generational Ending
  let id = 'hollowed_republic';
  let titleAr = 'الجمهورية المفرغة من كفاءاتها';
  let subtitleAr = 'دولة الحد الأدنى والعيش على تحويلات المغتربين';
  let reportAr = 'انتهى العهد دون انهيار، لكن التحدي أمام الحكومة التالية هو توسيع فرص العمل والإنتاج المحلي.';

  if (met) {
    id = 'sovereign_phoenix';
    titleAr = 'العنقاء السيادية: النهضة السورية الكبرى';
    subtitleAr = 'استعادة الإنتاج الصناعي، السيادة النقدية، وبناء دولة المؤسسات';
    reportAr = 'بلغ التقييم الوطني ٨٠ نقطة على الأقل، مع تعافي المحافظات وانحسار الفساد وتوافر الكهرباء نصف اليوم على الأقل. تمنح هذه الظروف الجيل التالي قاعدة للاستثمار.';
  } else if (macro.sovereignDebtUSD > 12_000_000_000 || macro.sovereignLeverage < 35) {
    id = 'mortgaged_enclave';
    titleAr = 'الإمارة المرهونة للشركات الأجنبية';
    subtitleAr = 'اقتصاد امتيازات محتكر وعجز سيادي طويل الأمد';
    reportAr = 'انتهى العهد بدين سيادي يتجاوز ١٢ مليار دولار أو برافعة سيادية دون ٣٥٪. تضيق بذلك مساحة تمويل المشاريع المقبلة.';
  } else if (macro.dailyPowerHours < 8 || avgReconstruction < 0.55) {
    id = 'ecological_dust_bowl';
    titleAr = 'صحراء العطش والتصحر المناخي';
    subtitleAr = 'جفاف أحواض الأنهار ونزوح الريف نحو أطراف المدن';
    reportAr = 'بقيت التغذية دون ثماني ساعات يومياً أو بقي تعافي المحافظات دون ٥٥٪. يرفع ذلك مخاطر تعطل الري والمرافق مع موجات الجفاف.';
  } else if (macro.nationalRRI > 65 || macro.systemicCorruption > 70) {
    id = 'garrison_bastion';
    titleAr = 'حصن الحامية العسكرية الدائمة';
    subtitleAr = 'أولوية الأمن العسكري واستنزاف الموارد في الترسانة';
    reportAr = 'أنهى البلد العهد بمخاطر اضطراب تتجاوز ٦٥٪ أو بفساد يفوق ٧٠٪. وقد يعطّل ذلك الاستثمار وصيانة المرافق.';
  }

  // Determine Southern Frontier Trajectory
  let southernTitleAr = 'الجبهة العازلة والنزاع المجمد';
  let southernReportAr =
    'استقرت الحدود الجنوبية على نمط "الهدنة المسلحة الباردة" مع استمرار الاستنزاف الدفاعي لحرس الحدود، وبقاء التنسيق الأمني في حدوده الدنيا دون انفجار شامل.';

  if (hasHistoricAccord) {
    southernTitleAr = 'الجنوب المتصالح والمستقر (وفاق السهل والجبل)';
    southernReportAr =
      'استمرّ اندماج السويداء بمعدّل لا يقل عن ٨٠٪ مع بقاء احتمال الانفصال دون ٦٠٪ في آخر دورين. عزّز استقرار الجنوب فرص التعاون بين السهل والجبل.';
  } else if (hasHighSecession) {
    southernTitleAr = 'مستنقع الكانتونات وشبكات التهريب';
    southernReportAr =
      'تكرس انفصال جبل العرب عن العاصمة وتحول ريف درعا والحدود إلى معاقل لشبكات التهريب العابرة، مع غياب شبه كامل لسيادة القانون والخدمات العامة المركزية.';
  }

  return {
    id,
    titleAr,
    subtitleAr,
    reportAr,
    southernTitleAr,
    southernReportAr,
    finalScore,
    scoreVersion,
  };
}
