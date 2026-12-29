import { TRADE_LEVERAGE_MIN, TRADE_CUSTOMS_MAX, partners, type TradeSettlement, taxDefaults, taxLabels, type Partner, type TaxPolicy } from '../../../engine/policy';
import type { GameState } from '../../../engine/types';
import { draftStore } from '../../../stores/draft-store';

export const materialNames: Record<string, string> = {
  timber: 'جذوع', ore: 'خام الحديد', cotton: 'قطن', limestone: 'حجر كلسي',
  chemicals: 'كيماويات', wheat: 'قمح', phosphate: 'فوسفات', chips: 'رقائق',
  oil: 'نفط خام', gas: 'غاز', wood: 'خشب', metal: 'معادن', furniture: 'أثاث',
  clothes: 'ملابس', cement: 'إسمنت', blocks: 'كتل بناء', medicine: 'أدوية',
  flour: 'طحين', bread: 'خبز', equipment: 'معدات', fertilizer: 'سماد',
  devices: 'أجهزة', cars: 'مركبات', freight: 'شحن', network: 'اتصالات',
  software: 'برمجيات', fuel: 'وقود', electricity: 'كهرباء',
};

export const taxKeys = Object.keys(taxLabels) as (keyof typeof taxLabels)[];
export function setTaxes(taxes: TaxPolicy) {
  const hasChanges = taxes.allowance !== taxDefaults.allowance || taxKeys.some(key => taxes[key] !== taxDefaults[key]);
  draftStore.setField('taxes', hasChanges ? taxes : undefined);
}

export function tradeAction(game: GameState, partner: Partner) {
  if (game.relations?.deals.some(deal => deal.partner === partner)) return { label: 'إنهاء الاتفاق', fee: 5e6, note: 'خسارة 25 نقطة ثقة' };
  return (game.relations?.trust[partner] ?? 55) < 40
    ? { label: 'ترميم الثقة', fee: 2e6, note: 'دون توقيع' }
    : { label: 'توقيع اتفاق', fee: 11e6, note: 'يشمل رسم الدور الأول' };
}

export function setTrade(partner?: Partner, terminate = false) {
  draftStore.setField('terminateDeal', terminate);
  draftStore.setField('partner', partner);
}

const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
export const number = (n: number) => numberFormat.format(n);
export function usd(amount: number) {
  const abs = Math.abs(amount);
  const magnitude = abs >= 1e9 ? 1e9 : abs >= 1e6 ? 1e6 : abs >= 1e3 ? 1e3 : 1;
  const unit = magnitude === 1e9 ? 'B' : magnitude === 1e6 ? 'M' : magnitude === 1e3 ? 'K' : '';
  return (amount < 0 ? '−' : '') + '$' + number(abs / magnitude) + unit;
}

export function tradeWarning(settlement?: TradeSettlement): string {
  if (!settlement?.suspended.length) return '';
  const reasons = settlement.reasons.map(reason => reason === 'leverage'
    ? `الاستقلال السيادي ${settlement.leverage} دون ${TRADE_LEVERAGE_MIN}`
    : `الجمارك ${settlement.customs}% فوق ${TRADE_CUSTOMS_MAX}%`);
  const names = settlement.suspended.map(id => partners[id]).join('، ');
  return `${reasons.join(' و')} عند التسوية. يُحجب عائد ${names} (${usd(settlement.withheldUSD)}) وتنخفض الثقة 8 نقاط لكل شريك.`;
}
