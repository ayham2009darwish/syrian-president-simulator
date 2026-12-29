import type { GameState, TurnDirectives } from './types';
import { difficultyRules } from './difficulty';
import { canAffordDirectiveCost } from './currency';
import { commissionCapital } from './provincial-capital';
import { PRNG } from './prng';

export const builders = {
  local: { name: 'مقاول محلّي', price: 1, duration: 0, quality: .88, currency: .35 },
  public: { name: 'شركة عامة', price: .88, duration: 1, quality: .8, currency: .25 },
  foreign: { name: 'مقاول دولي', price: 1.3, duration: -1, quality: .97, currency: .9 },
  joint: { name: 'مشروع مشترك', price: 1.1, duration: 0, quality: .95, currency: .6 },
  concession: { name: 'شراكة مع القطاع الخاص', price: .72, duration: 1, quality: .93, currency: .6 },
};
type Recipe = { name: string; costM: number; turns: number; needs: string[]; output?: string; jobs: number };
function recipe(name: string, costM: number, turns: number, jobs: number, output?: string, ...needs: string[]): Recipe {
  return { name, costM, turns, jobs, output, needs };
}
export const sectors = {
  wood: recipe('منشرة خشب', 12, 2, 650, 'wood', 'timber'),
  steel: recipe('صهر وتشكيل الفولاذ', 56, 4, 2600, 'metal', 'ore'),
  furniture: recipe('مصنع أثاث', 14, 2, 1200, 'furniture', 'wood', 'metal'),
  textile: recipe('غزل ونسيج', 20, 2, 2400, 'clothes', 'cotton'),
  cement: recipe('معمل إسمنت', 50, 3, 2100, 'cement', 'limestone'),
  materials: recipe('مواد بناء', 18, 2, 950, 'blocks', 'cement'),
  pharma: recipe('صناعة دوائية', 32, 3, 1700, 'medicine', 'chemicals'),
  mill: recipe('مطاحن', 12, 2, 750, 'flour', 'wheat'),
  bakery: recipe('مخابز آلية', 8, 2, 500, 'bread', 'flour'),
  machinery: recipe('آلات زراعية', 27, 3, 1100, 'equipment', 'metal'),
  fertilizer: recipe('سماد فوسفاتي', 31, 3, 1900, 'fertilizer', 'phosphate'),
  electronics: recipe('إلكترونيات', 22, 3, 1400, 'devices', 'chips'),
  auto: recipe('تجميع مركبات', 49, 4, 2400, 'cars', 'metal', 'devices'),
  logistics: recipe('مركز لوجستي', 24, 2, 1300, 'freight', 'fuel'),
  telecom: recipe('شبكة اتصالات', 28, 3, 850, 'network', 'devices'),
  software: recipe('مركز برمجيات', 10, 2, 700, 'software', 'network'),
  refinery: recipe('مصفاة نفط', 75, 4, 2600, 'fuel', 'oil'),
  power: recipe('محطة غازية', 65, 4, 1200, 'electricity', 'gas'),
  homes: recipe('حي سكني', 25, 3, 380),
  park: recipe('مدينة صناعية', 70, 5, 1700),
  hospital: recipe('مستشفى', 30, 3, 820),
  university: recipe('جامعة تقانية', 32, 4, 1100),
  roads: recipe('طريق إقليمي', 23, 3, 430),
  bridge: recipe('جسر', 16, 2, 240),
  rail: recipe('خط سكك حديدية', 80, 5, 1500),
  airport: recipe('تأهيل مطار', 65, 4, 1200),
  port: recipe('محطة شحن', 50, 4, 930),
  water: recipe('محطة مياه', 22, 3, 320),
  irrigation: recipe('ريّ زراعي', 15, 2, 360),
  waste: recipe('معالجة النفايات', 18, 2, 510),
};
export type Sector = keyof typeof sectors;
export type Contract = { province: string; sector: Sector; builder: keyof typeof builders };
export interface Asset extends Contract {
  id: string; start: number; duration: number; progress: number; delays: number;
  priceUSD: number; condition: number; output: number; employed: number; profitUSD: number;
  idleTurns?: number;
}
export interface Industry {
  assets: Asset[]; inventory: Record<string, number>; importedUSD: number; upkeepUSD: number;
  soldUSD: number; outputUSD: number; jobs: number; constructionIndex: number;
  breadConsumed?: number;
}

export function industryState(): Industry {
  return { assets: [], inventory: {}, importedUSD: 0, upkeepUSD: 0, soldUSD: 0,
    outputUSD: 0, jobs: 0, constructionIndex: 1 };
}

export function quoteContract(state: GameState, order?: Contract) {
  if (!order || !Object.hasOwn(sectors, order.sector) || !Object.hasOwn(builders, order.builder)
    || !Object.hasOwn(state.governorates, order.province)) return null;
  if (state.industry?.assets.some(a => a.start === state.turnNumber && a.id !== 'muslimiyah')) return null;
  const type = sectors[order.sector];
  const builder = builders[order.builder];
  const support = order.sector === 'homes' && (state.flags.cementSupportUntil ?? 0) >= state.turnNumber;
  const index = 1 - Math.min(.18, (state.industry?.inventory.cement ?? 0) * .003);
  const value = Math.round(type.costM * 1e6 * builder.price * (index - (support ? .08 : 0)));
  const costUSD = Math.round(value * builder.currency);
  const costSYP = Math.round((value - costUSD) * state.macro.parallelRateSYP);
  return { costUSD, costSYP, value, support, duration: Math.max(2, type.turns + builder.duration) };
}

function asset(order: Contract, turn: number, duration: number, priceUSD: number): Asset {
  return { ...order, id: [turn, order.province, order.sector, order.builder].join('-'),
    start: turn, duration, progress: 0, delays: 0, priceUSD, condition: 1, output: 0, employed: 0, profitUSD: 0 };
}

/** The event resolver has already paid the quoted price. Never charge the investment twice. */
export function settleCementChoice(state: GameState, choice: string) {
  if (!choice.includes('cement')) return;
  const industry = state.industry ??= industryState();
  if (choice === 'opt_rehab_state_cement_factory' && !industry.assets.some(a => a.id === 'muslimiyah')) {
    industry.assets.push({ ...asset({ province: 'aleppo', sector: 'cement', builder: 'public' }, state.turnNumber, 3, 50e6), id: 'muslimiyah' });
  } else if (choice === 'opt_cement_raid_confiscate' || choice === 'opt_cement_zero_duty_import') {
    industry.inventory.cement = (industry.inventory.cement ?? 0) + (choice === 'opt_cement_raid_confiscate' ? 45 : 85);
  } else if (choice === 'opt_cement_price_support') state.flags.cementSupportUntil = state.turnNumber + 1;
}

// A batch is an abstract sector-specific material unit. Inputs are consumed once
// in commissioning order. Outputs only enter inventories after this pass.
const domestic: Record<string, number> = { timber: 6, ore: 8, cotton: 12, limestone: 12,
  chemicals: 5, wheat: 12, phosphate: 12, chips: 3, oil: 8, gas: 8 };
const rawPrice = 80_000;
const clamp = (x: number) => Math.min(1, Math.max(0, x));

export function develop(state: GameState, d: TurnDirectives) {
  const industry = state.industry ??= industryState();
  const stock = industry.inventory;
  const order = d.construction;
  const quote = quoteContract(state, order);
  const accepted = quote && order && canAffordDirectiveCost(state.macro.reservesUSD,
    state.macro.treasurySYP, quote.costUSD, quote.costSYP, state.macro.parallelRateSYP);
  if (accepted) {
    industry.assets.push(asset(order, state.turnNumber, quote.duration, quote.value));
    if (quote.support) delete state.flags.cementSupportUntil;
  }
  if ((state.flags.cementSupportUntil ?? 0) < state.turnNumber) delete state.flags.cementSupportUntil;
  industry.importedUSD = industry.upkeepUSD = industry.outputUSD = industry.soldUSD = industry.jobs = 0;
  if (!industry.assets.length && !stock.cement) return { costUSD: 0, costSYP: 0 };
  for (const [material, supply] of Object.entries(domestic)) {
    stock[material] = Math.min(36, (stock[material] ?? 0) + supply);
  }
  const made: Record<string, number> = {};
  const maintenance = d.maintainAssets !== false;
  const workforce = state.workforce?.capacity ?? 1;
  let importBudget = d.importMaterials === false ? 0 : Math.max(0, Math.min(8e6, Math.floor(state.macro.reservesUSD * .02)));
  const labour = Object.fromEntries(Object.values(state.governorates).map(g => [g.id,
    Math.round(Math.min(g.population * .3, (g.skilledLaborCount + g.population * .015) * workforce))]));
  for (const a of industry.assets) {
    const gov = state.governorates[a.province];
    const type = sectors[a.sector];
    const builder = builders[a.builder];
    const rng = new PRNG(state.seed + state.turnNumber * 137 + a.start * 19 + a.priceUSD);
    if (a.progress < a.duration) {
      const cement = Math.min(4, stock.cement ?? 0);
      stock.cement = (stock.cement ?? 0) - cement;
      const risk = (1 - builder.quality) * .5 + state.macro.systemicCorruption / 550 +
        (1 - workforce) * .3 + difficultyRules[state.difficulty ?? 'normal'].delay - cement * .02;
      if (a.delays < 3 && rng.chance(clamp(risk))) { a.delays++; continue; }
      a.progress++;
      if (a.progress === a.duration) {
        commissionCapital(gov, a.priceUSD * builder.quality);
        gov.reconstructionScore = Math.min(1, gov.reconstructionScore + type.costM / 2000);
        if (a.sector === 'hospital') gov.activeHospitalsPct = Math.min(100, gov.activeHospitalsPct + 12);
        if (a.sector === 'university') gov.skilledLaborCount += 1500;
      }
      continue;
    }
    const upkeep = maintenance ? Math.round(a.priceUSD * .0075) : 0;
    industry.upkeepUSD += upkeep;
    a.condition = clamp(a.condition + (maintenance ? .025 : -.055));
    const needed = type.needs;
    const power = a.sector === 'power' ? 1 : (24 - gov.dailyBlackoutHours) / 24;
    const availableWorkers = Math.min(type.jobs, labour[gov.id]);
    const local = state.economy?.regions[gov.id];
    const access = Math.min(1, .7 + (local?.roads ?? 45) / 200 + (stock.freight ?? 0) / 300);
    const finance = d.credit === 'industry' ? 1 : d.credit === 'cautious' ? .75 : .92;
    const demand = Math.min(1, .65 + (state.economy?.confidence ?? 50) / 140 + (state.relations?.deals.length ?? 0) * .03);
    const productivity = 1 + Math.min(.15, ((stock.equipment ?? 0) + (stock.software ?? 0)) / 500);
    const capacity = Math.floor(12 * productivity * Math.min(access, finance, demand, power, availableWorkers / type.jobs, a.condition,
      (gov.tier === 'REVOLT' ? .25 : gov.tier === 'RIOT' ? .65 : 1)) * builder.quality);
    for (const input of needed) {
      const purchase = Math.min(Math.floor(importBudget / rawPrice), Math.max(0, capacity - (stock[input] ?? 0)));
      stock[input] = (stock[input] ?? 0) + purchase;
      importBudget -= purchase * rawPrice;
      industry.importedUSD += purchase * rawPrice;
    }
    a.output = Math.min(capacity, ...needed.map(input => stock[input] ?? 0));
    for (const input of needed) stock[input] -= a.output;
    if (type.output) made[type.output] = (made[type.output] ?? 0) + a.output;
    // Keep a skeleton crew for one idle season. Retention falls away
    // over the next two seasons. Restored production can hire again.
    a.idleTurns = a.output > 0 ? 0 : Math.min(3, (a.idleTurns ?? 0) + 1);
    const retained = a.idleTurns < 2 ? .4 : a.idleTurns === 2 ? .2 : 0;
    a.employed = Math.round(availableWorkers * clamp(retained + a.output / 20));
    labour[gov.id] -= a.employed;
    industry.jobs += a.employed;
    const productionUSD = type.output ? a.output * 350_000 : 0;
    industry.outputUSD += productionUSD;
    const dividend = Math.round(productionUSD * (a.builder === 'concession' ? .04 : .12));
    a.profitUSD = dividend - upkeep;
    industry.soldUSD += dividend;
  }
  for (const [product, n] of Object.entries(made)) stock[product] = (stock[product] ?? 0) + n;
  // Existing projects include ordinary cement imports in their bid prices.
  industry.constructionIndex = 1 - Math.min(.18, (stock.cement ?? 0) * .003);
  return { costUSD: accepted ? quote.costUSD : 0, costSYP: accepted ? quote.costSYP : 0 };
}
