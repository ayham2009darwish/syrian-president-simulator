import { materialFlow, BATCH_VALUE_USD } from './materials';
import { publicDebt } from './public-debt';
import { specializations } from './demography';
import { BASELINE_MACRO } from './constants';
import { allowanceStrength, cap, taxDefaults } from './policy';
import type { GameState, TurnDirectives } from './types';

const M = 1_000_000;
const B = 1000 * M;
export interface Region {
  gdpUSD: number; employmentPct: number; housing: number; rentUSD: number; education: number;
  water: number; roads: number; environment: number; industryUSD: number; agricultureUSD: number;
  budgetSYP: number; satisfaction: number; health: number; poverty: number; corruption: number;
}
export interface Economy {
  realGDPUSD: number; nominalGDPUSD: number; growthPct: number; inflationPct: number; priceIndex: number;
  employmentPct: number; participationPct: number; povertyPct: number; confidence: number;
  informalPct: number; debtRatioPct: number; coverageMonths: number; producerInflationPct: number;
  consumptionUSD: number; investmentUSD: number; governmentUSD: number; exportsUSD: number;
  importsUSD: number; industryUSD: number; agricultureUSD: number; perCapitaUSD: number;
  educationPct: number; healthPct: number; environmentPct: number; depositsUSD: number; loansUSD: number;
  badLoanPct: number; interestPct: number; capitalUSD: number; foreignInvestmentUSD: number;
  naturalIncrease: number; graduates: number; diversification: number; purchasingPower: number;
  population: number; regions: Record<string, Region>; availableReturns: number;
}
export interface Observation {
  turn: number; treasury: number; reserves: number; fx: number; inflation: number; gdp: number;
  perCapita: number; debt: number; taxes: number; spending: number; jobs: number; poverty: number;
  trust: number; corruption: number; power: number; restoration: number; industry: number;
  agriculture: number; imports: number; exports: number; people: number; returns: number;
  notes: string[];
}

// Six-month flows in current dollars, annual GDP stocks reported over the trailing two periods.
// Opening annual output and all behavioural coefficients are scenario assumptions.
export function closeEconomy(before: GameState, s: GameState, d: TurnDirectives,
  demographics: { naturalIncrease: number; graduates: number }) {
  const prev = before.economy;
  const m = s.macro, a = s.lastTurnAudit!, assets = s.industry!;
  const govs = Object.values(s.governorates);
  const population = govs.reduce((n,g) => n + g.population, 0);
  const tax = d.taxes ?? taxDefaults;
  const relief = allowanceStrength(tax);
  const load = (d.corporateTaxRate - 22) * .55 + (d.telecomExciseRate - 15) * .2 +
    (tax.personal + tax.consumption + tax.customs + tax.property) * .32;
  const administration = s.workforce?.capacity ?? 1;
  const informalPct = cap((prev?.informalPct ?? 40) + load * .12 +
    (m.systemicCorruption - 40) / 65 - (tax.allowance === 'small' ? .75 * relief : 0), 8, 85);
  const confidence = cap(40 + m.civicTrust * .45 + m.sovereignLeverage * .15 - m.systemicCorruption * .25
    - (prev?.inflationPct ?? 24.5) * .35 - load * .5);
  const loose = d.credit && d.credit !== 'balanced' && d.credit !== 'cautious';
  const interestPct = cap(12 - confidence * .07 + (d.credit === 'cautious' ? 3 : loose ? -2 : 0), 3, 24);
  const depositsUSD = Math.round((prev?.depositsUSD ?? 2 * B) * (1 + (confidence - 50) / 1600));
  const badLoanPct = cap((prev?.badLoanPct ?? 9) + (loose ? 1.6 : -.6) + Math.max(0, 40 - confidence) / 20, 1, 60);
  const outstanding = prev?.loansUSD ?? 1.1 * B;
  const lending = Math.max(0, Math.min(depositsUSD * .86 - outstanding * .94,
    depositsUSD * (loose ? .09 : d.credit === 'cautious' ? .025 : .05) * (1 - badLoanPct / 100)));
  const loansUSD = Math.round(outstanding * .94 + lending);
  const creditImpulse = (lending - 80 * M) / (180 * M);
  const productiveJobs = assets.assets.reduce((n, asset) => n + (asset.output > 0 ? asset.employed : 0), 0);
  const growthSignal = cap(-1 + (m.dailyPowerHours - 6) / 5 + (confidence - 45) / 16 +
    ((m.productiveCapacityPct ?? 20) - 20) / 24 + creditImpulse + productiveJobs / 4000 -
    load * .24 - (1 - administration) * 8 - badLoanPct / 20 - m.nationalRRI / 35, -14, 11);
  const issuance = (a.seignioragePrintedSYP + (s.flags.crisisIssuance ?? 0)) /
    Math.max(1, s.flags.beforeCrisisM2 ?? before.macro.m2MoneySupplySYP);
  const depreciation = m.parallelRateSYP / Math.max(1, s.flags.beforeCrisisFX ?? before.macro.parallelRateSYP) - 1;
  delete s.flags.beforeCrisisFX;
  delete s.flags.beforeCrisisM2;
  delete s.flags.crisisIssuance;
  const producerInflationPct = cap(5 + 48 * depreciation + 20 * issuance - growthSignal * .5 +
    (24 - m.dailyPowerHours) * .22, -6, 160);
  const inflationPct = cap(.55 * (prev?.inflationPct ?? 24.5) + .45 * producerInflationPct + tax.consumption * .08, -6, 160);
  m.annualInflationPct = inflationPct;
  const priceIndex = (prev?.priceIndex ?? 1) * Math.sqrt(1 + inflationPct / 100);
  // A CPI-indexed five-person basket is a scenario proxy for household prices.
  m.monthlyFoodBasketSYP = Math.max(1, Math.round(BASELINE_MACRO.monthlyFoodBasketSYP * priceIndex));
  const realConsumptionBase = (prev?.consumptionUSD ?? 8.7 * B) / (prev?.priceIndex ?? 1);
  const consumptionUSD = Math.round(realConsumptionBase * Math.sqrt(1 + growthSignal / 100) * priceIndex);
  const foreignInvestmentUSD = Math.round(confidence * M + (s.relations?.deals.length ?? 0) * 12 * M);
  const projectCost = s.transactions?.filter(t => t.category === 'development' || t.category === 'projects' || t.category === 'grid')
    .reduce((n,t) => n + (t.source === t.account ? t.amount / (t.currency === 'SYP' ? m.parallelRateSYP : 1) : 0), 0) ?? 0;
  const investmentUSD = Math.round((1.5 * B + lending + foreignInvestmentUSD + (tax.allowance === 'industry' ? 30 * M * relief : 0)) * priceIndex + projectCost);
  // Value services at a constant base wage per post. A cost-of-living
  // transfer raises the cash bill, not the volume of public services.
  const excessPay = Math.max(0, m.civilServiceWageSYP - BASELINE_MACRO.civilServiceWageSYP * priceIndex)
    * (m.civilServiceHeadcount ?? 0) * 6;
  const governmentUSD = Math.round(Math.max(0, a.operatingExpendedSYP - a.overdraftInterestSYP - excessPay) /
    Math.max(m.parallelRateSYP, 1));
  const exportsUSD = Math.round((1.35 * B + (assets.salesUSD ?? 0) * .4 + (tax.allowance === 'export' ? 45 * M * relief : 0)
    + (s.relations?.deals.length ?? 0) * 15 * M) * priceIndex);
  const demand = 800 * M + (24 - m.dailyPowerHours) * 3 * M;
  const supplied = Math.min(assets.inventory.bread ?? 0, Math.floor((demand - 300 * M) / 50_000));
  assets.breadConsumed = supplied;
  if (supplied) {
    const bread = materialFlow(assets.flows ??= {}, assets.inventory, 'bread');
    bread.distributed += supplied;
    assets.inventory.bread -= supplied;
    bread.closing = assets.inventory.bread;
  }
  const essentialImports = demand - supplied * 50_000;
  const importsUSD = Math.round((essentialImports + .55 * B) * priceIndex + assets.importedUSD + projectCost * .35);
  const half = consumptionUSD + investmentUSD + governmentUSD + exportsUSD - importsUSD;
  const last = prev ? prev.consumptionUSD + prev.investmentUSD + prev.governmentUSD + prev.exportsUSD - prev.importsUSD : 10.7 * B;
  const nominalGDPUSD = half + last;
  const realGDPUSD = Math.round(half / priceIndex + last / (prev?.priceIndex ?? 1));
  const history = s.statistics ??= [];
  const growthPct = (realGDPUSD / (history.at(-2)?.gdp ?? 21.4 * B) - 1) * 100;
  const debtUSD = publicDebt(m).total;
  const debtRatioPct = 100 * debtUSD / Math.max(1, nominalGDPUSD);
  const coverageMonths = m.reservesUSD * 6 / (essentialImports * priceIndex);
  const participationPct = cap(48 + (prev?.educationPct ?? 50) * .12 + confidence / 20);
  const employmentPct = cap(61 + m.dailyPowerHours * .65 + growthSignal + confidence * .14 +
    assets.jobs / 2000 - (s.workforce?.displaced ?? 0) / 90000, 25, 99);
  const povertyPct = cap(85 - (employmentPct - 55) * 1.2 - Math.min(12,m.civilServiceWageSYP / m.parallelRateSYP / 6) + inflationPct * .25, 5, 95);
  const industryUSD = Math.round(realGDPUSD * (.075 + .006 * m.dailyPowerHours) + assets.outputUSD);
  const improvedLand = assets.assets.filter(a => a.progress === a.duration && a.sector === 'irrigation' && a.condition > .5).length;
  const agricultureUSD = Math.round(realGDPUSD * (.15 + Math.min(.035, improvedLand * .002) + (d.credit === 'farm' ? .02 : 0) + (tax.allowance === 'farm' ? .01 * relief : 0)));
  const regions: Record<string, Region> = {};
  const localOutput = govs.map(g => assets.assets.reduce((n,a) =>
    n + (g.id === a.province ? a.output * BATCH_VALUE_USD : 0), 0));
  const weights = govs.map((g,i) => g.population * (.4 + g.reconstructionScore + (24 - g.dailyBlackoutHours) / 24) + localOutput[i] / 400);
  const productionWeights = govs.map((g,i) => weights[i] * (specializations[g.id]?.[1] ?? 1) + localOutput[i] / 75);
  const totalManufacturing = productionWeights.reduce((n,w)=>n+w,0);
  const industryShare = industryUSD / Math.max(1, realGDPUSD);
  const farmShare = agricultureUSD / Math.max(1, realGDPUSD);
  const diversification = cap(150 * (1 - industryShare ** 2 - farmShare ** 2 - (1 - industryShare - farmShare) ** 2));
  const purchasingPower = 100 * m.civilServiceWageSYP / Math.max(1,m.monthlyFoodBasketSYP);
  const total = weights.reduce((n,w) => n+w,0);
  const land = govs.map(g => g.totalArableHectares * (1 + .15 * assets.assets.filter(a =>
    a.sector === 'irrigation' && a.province === g.id && a.progress === a.duration && a.condition > .5).length));
  const arable = land.reduce((n,x) => n+x,0);
  for (const [i,g] of govs.entries()) {
    const old = prev?.regions[g.id];
    const share = weights[i] / Math.max(1,total);
    const active = assets.assets.filter(x => x.province === g.id && x.progress === x.duration && x.start < s.turnNumber);
    // Flow benefits depend on repair condition. Homes already delivered persist.
    const count = (sector: string) => active.reduce((n,x) => n + (x.sector === sector ? cap(x.condition,0,1) : 0),0);
    const housing = Math.round((old?.housing ?? g.population / 5.5) + count('homes') * 450 + (d.credit === 'housing' ? 150 : 0));
    const service = administration * (24 - g.dailyBlackoutHours) / 24;
    const education = cap((old?.education ?? 47) + .58 * service + count('university') - (1 - administration));
    const health = cap(.55 * g.activeHospitalsPct + .45 * (old?.health ?? 45) + .8 * service);
    const environment = cap((old?.environment ?? 67) + .6 * count('waste') - active.filter(x=>['cement','refinery','steel'].includes(x.sector)).length * .25);
    const regionalJobs = active.reduce((n,x)=>n+x.employed,0);
    regions[g.id] = {
      gdpUSD: realGDPUSD * share, employmentPct: cap(employmentPct + regionalJobs * 100 / Math.max(1, g.population) - g.prri / 15),
      housing, rentUSD: Math.round(70 * g.population / Math.max(1, housing * 5)), education, health,
      water: cap(28 + g.reconstructionScore * 48 + count('water') * 12),
      roads: cap(24 + g.reconstructionScore * 48 + (count('roads') + count('bridge') + count('rail')) * 9),
      environment, industryUSD: industryUSD * productionWeights[i] / Math.max(1,totalManufacturing), agricultureUSD: agricultureUSD * land[i] / Math.max(1, arable),
      budgetSYP: a.operatingExpendedSYP * g.population / Math.max(1,population), satisfaction: cap((m.civicTrust + 100 - g.prri) / 2),
      poverty: cap(povertyPct + g.prri / 10 - g.reconstructionScore * 6), corruption: cap(m.systemicCorruption + (g.prri - 35) / 5),
    };
  }
  const average = (field: keyof Region) => govs.reduce((sum,g) => sum + regions[g.id][field] * g.population / Math.max(1,population),0);
  s.economy = { ...demographics, diversification, purchasingPower, realGDPUSD, nominalGDPUSD, growthPct, inflationPct, priceIndex, employmentPct, participationPct,
    povertyPct, confidence, informalPct, debtRatioPct, coverageMonths, producerInflationPct, consumptionUSD,
    investmentUSD, governmentUSD, exportsUSD, importsUSD, industryUSD, agricultureUSD,
    perCapitaUSD: Math.round(realGDPUSD / Math.max(1,population)), educationPct: average('education'), healthPct: average('health'),
    environmentPct: average('environment'), depositsUSD, loansUSD, badLoanPct, interestPct,
    capitalUSD: (prev?.capitalUSD ?? 50 * B) * .985 + investmentUSD / priceIndex, foreignInvestmentUSD,
    population, regions, availableReturns: Math.max(0,(prev?.availableReturns ?? 4e6) - (s.lastMigrationReport?.totalReturnees ?? 0)) };
  const notes = Object.entries(d).filter(([key,value]) => ['construction','constructionActions','foodInspection','partner','wageBumpPercent','moneyPrintingSYP',
    'workforceStrategy','provincialProjects','deminingPriorityId','powerBoostGovId','credit','gridCapExUSD','taxes'].includes(key) &&
    (key !== 'provincialProjects' || govs.some(g => g.strategicProject.isExecuted && !before.governorates[g.id].strategicProject.isExecuted)) &&
    (key !== 'construction' || assets.assets.some(a => a.start === s.turnNumber && a.id !== 'muslimiyah')) &&
    (key !== 'deminingPriorityId' || s.transactions?.some(r => r.category === 'clearance')) &&
    (key !== 'powerBoostGovId' || s.transactions?.some(r => r.category === 'power')) &&
    value && value !== 'MAINTAIN' && (!Array.isArray(value) || value.length)).map(([key]) => key);
  history.push({ turn:s.turnNumber, treasury:m.treasurySYP, reserves:m.reservesUSD, fx:m.parallelRateSYP,
    inflation:inflationPct, gdp:realGDPUSD, perCapita:s.economy.perCapitaUSD, debt:debtUSD, taxes:
      (s.transactions ?? []).filter(r=>['corporate','telecom','taxes','surcharge'].includes(r.category)).reduce((n,r)=>n+r.amount,0),
    spending:a.expendedSYP, jobs:employmentPct, poverty:povertyPct, trust:m.civicTrust, corruption:m.systemicCorruption,
    power:m.dailyPowerHours, restoration:govs.reduce((n,g)=>n + g.reconstructionScore,0) * 100 / govs.length,
    industry:industryUSD, agriculture:agricultureUSD, imports:importsUSD, exports:exportsUSD, people:population,
    returns:s.lastMigrationReport?.totalReturnees ?? 0, notes });
}
