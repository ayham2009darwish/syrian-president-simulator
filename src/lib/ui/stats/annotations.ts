import { getFacilityDef } from '../../engine/facilities';
import { ALL_EVENTS } from '../../engine/deck';
import { localIds } from '../../engine/local-orders';
import { contracts, sectors } from '../../engine/development';
import type { Observation } from '../../engine/economy';
import { allowances, creditNames, partners, taxLabels } from '../../engine/policy';
import type { TurnDirectives } from '../../engine/types';
import type { Campaign } from '../../stores/campaign';
import { shortDecreeTitle } from '../decrees/decree-meta';
import { valueText } from './dashboard';

const labels: Record<string, string> = {
  foodInspection: 'رقابة الأغذية', constructionActions: 'إدارة المشاريع', construction: 'البناء', partner: 'الاتفاقيات', wageBumpPercent: 'الأجور',
  moneyPrintingSYP: 'الإصدار النقدي', workforceStrategy: 'القوى العاملة',
  provincialProjects: 'مشاريع محلية', deminingPriorityId: 'إزالة الألغام',
  powerBoostGovId: 'تعزيز التغذية', credit: 'الائتمان', gridCapExUSD: 'الشبكة', taxes: 'الضرائب',
};

function directives(d: TurnDirectives, name: (id: string) => string, game: Campaign['game']) {
  const notes: string[] = [];
  notes.push('السويداء · ' + {
    HISTORIC_ACCORD: 'الاتفاق التاريخي', LOCAL_VOUCHERS: 'القسائم المحلية',
    UNCONDITIONAL_AID: 'مساعدات غير مشروطة', BLOCKADE: 'الحصار',
  }[d.southernPolicy]);
  notes.push('حدود الجولان · ' + {
    RESTRAINT: 'ضبط النفس', LOCAL_GENDARMERIE: 'الدرك المحلي',
    DEPLOY_ARMOR: 'نشر المدرعات', UN_LIAISON: 'التنسيق مع الأمم المتحدة',
  }[d.golanBorderStance]);
  if (d.dieselSmuggling) notes.push('تهريب المازوت · ' + {
    PERMISSIVE: 'تساهل', STANDARD: 'رقابة اعتيادية', CRACKDOWN: 'رقابة مشددة',
  }[d.dieselSmuggling]);
  notes.push(d.propertyRestitution === 'MONETIZE_AS_STATE_LAND' ? 'بيع الأراضي لحساب الدولة' : 'ردّ الملكيات للاجئين');
  if (d.officialRateAdjustment) notes.push('طلب تعديل السعر الرسمي · ' + d.officialRateAdjustment);
  for (const [id, decision] of Object.entries(d.oligarchDecisions)) {
    const asset = game.confiscatedAssets.find(a => a.id === id);
    notes.push((asset?.titleAr ?? 'أصل مصادر') + ' · ' + {
      SETTLEMENT_80_20: 'تسوية', NATIONALIZE_SOE: 'تأميم', FOREIGN_LIQUIDATION: 'تصفية خارجية',
    }[decision]);
  }
  for (const order of contracts(d)) notes.push(sectors[order.sector]?.name + ' · ' + name(order.province));
  if (d.foodInspection) notes.push('رقابة الأغذية · ' + name(d.foodInspection.province));
  if (d.constructionActions) notes.push('إدارة المشاريع · ' + Object.keys(d.constructionActions).length);
  if (d.partner) notes.push((d.terminateDeal ? 'إنهاء الاتفاق مع ' : 'التعاون مع ') + partners[d.partner]);
  if (d.credit) notes.push('ائتمان · ' + creditNames[d.credit]);
  if (d.wageBumpPercent) notes.push('زيادة الأجور ' + d.wageBumpPercent + '%');
  if (d.moneyPrintingSYP) notes.push('إصدار نقدي ' + valueText(d.moneyPrintingSYP, true) + ' ل.س');
  if (d.dollarAuctionUSD) notes.push('مزاد ' + valueText(d.dollarAuctionUSD, true) + ' دولار');
  for (const id of localIds(d, 'demining')) notes.push('إزالة الألغام · ' + name(id));
  for (const id of localIds(d, 'power')) notes.push('تعزيز التغذية · ' + name(id));
  for (const id of d.provincialProjects) {
    const project = Object.values(game.governorates).find(g => g.strategicProject.id === id);
    notes.push('مشروع · ' + (project?.strategicProject.titleAr ?? 'مشروع محلي'));
  }
  if (d.workforceStrategy && d.workforceStrategy !== 'MAINTAIN') notes.push({
    ABSORB_MILITIAS: 'دمج المقاتلين', PRUNE_CIVIL_SERVICE: 'تقليص الموظفين',
    RETIRE: 'تقاعد', RETRAIN: 'إعادة تأهيل', RECRUIT: 'توظيف',
  }[d.workforceStrategy]);
  const loanName = (id: string) => game.foreignLoans.find(loan => loan.id === id)?.titleAr ?? 'قرض خارجي';
  for (const id of d.signedLoanIds) notes.push('قرض جديد · ' + loanName(id));
  for (const id of d.signedFacilityIds) notes.push('تسهيلات · ' + (getFacilityDef(id)?.titleAr ?? 'تمويل'));
  for (const id of d.executedMortgageIds) notes.push('رهن · ' + (game.sovereignMortgages.find(m => m.id === id)?.assetNameAr ?? 'أصل'));
  if (d.extraDebtRepaymentUSD) notes.push('سداد مبكر ' + valueText(d.extraDebtRepaymentUSD, true) + ' دولار');
  if (d.corporateTaxRate !== 22) notes.push('ضريبة الشركات ' + d.corporateTaxRate + '%');
  if (d.telecomExciseRate !== 15) notes.push('رسم الاتصالات ' + d.telecomExciseRate + '%');
  if (d.taxes) {
    for (const key of Object.keys(taxLabels) as (keyof typeof taxLabels)[]) {
      if (d.taxes[key]) notes.push(taxLabels[key] + ' ' + d.taxes[key] + '%');
    }
    if (d.taxes.allowance !== 'none') notes.push('إعفاء · ' + allowances[d.taxes.allowance]);
  }
  if (d.foodSubsidyLevel === 'GENEROUS') notes.push('توسيع دعم الغذاء');
  if (d.foodSubsidyLevel === 'AUSTERE') notes.push('تقليص دعم الغذاء');
  if (d.antiSpeculationRaids) notes.push('حملة مكافحة المضاربة');
  if (d.wheatProcurement === 'PREMIUM_INCENTIVE') notes.push('سعر تشجيعي للقمح');
  if (d.wheatProcurement === 'SUBSIDIZED_LOW') notes.push('خفض سعر شراء القمح');
  if (d.remittanceCaptureSpread !== 10) notes.push('هامش الحوالات ' + d.remittanceCaptureSpread + '%');
  if (d.nassibTransitFeeUSD !== 450) notes.push('رسم معبر نصيب ' + d.nassibTransitFeeUSD + ' دولار');
  for (const id of d.terminatedLoanIds ?? []) notes.push('إنهاء · ' + loanName(id));
  if (d.expatriateBrainGainIncentive) notes.push('حوافز عودة الكفاءات');
  if (d.importMaterials === false) notes.push('تعليق استيراد المواد');
  if (d.maintainAssets === false) notes.push('تعليق صيانة المنشآت');
  for (const id of d.activePoliticalActions) notes.push(shortDecreeTitle(id, 'مرسوم'));
  if (d.populistGrant) notes.push('منحة نقدية');
  if (d.charityFundActive) notes.push('الصندوق الخيري');
  if (d.importSurge) notes.push('استيراد طارئ');
  notes.push('الشبكة · ' + valueText(d.gridCapExUSD, true) + ' دولار');
  return notes;
}

// The campaign stores submitted directives, including requests that may not clear.
// An event's immediate cash effects are observable between successive receipts.
export function annotations(row: Observation, campaign: Campaign): string[] {
  const notes: string[] = [];
  const name = (id: string) => campaign.game.governorates[id]?.nameAr ?? 'محافظة';
  let foundTurn = false;
  campaign.decisions.forEach(({ turn, action, treasurySYP, reservesUSD }, index) => {
    if (turn !== row.turn) return;
    if (action.kind === 'turn') {
      foundTurn = true;
      notes.push(...directives(action.directives, name, campaign.game));
      return;
    }
    const card = ALL_EVENTS.find(c => c.id === action.eventId);
    if (!card) return;
    const choice = action.kind === 'option'
      ? card.options.find(o => o.id === action.optionId)?.labelAr : 'لم تُحسم';
    const before = campaign.decisions[index - 1] ?? campaign.initial.macro;
    const amounts = [[treasurySYP - before.treasurySYP, 'ل.س'], [reservesUSD - before.reservesUSD, 'دولار']] as const;
    const deltas = amounts.filter(([v]) => v !== 0)
      .map(([v, unit]) => (v > 0 ? 'زيادة ' : 'نقص ') + valueText(Math.abs(v), true) + ' ' + unit);
    notes.push([card.titleAr, choice, ...deltas].filter(Boolean).join(' · '));
  });
  if (!foundTurn) notes.push(...row.notes.map(k => labels[k] ?? 'قرار آخر'));
  return notes;
}
