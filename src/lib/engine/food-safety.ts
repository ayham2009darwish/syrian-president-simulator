import { BASELINE_GOVERNORATES } from './constants';
import { PRNG } from './prng';
import type { GameState } from './types';

export const foodVenues = {
  factory: 'معمل أغذية', bakery: 'مخبز', restaurant: 'مطعم', warehouse: 'مستودع',
};
export type FoodVenue = keyof typeof foodVenues;
export const foodActions = {
  inspect: 'جولة رقابية', verify: 'إعادة فحص ونشر النتيجة', recall: 'سحب الدفعة المعنية',
};
export interface FoodInspection {
  province: string;
  venue: FoodVenue;
  action: keyof typeof foodActions;
}

// Prices are tuning assumptions for a provincial campaign in new SYP.
const costs = { inspect: 90_000_000, verify: 45_000_000, recall: 180_000_000 };
const venues = Object.keys(foodVenues) as FoodVenue[];
const areas = Object.keys(BASELINE_GOVERNORATES).sort();
type File = Pick<FoodInspection, 'province' | 'venue'>;

export function validFoodInspection(value: unknown): value is FoodInspection {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { province, venue, action } = value as FoodInspection;
  return typeof province === 'string' && Object.hasOwn(BASELINE_GOVERNORATES, province) &&
    typeof venue === 'string' && Object.hasOwn(foodVenues, venue) &&
    typeof action === 'string' && Object.hasOwn(foodActions, action);
}

// Each venue in each province has one case file per run. Its evidence is
// independent of draft order, reloads and the crisis draw's random stream.
function evidence(s: GameState, file: File) {
  const index = areas.indexOf(file.province) * venues.length + venues.indexOf(file.venue);
  const draw = new PRNG(s.seed + (index + 1) * 7919);
  const complaint = draw.chance(.36);
  const breach = draw.chance(complaint ? .67 : .24);
  const hazardousBatch = breach && draw.chance(.35);
  const appeal = breach && !hazardousBatch && draw.chance(.2);
  return { complaint, breach, hazardousBatch, appeal, overturned: appeal && draw.chance(.35) };
}

const key = (f: File) => 'inspection_' + f.province + '_' + f.venue;
export type FoodStatus = 'routine' | 'reported' | 'clean' | 'dismissed' |
  'pending' | 'recalled' | 'verified' | 'annulled';

export function foodFile(s: GameState, f: File) {
  const id = key(f);
  const inspected = s.flags[id];
  const recalled = s.flags[id + '_recall'];
  const verified = s.flags[id + '_verified'];
  const { complaint, breach, hazardousBatch, appeal, overturned } = evidence(s, f);
  const status: FoodStatus = !inspected ? complaint ? 'reported' : 'routine'
    : !breach ? complaint ? 'dismissed' : 'clean'
    : verified ? overturned ? 'annulled' : 'verified' : recalled ? 'recalled' : 'pending';
  // A major interruption to local services can put an unanswered report
  // into the draw. Confirmed breaches otherwise have a full turn to respond.
  const g = s.governorates[f.province];
  const needsRecall = status === 'pending' && hazardousBatch;
  const atRisk = !s.flags['event_resolved_event_food_' + f.venue] && (status === 'pending' && s.turnNumber > inspected + 1 ||
    status === 'reported' && s.turnNumber >= 8 && g.dailyBlackoutHours > 20 && g.prri > 60);
  return { province: f.province, venue: f.venue, status, inspected, recalled, verified, atRisk, needsRecall, appeal: !!inspected && appeal };
}

export function foodRegister(s: GameState) {
  return areas.flatMap(province => venues.map(venue => foodFile(s, { province, venue })));
}

export function quoteFoodInspection(s: GameState, order?: FoodInspection) {
  if (!validFoodInspection(order) || !s.governorates[order.province] || s.flags.inspectionTurn === s.turnNumber) return null;
  const file = foodFile(s, order);
  const { action, venue, province } = order;
  if (action === 'inspect' ? !!file.inspected :
      action === 'recall' ? !file.needsRecall :
      file.needsRecall ||
      file.status !== 'pending' && file.status !== 'recalled') return null;
  const title = [foodActions[action], foodVenues[venue], s.governorates[province].nameAr].join(' · ');
  return { title, costSYP: costs[action] };
}

/** The operating ledger owns all charges. Apply the result after closeEconomy
 * so prevention can affect health without changing hospital capacity. */
export function closeFoodInspection(s: GameState, order?: FoodInspection): void {
  if (!order || !quoteFoodInspection(s, order)) return;
  const { province, action } = order;
  s.flags.inspectionTurn = s.turnNumber;
  const id = key(order);
  if (action !== 'verify') {
    s.flags[id + (action === 'inspect' ? '' : '_recall')] = s.turnNumber;
    return;
  }
  s.flags[id + '_verified'] = s.turnNumber;
  // A successful appeal clears the record, with no reward for a mistaken citation.
  if (evidence(s, order).overturned) return;
  // A public report earns trust and political credit once per province,
  // never per citation. A correction still benefits local health thereafter.
  const credit = 'inspectionCredit_' + province;
  if (!s.flags[credit]) {
    s.flags[credit] = s.turnNumber;
    s.macro.civicTrust = Math.min(100, s.macro.civicTrust + 1);
    s.macro.politicalCapital = Math.min(200, s.macro.politicalCapital + 1);
    const observation = s.statistics?.at(-1);
    if (observation?.turn === s.turnNumber) observation.trust = s.macro.civicTrust;
  }
  const region = s.economy?.regions[province];
  if (region && s.economy) {
    const improvement = Math.min(2, 100 - region.health);
    region.health += improvement;
    const weight = s.governorates[province].population / Math.max(1, s.economy.population);
    s.economy.healthPct = Math.min(100, s.economy.healthPct + improvement * weight);
  }
}
