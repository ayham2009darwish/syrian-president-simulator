import { BASELINE_CIVIL_SERVICE_HEADCOUNT } from './constants';
import type { GameState, WorkforceStrategy } from './types';

// Scenario weights (not census estimates). No real post is eliminated by an audit.
const roles = [
  ['إدارة', 17], ['تعليم', 30], ['صحة', 18], ['هندسة', 7],
  ['مرافق', 10], ['بلديات', 8], ['جمارك', 4], ['عقود مؤقتة', 6],
] as const;
export const reforms = {
  MAINTAIN: 'تثبيت الملاك', PRUNE_CIVIL_SERVICE: 'تدقيق وشطب الوهمي',
  ABSORB_MILITIAS: 'استيعاب', RETIRE: 'تقاعد مبكر', RETRAIN: 'تدريب ورقمنة', RECRUIT: 'سد الشواغر',
} as const;
export type MinistryWorkforce = {
  role: string; actualEmployees: number; requiredEmployees: number;
  authorizedPositions: number; vacancyRate: number; productivity: number; averageSalary: number;
};
// A scenario pool, independent of the number already on payroll.
export const INTEGRATION_BATCH = 35_000;
export const INTEGRATION_POOL = 4 * INTEGRATION_BATCH;
export interface Workforce {
  integrationRemaining?: number; integratedThisTurn?: number;
  uncheckedDuplicates: number; auditBatch: number; removed: number;
  displaced: number; absorbed: number; retirees: number; productivity: number;
  capacity: number; programSYP: number; units: MinistryWorkforce[];
}
function initialStaffing(paid: number): Workforce {
  // A finite fictional audit pool. No duplicates are verified before the first audit.
  const pool = Math.floor(paid * 0.05);
  return { uncheckedDuplicates: pool, auditBatch: Math.ceil(pool / 10), removed: 0,
    displaced: 0, absorbed: 0, retirees: 0, productivity: 1, capacity: 1, programSYP: 0, units: [] };
}

export function staffingQuote(s: GameState, action: WorkforceStrategy | null, wage: number) {
  let paid = s.macro.civilServiceHeadcount ?? BASELINE_CIVIL_SERVICE_HEADCOUNT;
  const w = { ...(s.workforce ?? initialStaffing(paid)) };
  const real = Math.max(0, paid - w.uncheckedDuplicates);
  const target = Math.round(BASELINE_CIVIL_SERVICE_HEADCOUNT * 0.95);
  w.programSYP = 0;
  w.integrationRemaining ??= INTEGRATION_POOL;
  w.integratedThisTurn = 0;
  if (action === 'PRUNE_CIVIL_SERVICE') {
    const verified = Math.min(w.uncheckedDuplicates, w.auditBatch, paid);
    w.uncheckedDuplicates -= verified;
    w.removed += verified;
    paid -= verified;
    w.programSYP = verified * wage;
  } else if (action === 'ABSORB_MILITIAS') {
    w.integratedThisTurn = Math.min(w.integrationRemaining, INTEGRATION_BATCH);
    w.integrationRemaining -= w.integratedThisTurn;
    paid += w.integratedThisTurn;
  } else if (action === 'RETIRE') {
    const departures = Math.floor(real * 0.05);
    const retirees = Math.floor(departures * 0.6);
    w.retirees += retirees;
    w.displaced += departures - retirees;
    w.programSYP = departures * wage * 3;
    paid -= departures;
  } else if (action === 'RETRAIN') {
    const placements = Math.min(w.displaced, Math.round(real * 0.02));
    w.displaced -= placements;
    w.absorbed += placements;
    w.productivity = Math.min(1.2, w.productivity + 0.02);
    w.programSYP = (placements + Math.round(real * 0.02)) * wage * 2;
  } else if (action === 'RECRUIT') {
    const hires = Math.min(Math.max(0, target - real), 35_000);
    w.displaced = Math.max(0, w.displaced - hires);
    paid += hires;
  }
  let assigned = 0;
  w.units = roles.map(([role, weight], i) => {
    const staff = paid - w.uncheckedDuplicates;
    const actualEmployees = i === roles.length - 1 ? staff - assigned : Math.floor(staff * weight / 100);
    assigned += actualEmployees;
    const requiredEmployees = Math.round(target * weight / 100);
    return { role, actualEmployees, requiredEmployees, authorizedPositions: Math.max(actualEmployees, requiredEmployees),
      vacancyRate: Math.max(0, 1 - actualEmployees / requiredEmployees), productivity: w.productivity, averageSalary: wage };
  });
  w.capacity = Math.min(1, (paid - w.uncheckedDuplicates) * w.productivity / target);
  return { paid, workforce: w };
}
