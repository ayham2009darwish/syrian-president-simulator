import { commissionCapital } from './provincial-capital';
import { BASELINE_GOVERNORATES } from './constants';
import type { GameState, TurnDirectives } from './types';

export const LOCAL_GRID = {
  costUSD: 10_000_000, costSYP: 3_000_000_000, recovery: 0.03, reliefHours: 4,
} as const;
const CONVENTIONAL_MW = 6_000;
const OPENING_RENEWABLE_MW = 2_200;
const MAX_RENEWABLE_MW = 40_000;
const clamp = (n: number, max = 1) => Math.min(max, Math.max(0, n));
const tenth = (n: number) => Math.round(n * 10) / 10;

/** Weight actual daily service by residents. Never award round-the-clock
 * service via rounding while a populated district still has an outage. */
export function syncNationalPower(state: GameState): void {
  let people = 0;
  let outage = 0;
  for (const g of Object.values(state.governorates)) {
    people += g.population;
    outage += g.dailyBlackoutHours * g.population;
  }
  state.macro.dailyPowerHours = people === 0 ? 0
    : Math.min(outage > 0 ? 23.9 : 24, tenth(24 - outage / people));
}

export function powerDemandMW(state: GameState): number {
  const { macro } = state;
  // Population already includes returns. Additional settlement load covers
  // connections and temporary accommodation, not a second population count.
  const buyingPower = clamp(macro.civilServiceWageSYP / Math.max(1, macro.monthlyFoodBasketSYP), 2);
  const industry = clamp((macro.productiveCapacityPct ?? 20) / 100);
  let demand = 0;
  for (const g of Object.values(state.governorates)) {
    const wattsPerPerson = 275 + 20 * buyingPower + 55 * industry;
    demand += g.population * wattsPerPerson / 1e6;
    demand += (g.returneePopulation ?? 0) * 15 / 1e6;
    demand += ((g.newCapitalUSD ?? 0) + (g.repairedCapitalUSD ?? 0)) / 1e8;
    if (g.strategicProject?.isExecuted && g.strategicProject.recurringRevenueSYPPerTurn) demand += 25;
  }
  return Math.round(demand * (state.season === 'H2_WINTER' ? 1.06 : 1));
}

/** MW represent average power over the season. Restore conventional plant
 * first, then build variable generation and its associated network/storage. */
function dispatch(state: GameState, d: TurnDirectives) {
  const { macro } = state;
  const winter = state.season === 'H2_WINTER';
  const competence = clamp((state.ministries.energy?.competence ?? 45) / 100);
  const leakage = clamp(macro.systemicCorruption / 100);
  const capex = Number.isFinite(d.gridCapExUSD) ? Math.max(0, d.gridCapExUSD) : 0;
  const effective = capex / 1e6 * Math.max(0.6, competence * 1.5) * (1 - 0.4 * leakage);
  const workMW = capex > 0 ? Math.round(effective * 15) : -120;
  const requestedMW = macro.gridCapacityMW + workMW;
  const conventionalMW = Math.max(1000, Math.min(CONVENTIONAL_MW, requestedMW));
  const renewableMW = Math.min(MAX_RENEWABLE_MW, (macro.energy?.renewableMW ?? OPENING_RENEWABLE_MW)
    + 3 * Math.max(0, requestedMW - CONVENTIONAL_MW));
  const readiness = conventionalMW / CONVENTIONAL_MW;
  const fuel = clamp(0.7 + 0.26 * readiness +
    (d.dieselSmuggling === 'CRACKDOWN' ? 0.04 : d.dieselSmuggling === 'PERMISSIVE' ? -0.06 : 0));
  // Purchased fuel for independent plants is consumed in their own recipe.
  // Dispatch uses the previous close, avoiding a same-period power feedback loop.
  const independentMW = (state.industry?.assets ?? []).reduce((n, a) =>
    n + (a.sector === 'power' ? a.output * 12 : 0), 0);
  const gasMW = conventionalMW * 0.66 * fuel + independentMW;
  const oilMW = conventionalMW * 0.18 * fuel;
  const dam = state.governorates.raqqa?.strategicProject;
  // Dispatch this output through the grid once, including losses and limits.
  const restoredHydroMW = dam?.isExecuted ? dam.hydroMW ?? 0 : 0;
  const hydroMW = conventionalMW * 0.16 * (winter ? 0.85 : 0.75) + restoredHydroMW;
  const rawSolarMW = renewableMW * 0.8 * (winter ? 0.18 : 0.27);
  const rawWindMW = renewableMW * 0.2 * (winter ? 0.36 : 0.28);
  // Only 80% of variable generation coincides with load. Batteries return
  // at most 85% of the otherwise curtailed fifth, limited by inverter size.
  const solarMW = rawSolarMW * 0.8;
  const windMW = rawWindMW * 0.8;
  const batteryMW = Math.min(renewableMW * 0.04 * readiness, (rawSolarMW + rawWindMW) * 0.2 * 0.85);
  const importsMW = 100 * readiness;
  const generationMW = gasMW + oilMW + hydroMW + solarMW + windMW + batteryMW + importsMW;
  const transmissionMW = conventionalMW * 1.05 + renewableMW * 0.16;
  const distributionMW = conventionalMW * 0.94 + renewableMW * 0.21;
  const technicalLoss = 0.22 - 0.15 * readiness;
  const commercialLoss = 0.2 * leakage;
  const availableMW = Math.min(generationMW, transmissionMW, distributionMW) * (1 - technicalLoss);
  return {
    installedMW: CONVENTIONAL_MW + restoredHydroMW + renewableMW + (state.industry?.assets ?? [])
      .filter(a => a.sector === 'power' && a.duration === a.progress).length * 168, conventionalMW, renewableMW, fuel,
    gasMW, oilMW, hydroMW, solarMW, windMW, batteryMW, importsMW,
    transmissionMW, distributionMW, technicalLoss, commercialLoss, availableMW,
    demandMW: powerDemandMW(state), reliefHours: 0, reliefByProvince: {} as Record<string, number>, surgeHours: 0,
  };
}

export type EnergyBalance = ReturnType<typeof dispatch>;

/** Called once per half-year on the transition clone, before receipts. */
export function supplyElectricity(
  state: GameState, d: TurnDirectives, localId: string | readonly string[] | null, surge: boolean
): void {
  const { macro } = state;
  const targets = new Set(typeof localId === 'string' ? [localId] : localId ?? []);
  const balance = dispatch(state, d);
  macro.gridCapacityMW = balance.conventionalMW;
  macro.energy = balance;

  const nodes = Object.values(state.governorates);
  const territoryHours = (id: string) => 24 - (BASELINE_GOVERNORATES[id]?.dailyBlackoutHours ?? 18);
  const population = nodes.reduce((sum, g) => sum + g.population, 0);
  const reference = nodes.reduce((sum, g) => sum + g.population * territoryHours(g.id), 0)
    / Math.max(1, population);
  const hours = 24 * clamp(balance.availableMW / Math.max(1, balance.demandMW));
  // Preserve the geographic spread in the original map. The deviations
  // sum to zero before rounding and contract at both physical bounds.
  const spread = Math.min(hours / Math.max(1, reference), (24 - hours) / (24 - reference));
  for (const g of nodes) {
    const service = hours + (territoryHours(g.id) - reference) * spread;
    const project = g.strategicProject;
    const localHours = project?.isExecuted ? -project.blackoutHoursDelta : 0;
    let shortage = tenth(clamp(24 - service - localHours + (g.powerShockHours ?? 0), 24));
    delete g.powerShockHours;
    if (surge) {
      const relief = Math.min(1, shortage);
      shortage = tenth(shortage - relief);
      balance.surgeHours += relief * g.population / Math.max(1, population);
    }
    if (targets.has(g.id)) {
      // The service investment persists even if no generators are needed.
      commissionCapital(g, LOCAL_GRID.costUSD);
      g.reconstructionScore = clamp(g.reconstructionScore + LOCAL_GRID.recovery);
      g.prri = Math.max(0, g.prri - 6);
      macro.civicTrust = Math.min(100, macro.civicTrust + 1);
      const relief = Math.min(LOCAL_GRID.reliefHours, shortage);
      balance.reliefByProvince[g.id] = relief;
      balance.reliefHours = tenth(balance.reliefHours + relief);
      shortage = tenth(shortage - relief);
    }
    g.dailyBlackoutHours = shortage;
    if (!(d.gridCapExUSD > 0)) g.prri = Math.min(100, g.prri + 2);
  }
  syncNationalPower(state);
}
