import { BATCH_VALUE_USD, INPUT_PRICE_USD, marketBatches, materialFlow, storageLoss, type MaterialLedger } from './materials';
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
  soldBatches?: number;
  operatingLimit?: 'electricity' | 'transport' | 'finance' | 'market' | 'staff' | 'condition' | 'unrest' | 'materials';
}
export interface Industry {
  assets: Asset[]; inventory: Record<string, number>; importedUSD: number; upkeepUSD: number;
  soldUSD: number; outputUSD: number; jobs: number; constructionIndex: number;
  breadConsumed?: number;
  flows?: MaterialLedger;
  salesUSD?: number;
  lastOperationsTurn?: number;
}

export function industryState(): Industry {
  return { assets: [], inventory: {}, importedUSD: 0, upkeepUSD: 0, soldUSD: 0,
    outputUSD: 0, jobs: 0, constructionIndex: 1 };
}

/** One bid per project and province in a turn. The contractor can be revised before signing. */
export function contractKey(order: Contract): string {
  return order.province + ':' + order.sector;
}

export function contracts(d: TurnDirectives): Contract[] {
  return d.construction ? [d.construction, ...(d.additionalContracts ?? [])] : [];
}

/** Keep the first order in the existing save field, including after a cancellation. */
export function withContracts(d: TurnDirectives, list: Contract[]): TurnDirectives {
  const [construction, ...rest] = list;
  return { ...d, construction, additionalContracts: rest.length ? rest : undefined };
}

export function upsertContract(d: TurnDirectives, order: Contract): TurnDirectives {
  const list = contracts(d);
  const index = list.findIndex(item => contractKey(item) === contractKey(order));
  if (index < 0) list.push(order);
  else list[index] = order;
  return withContracts(d, list);
}

function settledThisTurn(state: GameState) {
  // Event-funded restoration is separate from the player's construction budget.
  return state.industry?.lastOperationsTurn === state.turnNumber ||
    state.industry?.assets.some(a => a.start === state.turnNumber && a.id !== 'muslimiyah');
}

function priceContract(state: GameState, order: Contract, supportAvailable: boolean) {
  if (!order || !Object.hasOwn(sectors, order.sector) || !Object.hasOwn(builders, order.builder)
    || !Object.hasOwn(state.governorates, order.province)) return null;
  const type = sectors[order.sector];
  const builder = builders[order.builder];
  const support = supportAvailable && order.sector === 'homes' && (state.flags.cementSupportUntil ?? 0) >= state.turnNumber;
  const index = 1 - Math.min(.18, (state.industry?.inventory.cement ?? 0) * .003);
  const value = Math.round(type.costM * 1e6 * builder.price * (index - (support ? .08 : 0)));
  const costUSD = Math.round(value * builder.currency);
  const costSYP = Math.round((value - costUSD) * state.macro.parallelRateSYP);
  return { costUSD, costSYP, value, support, duration: Math.max(2, type.turns + builder.duration) };
}

export function quoteContract(state: GameState, order?: Contract) {
  return order && !settledThisTurn(state) ? priceContract(state, order, true) : null;
}

type Bid = NonNullable<ReturnType<typeof priceContract>> & { order: Contract };
type ContractQuote = { items: Bid[]; costUSD: number; costSYP: number };

/** A single opening price index, with the one-use subsidy assigned in queue order. */
export function quoteContracts(state: GameState, d: TurnDirectives): ContractQuote | null {
  if (!d.construction || settledThisTurn(state)) return null;
  const quote: ContractQuote = { items: [], costUSD: 0, costSYP: 0 };
  const seen = new Set<string>();
  let supportAvailable = true;
  for (const order of contracts(d)) {
    const bid = priceContract(state, order, supportAvailable);
    if (!bid || seen.has(contractKey(order))) return null;
    seen.add(contractKey(order));
    quote.items.push({ order, ...bid });
    quote.costUSD += bid.costUSD;
    quote.costSYP += bid.costSYP;
    if (bid.support) supportAvailable = false;
  }
  return quote;
}

export const constructionActionNames = {
  prioritize: 'تقديم في طابور التنفيذ', pause: 'توقيف لدور واحد',
  accelerate: 'تسريع بفرق إضافية', terminate: 'فسخ العقد',
};
export type ConstructionAction = keyof typeof constructionActionNames;
interface WorksItem {
  id: string; action: ConstructionAction; title: string; costUSD: number;
}

export function validConstructionActions(value: unknown): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([id, action]) =>
      /^[a-z0-9][a-z0-9_-]*$/.test(id) && typeof action === 'string' && Object.hasOwn(constructionActionNames, action));
}

export function withoutConstructionAction(d: TurnDirectives, id: string): TurnDirectives {
  const remaining = { ...d.constructionActions };
  delete remaining[id];
  return { ...d, constructionActions: Object.keys(remaining).length ? remaining : undefined };
}

// Fictional terms. The bid has already been paid. External crews cost 8%
// of its value, while cancellation compensation applies to unfinished work only.
export function worksCost(a: Asset, action: ConstructionAction) {
  if (action === 'accelerate') return Math.round(a.priceUSD * .08);
  if (action === 'terminate') return Math.round(a.priceUSD * .08 * (a.duration - a.progress) / a.duration);
  return 0;
}

export function quoteConstructionActions(state: GameState, d: TurnDirectives) {
  const result: { items: WorksItem[]; costUSD: number } = { items: [], costUSD: 0 };
  if (d.constructionActions === undefined) return result;
  if (!validConstructionActions(d.constructionActions)) return null;
  const byId = new Map(state.industry?.assets.map(a => [a.id, a]));
  for (const [id, action] of Object.entries(d.constructionActions)) {
    const a = byId.get(id);
    if (!a || a.start >= state.turnNumber || a.progress >= a.duration ||
      (action === 'accelerate' && a.duration - a.progress < 2) ||
      (action === 'terminate' && id === 'muslimiyah')) return null;
    const costUSD = worksCost(a, action);
    const title = [constructionActionNames[action], sectors[a.sector].name,
      state.governorates[a.province].nameAr, 'عقد الدور ' + a.start].join(' · ');
    result.items.push({ id, action, title, costUSD });
    result.costUSD += costUSD;
  }
  return result;
}

// Capacity is a workload measure in USD-equivalent per turn, never a payment.
// A full engineering establishment at baseline competence can supervise
// roughly $80M of work. More staff, training and ministry skill expand it.
export function constructionCapacityUSD(state: GameState) {
  const units = state.workforce?.units;
  const unit = Array.isArray(units) && units.find(u => u?.role === 'هندسة');
  const staffing = unit && unit.requiredEmployees > 0
    ? unit.actualEmployees * unit.productivity / unit.requiredEmployees : state.workforce?.capacity ?? 1;
  const competence = state.ministries.housing?.competence ?? 46;
  return Math.round(80e6 * staffing * (.54 + competence / 100));
}

export function constructionLoadUSD(a: Asset) {
  // Contractor participation frees part of the state's supervision effort.
  const share = a.builder === 'public' ? 1 : a.builder === 'local' ? .9 : .75;
  return Math.round(share * sectors[a.sector].costM * 1e6 / a.duration);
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

const clamp = (x: number) => Math.min(1, Math.max(0, x));

export function develop(state: GameState, d: TurnDirectives): ContractQuote & { actions: WorksItem[] } {
  const empty = { items: [], actions: [], costUSD: 0, costSYP: 0 };
  if (settledThisTurn(state)) return empty;
  const industry = state.industry ??= industryState();
  const stock = industry.inventory;
  const ledger: MaterialLedger = {};
  industry.flows = ledger;
  industry.salesUSD = 0;
  const flow = (name: string) => materialFlow(ledger, stock, name);
  const controls = quoteConstructionActions(state, d);
  const funded = controls && (controls.costUSD === 0 || state.macro.reservesUSD >= controls.costUSD);
  const actions = funded ? controls.items : [];
  const costUSD = funded ? controls.costUSD : 0;
  const byId = new Map(actions.map(item => [item.id, item.action]));
  if (actions.length) industry.assets = industry.assets.filter(a => byId.get(a.id) !== 'terminate');
  const quote = quoteContracts(state, d);
  // Never pick a subset for the player. Reordering or deferral is explicit in the draft.
  const accepted = quote && funded && canAffordDirectiveCost(state.macro.reservesUSD - costUSD,
    state.macro.treasurySYP, quote.costUSD, quote.costSYP, state.macro.parallelRateSYP) ? quote : empty;
  for (const bid of accepted.items) {
    industry.assets.push(asset(bid.order, state.turnNumber, bid.duration, bid.value));
    if (bid.support) delete state.flags.cementSupportUntil;
  }
  if ((state.flags.cementSupportUntil ?? 0) < state.turnNumber) delete state.flags.cementSupportUntil;
  industry.importedUSD = industry.upkeepUSD = industry.outputUSD = industry.soldUSD = industry.jobs = 0;
  const bill = { ...accepted, actions, costUSD: accepted.costUSD + costUSD };
  if (!industry.assets.length && !stock.cement && !actions.length) return empty;
  industry.lastOperationsTurn = state.turnNumber;
  if (!industry.assets.length && !stock.cement) return bill;
  for (const [material, supply] of Object.entries(domestic)) {
    const received = Math.min(supply, Math.max(0, 36 - (stock[material] ?? 0)));
    flow(material).supplied += received;
    stock[material] = (stock[material] ?? 0) + received;
  }
  const made: Record<string, number> = {};
  const maintenance = d.maintainAssets !== false;
  const workforce = state.workforce?.capacity ?? 1;
  let importBudget = d.importMaterials === false ? 0 : Math.max(0, Math.min(8e6, Math.floor(state.macro.reservesUSD * .02)));
  const labour = Object.fromEntries(Object.values(state.governorates).map(g => [g.id,
    Math.round(Math.min(g.population * .3, (g.skilledLaborCount + g.population * .015) * workforce))]));
  let headroom = constructionCapacityUSD(state);
  // Stable order within each priority band. Do not reorder the permanent
  // register or the operating plants competing for the same materials.
  const priority = (a: Asset) => Number(byId.get(a.id) === 'prioritize');
  const scheduled = actions.length ? [...industry.assets].sort((a, b) => priority(b) - priority(a)) : industry.assets;
  let admitted = false;
  for (const a of scheduled) {
    const gov = state.governorates[a.province];
    const type = sectors[a.sector];
    const builder = builders[a.builder];
    const rng = new PRNG(state.seed + state.turnNumber * 137 + a.start * 19 + a.priceUSD);
    if (a.progress < a.duration) {
      const action = byId.get(a.id);
      if (action === 'pause') continue;
      const accelerated = action === 'accelerate';
      if (!accelerated) {
        const load = constructionLoadUSD(a);
        // Keep the first site moving even when staffing is severely reduced.
        if (headroom <= 0 || (admitted && load > headroom)) continue;
        headroom -= load;
        admitted = true;
      }
      const cement = Math.min(accelerated ? 8 : 4, stock.cement ?? 0);
      flow('cement').consumed += cement;
      stock.cement = (stock.cement ?? 0) - cement;
      const risk = (1 - builder.quality) * .5 + state.macro.systemicCorruption / 550 +
        (1 - workforce) * .3 + difficultyRules[state.difficulty ?? 'normal'].delay - cement * .02;
      if (!accelerated && a.delays < 3 && rng.chance(clamp(risk))) { a.delays++; continue; }
      a.progress += accelerated ? 2 : 1;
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
    const limits = { electricity: power, transport: access, finance, market: demand,
      staff: availableWorkers / type.jobs, condition: a.condition,
      unrest: gov.tier === 'REVOLT' ? .25 : gov.tier === 'RIOT' ? .65 : 1 };
    const binding = (Object.keys(limits) as Array<keyof typeof limits>)
      .reduce((lowest, key) => limits[key] < limits[lowest] ? key : lowest);
    const capacity = Math.floor(12 * productivity * limits[binding] * builder.quality);
    a.operatingLimit = limits[binding] < 1 ? binding : undefined;
    for (const input of needed) {
      const purchase = Math.min(Math.floor(importBudget / INPUT_PRICE_USD), Math.max(0, capacity - (stock[input] ?? 0)));
      flow(input).imported += purchase;
      stock[input] = (stock[input] ?? 0) + purchase;
      importBudget -= purchase * INPUT_PRICE_USD;
      industry.importedUSD += purchase * INPUT_PRICE_USD;
    }
    a.output = Math.min(capacity, ...needed.map(input => stock[input] ?? 0));
    if (a.output < capacity) a.operatingLimit = 'materials';
    for (const input of needed) {
      flow(input).consumed += a.output;
      stock[input] -= a.output;
    }
    a.soldBatches = 0;
    if (type.output) {
      const row = flow(type.output);
      a.soldBatches = marketBatches(type.output, a.output, demand, access);
      row.produced += a.output;
      row.sold += a.soldBatches;
      made[type.output] = (made[type.output] ?? 0) + a.output - a.soldBatches;
    }
    // Keep a skeleton crew for one idle season. Retention falls away
    // over the next two seasons. Restored production can hire again.
    a.idleTurns = a.output > 0 ? 0 : Math.min(3, (a.idleTurns ?? 0) + 1);
    const retained = a.idleTurns < 2 ? .4 : a.idleTurns === 2 ? .2 : 0;
    a.employed = Math.round(availableWorkers * clamp(retained + a.output / 20));
    labour[gov.id] -= a.employed;
    industry.jobs += a.employed;
    const productionUSD = type.output ? a.output * BATCH_VALUE_USD : 0;
    industry.outputUSD += productionUSD;
    const sales = a.soldBatches * BATCH_VALUE_USD;
    industry.salesUSD += sales;
    const dividend = Math.round(sales * (a.builder === 'concession' ? .04 : .12));
    a.profitUSD = dividend - upkeep;
    industry.soldUSD += dividend;
  }
  for (const [product, n] of Object.entries(made)) stock[product] = (stock[product] ?? 0) + n;
  for (const [material, quantity] of Object.entries(stock)) {
    const row = flow(material);
    row.spoiled = storageLoss(material, quantity, state.macro.dailyPowerHours);
    stock[material] = row.closing = quantity - row.spoiled;
  }
  // Existing projects include ordinary cement imports in their bid prices.
  industry.constructionIndex = 1 - Math.min(.18, (stock.cement ?? 0) * .003);
  return bill;
}
