import { localIds } from './local-orders';
import { contractKey } from './development';
import { quoteFoodInspection } from './food-safety';
import { overdraftInterest } from './treasury';
import { hearingTerms, POLITICAL_COST, oppositionPremiumSYP } from './governance';
import { additionalTax, updateRelations } from './policy';
import { develop } from './development';
import { LOCAL_GRID } from './energy';
import { staffingQuote } from './workforce';
import { fundedPayroll } from './payroll';
import { quoteDemining } from './spatial';
import { postTotal, type Journal } from './ledger';
import type {
  GameState,
  TurnDirectives,
  RevenueAudit,
  TurnExecutionPlan,
  OligarchExecution,
  ProvincialExecution,
  PatronageExecution,
} from './types';
import { acceptedLoans, legacyDebtCouponUSD } from './financing';
import { GROWTH_TUNING } from './constants';
import { computeFacilityTurn, getFacilityDef, iranCouponUSD } from './facilities';
import { computeAuctionAbsorbedSYP, canAffordDirectiveCost } from './currency';
import {
  getOligarchTerms,
  getOligarchSettlementPCCost,
  getOligarchLiquidationPCCost,
  getOligarchNationalizePCEarned,
} from './oligarch-helpers';

// Patronage economics: cash/FX spent to buy political capital.
export const POPULIST_GRANT_COST_SYP = 7_500_000_000;
export const CHARITY_FUND_COST_SYP = 2_500_000_000;
export const IMPORT_SURGE_COST_USD = 40_000_000;
export const LOAN_TERMINATION_PC_EARNED = 6;
export const LOAN_TERMINATION_LEVERAGE_EARNED = 4;

/**
 * Full early termination (sovereign buyback) of signed loans, all-or-nothing
 * per loan in listed order, clamped by available FX reserves. Pure function:
 * the turn manager replays the same allocation when mutating state, so the
 * audit preview and the committed turn always agree.
 */
export function allocateLoanTermination(
  state: GameState,
  directives: TurnDirectives
): { paidByLoan: Record<string, number>; totalPaidUSD: number; terminatedIds: string[] } {
  const paidByLoan: Record<string, number> = {};
  const terminatedIds: string[] = [];
  let avail = Math.max(0, state.macro.reservesUSD);
  for (const id of directives.terminatedLoanIds ?? []) {
    if (paidByLoan[id] !== undefined) continue;
    const loan = state.foreignLoans?.find((l) => l.id === id);
    if (!loan || !loan.isSigned) continue;
    const remaining = loan.remainingPrincipalUSD ?? loan.disbursementUSD;
    if (remaining <= 0) continue;
    if (avail < remaining) continue; // all-or-nothing: skip when unaffordable
    paidByLoan[id] = remaining;
    terminatedIds.push(id);
    avail -= remaining;
  }
  return { paidByLoan, totalPaidUSD: Math.max(0, state.macro.reservesUSD - avail), terminatedIds };
}

/**
 * Cash-backed patronage, decrees and asset decisions share a political budget.
 * A later buyback cannot finance any of them. Use the asset catalogue order,
 * never the insertion order of the draft, to settle competing instructions.
 */
export function resolvePoliticalPlan(state: GameState, directives: TurnDirectives) {
  const patronage = resolvePatronageExecution(state, directives);
  const actions = [...new Set(directives.activePoliticalActions ?? [])].filter(id =>
    Object.hasOwn(POLITICAL_COST, id) && !state.enactedDecrees?.includes(id));
  const assets: OligarchExecution[] = [];
  for (const asset of state.confiscatedAssets ?? []) {
    const action = directives.oligarchDecisions?.[asset.id];
    if (!action || asset.status !== 'PENDING') continue;
    const terms = getOligarchTerms(asset);
    const sale = action === 'FOREIGN_LIQUIDATION';
    const settlement = action === 'SETTLEMENT_80_20';
    if (!sale && !settlement && action !== 'NATIONALIZE_SOE') continue;
    assets.push({
      assetId: asset.id, action,
      costPC: sale ? getOligarchLiquidationPCCost(asset.valuationUSD)
        : settlement ? getOligarchSettlementPCCost(asset.valuationUSD) : 0,
      earnedPC: action === 'NATIONALIZE_SOE' ? getOligarchNationalizePCEarned(asset.valuationUSD) : 0,
      settlementUSD: settlement ? terms.settlementUSD : 0,
      settlementSYP: settlement ? terms.settlementSYP : 0,
      liquidationUSD: sale ? terms.liquidationUSD : 0,
    });
  }
  const earnings = (patronage.populistGrant ? 8 : 0) + (patronage.charityFund ? 3 : 0) +
    (patronage.importSurge ? 6 : 0) + assets.reduce((n, a) => n + a.earnedPC, 0) +
    actions.reduce((n, id) => n + (id === 'CABINET_HEARING'
      ? hearingTerms(state).pc : Math.max(0, -POLITICAL_COST[id])), 0);
  let pc = Math.min(200, state.macro.politicalCapital + earnings);
  let requestedBalance = pc;
  function spend(amount: number) {
    requestedBalance -= amount;
    if (amount > pc) return false;
    pc -= amount;
    return true;
  }
  const acceptedActions = actions.filter(id => spend(Math.max(0, POLITICAL_COST[id])));
  const oligarch = assets.filter(a => spend(a.costPC));
  return { patronage, acceptedActions, oligarch, pc, requestedBalance };
}

export function resolveOligarchExecution(state: GameState, directives: TurnDirectives) {
  return resolvePoliticalPlan(state, directives).oligarch;
}

/**
 * Resolves which provincial projects / demining / power-boost will execute,
 * replaying Phase 4's PC and dual-currency gates. Eligibility is read from the
 * state handed in, so the caller must pass the pre-Phase-4 state: the audit
 * then bills exactly what ran instead of every listed directive (and matches
 * the pre-action mine-saturation / blackout thresholds).
 */
export function resolveProvincialExecution(
  state: GameState,
  directives: TurnDirectives
): ProvincialExecution {
  const plan: ProvincialExecution = {
    projectIds: [],
    projectCostUSD: 0,
    projectCostSYP: 0,
    projectPoliticalCapital: 0,
    clearances: [],
    powerIds: [],
  };

  let pc = state.macro.politicalCapital;
  let grantBucket = state.macro.grantBucketUSD ?? 0;
  let reservedUSD = 0, reservedSYP = 0;
  function reserve(usd: number, syp: number) {
    if (!canAffordDirectiveCost(state.macro.reservesUSD, state.macro.treasurySYP,
      reservedUSD + usd, reservedSYP + syp, state.macro.parallelRateSYP)) return false;
    reservedUSD += usd;
    reservedSYP += syp;
    return true;
  }
  const seen = new Set<string>();
  for (const projId of directives.provincialProjects ?? []) {
    for (const gov of Object.values(state.governorates)) {
      const proj = gov.strategicProject;
      if (!proj || proj.id !== projId || proj.isExecuted || seen.has(proj.id)) continue;
      // Only the USD invoice can draw on the grant. It cannot cover a SYP shortfall.
      const grantCover = Math.min(grantBucket, proj.costUSD);
      if (
        pc < proj.costPoliticalCapital ||
        !reserve(proj.costUSD - grantCover, proj.costSYP)
      ) {
        continue;
      }
      pc -= proj.costPoliticalCapital;
      grantBucket -= grantCover;
      seen.add(proj.id);
      plan.projectIds.push(proj.id);
      plan.projectCostUSD += proj.costUSD;
      plan.projectCostSYP += proj.costSYP;
      plan.projectPoliticalCapital += proj.costPoliticalCapital;
    }
  }

  for (const id of localIds(directives, 'demining')) {
    if (!Object.hasOwn(state.governorates, id)) continue;
    const quote = quoteDemining(state.governorates[id], plan.projectIds);
    if (quote.clearedPercent > 0 && reserve(quote.costUSD, quote.costSYP))
      plan.clearances.push({ id, quote });
  }
  for (const id of localIds(directives, 'power')) {
    if (Object.hasOwn(state.governorates, id) && reserve(LOCAL_GRID.costUSD, LOCAL_GRID.costSYP))
      plan.powerIds.push(id);
  }

  return plan;
}

/**
 * Resolves which patronage / brain-gain actions are affordable, so the audit
 * charges exactly the ones the turn will apply (an unaffordable grant used to
 * be charged without ever granting its political capital).
 */
export function resolvePatronageExecution(
  state: GameState,
  directives: TurnDirectives
): PatronageExecution {
  const reserves = state.macro.reservesUSD;
  const treasury = state.macro.treasurySYP;
  const rate = state.macro.parallelRateSYP;
  return {
    populistGrant: Boolean(
      directives.populistGrant &&
        canAffordDirectiveCost(reserves, treasury, 0, POPULIST_GRANT_COST_SYP, rate)
    ),
    charityFund: Boolean(
      directives.charityFundActive &&
        canAffordDirectiveCost(reserves, treasury, 0, CHARITY_FUND_COST_SYP, rate)
    ),
    importSurge: Boolean(directives.importSurge && reserves >= IMPORT_SURGE_COST_USD),
    brainGain: Boolean(
      directives.expatriateBrainGainIncentive &&
        canAffordDirectiveCost(reserves, treasury, 20_000_000, 3_500_000_000, rate)
    ),
  };
}

/**
 * The single auction clamp used by both paths: the state can never sell more
 * hard currency than it holds when the auction is priced.
 */
export function resolveEffectiveAuctionUSD(
  directives: TurnDirectives,
  reservesUSD: number
): number {
  const requested = Math.max(0, directives.dollarAuctionUSD || 0);
  return Math.min(requested, Math.max(0, reservesUSD));
}

/**
 * Executes the Comprehensive Semiannual Revenue & Expenditure Audit
 * implementing the multi-currency macroeconomic engine from Syria Post-War Simulation Design.
 */
export function auditSemiannualBudget(
  state: GameState,
  directives: TurnDirectives,
  plan?: TurnExecutionPlan,
  journal?: Journal,
  grantCoverUSD = 0
): RevenueAudit {
  const { macro, governorates, ministries } = state;

  // What the turn actually executed. The commit passes the plan resolved from
  // the pre-mutation state; the rehearsal preview resolves it from its clone.
  // Defaulting here keeps direct callers (tests, tools) working on an
  // un-mutated state.
  const execution: TurnExecutionPlan = plan ?? {
    oligarch: resolveOligarchExecution(state, directives),
    provincial: resolveProvincialExecution(state, directives),
    patronage: resolvePatronageExecution(state, directives),
  };

  // Compute average ministerial competence
  const ministryList = Object.values(ministries);
  const avgMinistryCompetence =
    ministryList.length > 0
      ? ministryList.reduce((acc, m) => acc + m.competence, 0) / ministryList.length
      : 50;

  // Compute average provincial PRRI
  const govList = Object.values(governorates);
  const avgPRRI =
    govList.length > 0
      ? govList.reduce((acc, g) => acc + g.prri, 0) / govList.length
      : 45;

  // ---------------------------------------------------------
  // 1. DYNAMIC TAX COMPLIANCE RATE FORMULATION
  // Compliance Rate = Base (47%) + (PowerHours/24 * 0.25) + (Competence/100 * 0.25)
  //                   - (Corruption/100 * 0.30) - (PRRI/100 * 0.25)
  // ---------------------------------------------------------
  const baseCompliance = 0.47;
  const powerFactor = (macro.dailyPowerHours / 24) * 0.25;
  const competenceFactor = (avgMinistryCompetence / 100) * 0.25;
  const corruptionDrag = (macro.systemicCorruption / 100) * 0.30;
  const unrestDrag = (avgPRRI / 100) * 0.25;

  const rawCompliance = baseCompliance + powerFactor + competenceFactor - corruptionDrag - unrestDrag + (macro.militiaAbsorptionBonus ?? 0);
  const complianceRate = Math.max(0.12, Math.min(0.88, rawCompliance));
  macro.taxCompliancePct = Math.round(complianceRate * 100);

  // ---------------------------------------------------------
  // 2. HARD CURRENCY INFLOWS (USD)
  // ---------------------------------------------------------
  // Baseline natural resources
  const phosphateUSD = 67_500_000;
  const oilGrossUSD = 140_000_000;
  const tribalShare = oilGrossUSD * 0.30; // 30% tribal share
  const oilCapturedUSD = oilGrossUSD - tribalShare;
  const airspaceUSD = 22_000_000;

  // Nassib border customs with player tariff knob ($200 - $800/truck, baseline $450)
  const truckVolume = state.flags.nassibClosedTurn === state.turnNumber ? 0 : 75_000;
  const nassibFee = directives.nassibTransitFeeUSD || 450;
  // A project executed this turn raises the capture rate in Phase 4 before the
  // committed audit runs, so add its authored boost when it is still in the
  // plan and un-executed on the audited state (i.e. the rehearsal preview).
  const daraaProject = governorates['daraa']?.strategicProject;
  const plannedDaraaCaptureBoost =
    daraaProject &&
    !daraaProject.isExecuted &&
    execution.provincial.projectIds.includes(daraaProject.id)
      ? (daraaProject.revenueCaptureBoost ?? 0)
      : 0;
  const daraaNRC = Math.min(
    1,
    ((governorates['daraa']?.nassibRevenueCapturePct ?? 32) + plannedDaraaCaptureBoost) / 100
  );
  const nassibUSD = Math.round(truckVolume * (nassibFee / 1_000_000) * 1_000_000 * daraaNRC * complianceRate * 0.85);

  // Maritime ports. The revenue a mortgage concession forfeits is booked once,
  // below, as `mortgageDrainUSD` (the authored `turnRevenueLossUSD`, which the
  // emergency panel also shows). Reducing these lines as well charged the same
  // forfeiture twice.
  const portUSD = 24_000_000;

  // Remittance Skimming & Dual Exchange Rate Mechanism
  //
  // Period matters here. The sourced figure is ~$1.0bn per YEAR (World Bank
  // "Personal remittances, received", Syria). A turn is six months, so the
  // per-turn pool is ~$500M. This constant previously held the full $1.0bn and
  // was applied per turn, booking $2bn/yr — double the real flow.
  //
  // The emergency branch below is unaffected: it is an absolute surge in USD,
  // not a percentage of the pool, so it is deliberately not scaled by the pool.
  const totalRemittancesUSD = 500_000_000; // $1.0bn/yr ÷ 2 turns
  const spreadPct = directives.remittanceCaptureSpread ?? 10;
  let remittanceCapturedUSD = 0;
  if (spreadPct <= 15) {
    // Standard safe capture without informal flight ($50M to $75M per turn)
    remittanceCapturedUSD = Math.round(totalRemittancesUSD * (spreadPct / 100));
  } else {
    // Emergency Predatory Haircut (Dire situations):
    // The state aggressively captures hard currency via mandatory bank deductions.
    // Provides immediate liquidity surge (up to $235M at 25%) to avert sovereign bankruptcy
    const emergencySurgeM = 150 + (spreadPct - 15) * 8.5; // 16% -> $158.5M ... 25% -> $235M
    remittanceCapturedUSD = Math.round(emergencySurgeM * 1_000_000);
  }

  // Oligarch Confiscated Wealth Inflows (USD)
  let oligarchCashInflowUSD = 0;
  let oligarchCashInflowSYP = 0;
  let recurringSOEProfitSYP = 31_000_000_000; // Base SOE dividends

  // One-off settlement / fire-sale cash, from what Phase 1 actually executed.
  for (const entry of execution.oligarch) {
    oligarchCashInflowUSD += entry.settlementUSD + entry.liquidationUSD;
    oligarchCashInflowSYP += entry.settlementSYP;
  }

  // Recurring state-enterprise profit. Read from status, not from the directive
  // list: Phase 1 flips the asset to NATIONALIZED before this audit runs on the
  // committed turn, so a PENDING-only test would book the yield on the preview
  // and never on the real turn. Includes this turn's nationalisations (whose
  // status flip also happened before the commit audit).
  const nationalizedNow = new Set(
    execution.oligarch.filter((e) => e.action === 'NATIONALIZE_SOE').map((e) => e.assetId)
  );
  for (const asset of state.confiscatedAssets ?? []) {
    if (asset.status === 'NATIONALIZED' || nationalizedNow.has(asset.id)) {
      recurringSOEProfitSYP += getOligarchTerms(asset).nationalizedSYPPerTurn;
    }
  }

  // Decree 16 Property Restitution vs Monetization. This is the ONLY credit
  // for MONETIZE_AS_STATE_LAND: Phase 1 applies the political cost (trust and
  // PRRI) but no longer touches the treasury, so the policy pays its single
  // explicit per-turn yield here — receipted, and identical in preview/commit.
  const monetize = directives.propertyRestitution === 'MONETIZE_AS_STATE_LAND';

  // Phase 2 already credited every accepted loan before handing us its
  // execution plan. Only a standalone audit on unmutated input simulates cash.
  const foreignLoanDisbursementUSD = plan ? 0 : acceptedLoans(state, directives)
    .reduce((sum, loan) => sum + loan.disbursementUSD, 0);

  // Emergency Sovereign Mortgage Cash Injections
  let mortgageCashInjectionUSD = 0;
  if (directives.executedMortgageIds && state.sovereignMortgages) {
    for (const mort of state.sovereignMortgages) {
      if (directives.executedMortgageIds.includes(mort.id) && !mort.isMortgaged) {
        mortgageCashInjectionUSD += mort.immediateCashUSD;
      }
    }
  }

  // Tied humanitarian food aid (strictly for grain/flour, non-discretionary)
  const tiedAidUSD = 160_000_000;

  const contract = develop(state, directives);
  const agreements = updateRelations(state, directives);
  const production = state.industry!;
  const discretionaryCapturedUSD = postTotal(journal, 'reservesUSD', 1, [
    ['output', production.soldUSD, true],
    ['trade', agreements.revenueUSD, true],
    ['phosphate', phosphateUSD, true], ['oil', oilCapturedUSD, true], ['flight', airspaceUSD, true],
    ['transit', nassibUSD, true, 'nassibTransitFeeUSD'], ['ports', portUSD, true],
    ['remittances', remittanceCapturedUSD, true, 'remittanceCaptureSpread'],
    ['assets', oligarchCashInflowUSD, false, 'oligarchDecisions'],
    ['land', monetize ? 120_000_000 : 0, true, 'propertyRestitution'],
    ['loan', foreignLoanDisbursementUSD], ['mortgage', mortgageCashInjectionUSD],
  ]);
  const grossCapturedUSD = discretionaryCapturedUSD + tiedAidUSD;

  // Concessional facilities: general tranches join discretionary USD here
  // (ring-fenced grant money bypasses reserves into the project bucket and
  // is excluded, so the audit never double-counts it).
  const facilityTurn = computeFacilityTurn(state, directives);
  const facilityGeneralUSD = Math.max(0, facilityTurn.inflowUSD - facilityTurn.ringFencedUSD);
  journal?.post('reservesUSD', 'facilities', facilityGeneralUSD);
  const discretionaryWithFacilitiesUSD = discretionaryCapturedUSD + facilityGeneralUSD;

  // ---------------------------------------------------------
  // 3. HARD CURRENCY EXPENDITURES (USD)
  // ---------------------------------------------------------
  // Wheat Import Bill governed by Wheat Procurement Strategy
  let baseWheatImportUSD = 180_000_000;
  let wheatDomesticProcurementSYP = 0;
  if (directives.wheatProcurement === 'PREMIUM_INCENTIVE') {
    // Attractive domestic price secures harvest; slashes import requirement
    baseWheatImportUSD = 60_000_000;
    wheatDomesticProcurementSYP = 4_500_000_000;
  } else if (directives.wheatProcurement === 'SUBSIDIZED_LOW') {
    // Farmers smuggle harvest across border; import bill explodes
    baseWheatImportUSD = 240_000_000;
  }

  // Executed farmland projects permanently shrink the wheat import bill.
  let projectWheatSavingsUSD = 0;
  for (const gov of Object.values(governorates)) {
    const proj = gov.strategicProject;
    if (proj && proj.isExecuted) {
      projectWheatSavingsUSD += proj.wheatImportSavingsUSD ?? 0;
    }
  }

  const netWheatImportUSD = Math.max(
    15_000_000,
    baseWheatImportUSD - tiedAidUSD - projectWheatSavingsUSD
  );

  // Fuel Import Bill governed by Season and Diesel Smuggling Strategy
  const isWinter = state.season === 'H2_WINTER';
  let fuelImportUSD = isWinter ? 160_000_000 : 110_000_000;
  if (directives.dieselSmuggling === 'PERMISSIVE') {
    // 30% fuel siphoned across border into Lebanon/Jordan
    fuelImportUSD += 35_000_000;
  } else if (directives.dieselSmuggling === 'CRACKDOWN') {
    // Border interdiction saves fuel imports
    fuelImportUSD = Math.max(70_000_000, fuelImportUSD - 25_000_000);
  }

  // Grid CapEx is paid in USD; it is not part of the SYP expenditure base.
  // Coalesced: a malformed draft (missing/NaN gridCapExUSD) previously produced
  // NaN capacity, NaN investment spend and — via the operating/investment split
  // at the end of this function — NaN operating spend. Matches the `?? 0` guard
  // the growth-valve capacity code already used.
  const gridCapExUSD = Number.isFinite(directives.gridCapExUSD) ? directives.gridCapExUSD : 0;

  // NOTE: the audit never touches grid capacity. Phase 4 owns that mutation
  // (MW gain, cap, and the power-hour conversion); adding the audit's own
  // procurement figure here double-counted the same CapEx every turn and could
  // push the grid past its 6000 MW ceiling.

  // Sovereign debt service: flat legacy coupon on the recognized $6.1B stock
  // + semiannual interest on each signed loan at its own rate. Service on a
  // loan starts the turn AFTER signing.
  //
  const legacyCouponUSD = legacyDebtCouponUSD(state);
  let signedLoanServiceUSD = 0;
  if (state.foreignLoans) {
    for (const loan of state.foreignLoans) {
      if (loan.isSigned && (loan.signedTurn === undefined || loan.signedTurn < state.turnNumber)) {
        const principal = loan.remainingPrincipalUSD ?? loan.disbursementUSD;
        signedLoanServiceUSD += Math.floor(((principal * loan.interestRatePct) / 100 / 2));
      }
    }
  }
  const debtServiceUSD = legacyCouponUSD + signedLoanServiceUSD;

  // Iranian oil-credit coupon: flat $25M/turn while the side ledger carries a
  // balance (voided permanently by formal repudiation, reschedulable once
  // via the Tehran facility to a lower overridden coupon). The directive
  // check keeps the rehearsal preview identical to the committed turn,
  // where applyFacilityTurn persists the same override before this audit.
  // It must also honour the facility's PC gate: a drafted reschedule that
  // Phase 5 will refuse must not discount the coupon here.
  let iranOilCouponUSD = iranCouponUSD(state);
  const rescheduleDef = getFacilityDef('facility_iran_reschedule');
  const rescheduleWillSign = facilityTurn.acceptedSignatures.includes('facility_iran_reschedule');
  if ((macro.iranOilDebtUSD ?? 0) > 0 && rescheduleDef && rescheduleWillSign) {
    const rescheduleCoupon = rescheduleDef.onSign?.iranCouponUSD;
    if (rescheduleCoupon !== undefined) iranOilCouponUSD = rescheduleCoupon;
  }

  // FX revenue forfeited to active sovereign mortgage concessions. This is the
  // single charge for a mortgaged asset: `turnRevenueLossUSD` is the authored
  // per-turn forfeiture (and the figure the emergency panel advertises). The
  // phosphate/port revenue lines are deliberately NOT reduced as well.
  //
  // A mortgage signed this turn is mortgaged by Phase 2 before the committed
  // audit runs but is still PENDING on the rehearsal clone, so the directive
  // list has to count here too — otherwise the preview omitted the drain while
  // the commit charged it.
  const mortgagesSignedThisTurn = new Set(directives.executedMortgageIds ?? []);
  let mortgageDrainUSD = 0;
  if (state.sovereignMortgages) {
    for (const mort of state.sovereignMortgages) {
      if (mort.isMortgaged || mortgagesSignedThisTurn.has(mort.id)) {
        mortgageDrainUSD += mort.turnRevenueLossUSD;
      }
    }
  }

  // Voluntary early principal repayment (allocated highest-rate-first in the
  // turn manager; recomputed here without mutation so rehearsal previews match).
  // Runs on reserves left over AFTER full loan terminations, and only against
  // loans that survive termination.
  const termination = allocateLoanTermination(state, directives);
  const reservesAfterTermination = Math.max(0, macro.reservesUSD - termination.totalPaidUSD);
  let totalRemainingPrincipalUSD = 0;
  if (state.foreignLoans) {
    for (const loan of state.foreignLoans) {
      if (loan.isSigned && termination.paidByLoan[loan.id] === undefined) {
        totalRemainingPrincipalUSD += loan.remainingPrincipalUSD ?? loan.disbursementUSD;
      }
    }
  }
  const debtRepaymentPaidUSD = Math.max(
    0,
    Math.min(directives.extraDebtRepaymentUSD ?? 0, reservesAfterTermination, totalRemainingPrincipalUSD)
  );

  // Provincial Strategic Projects: billed from what Phase 4 executed. A project
  // rejected for lack of political capital or funding is neither applied nor
  // charged.
  const provincialProjectsCostUSD = execution.provincial.projectCostUSD;
  const provincialProjectsCostSYP = execution.provincial.projectCostSYP;

  // Emergency food/fuel import surge: populist market-flooding paid in hard currency
  const importSurgeUSD = execution.patronage.importSurge ? IMPORT_SURGE_COST_USD : 0;

  // UNDOF liaison mission (Quneitra dossier): $8M/turn observer presence
  const liaisonMissionUSD = directives.golanBorderStance === 'UN_LIAISON' ? 8_000_000 : 0;

  const projectIds = execution.provincial.projectIds.join('|');
  // Report the full expense but only debit the uncovered project amount
  // from free reserves. The restricted cost is posted at execution.
  const expendedUSD = grantCoverUSD + postTotal(journal, 'reservesUSD', -1, [
    ['agreements', agreements.feeUSD, true, directives.partner],
    ...contract.actions.map(item => ['development', item.costUSD, false, item.id] as ['development', number, boolean, string]),
    ...contract.items.map(item => ['development', item.costUSD, false, contractKey(item.order)] as ['development', number, boolean, string]),
    ['materials', production.importedUSD, true, 'importMaterials'],
    ['machinery', production.upkeepUSD, true, 'maintainAssets'],
    ['wheat', netWheatImportUSD, true, 'wheatProcurement'], ['fuel', fuelImportUSD, true, 'dieselSmuggling'],
    ['grid', gridCapExUSD, true, 'gridCapExUSD'], ['coupon', legacyCouponUSD, true],
    ['interest', signedLoanServiceUSD, true], ['oilInterest', iranOilCouponUSD, true],
    ['mortgageCost', mortgageDrainUSD, true], ['buyback', termination.totalPaidUSD, false, termination.terminatedIds.join('|')],
    ['principal', debtRepaymentPaidUSD, false, 'extraDebtRepaymentUSD'],
    ...execution.provincial.clearances.map(({id, quote}): ['clearance', number, boolean, string] =>
      ['clearance', quote.costUSD, false, id]),
    ...execution.provincial.powerIds.map((id): ['power', number, boolean, string] =>
      ['power', LOCAL_GRID.costUSD, false, id]),
    ['experts', execution.patronage.brainGain ? 20_000_000 : 0, true, 'expatriateBrainGainIncentive'],
    ['imports', importSurgeUSD, false, 'importSurge'], ['liaison', liaisonMissionUSD, true, 'golanBorderStance'],
    ['auction', directives.dollarAuctionUSD ?? 0, false, 'dollarAuctionUSD'],
    ['projects', provincialProjectsCostUSD - grantCoverUSD, false, projectIds],
  ]);

  const netUSDDelta = discretionaryWithFacilitiesUSD - expendedUSD;

  // ---------------------------------------------------------
  // 4. DOMESTIC CURRENCY INFLOWS (SYP)
  // ---------------------------------------------------------
  // Corporate Profit Tax (adjusted by player statutory rate slider 15% - 30%, baseline 22%)
  const corpRate = (directives.corporateTaxRate ?? 22) / 22;
  const corporateTaxSYP = Math.round(24_000_000_000 * corpRate * complianceRate);

  // Telecom Airtime Excise (adjusted by player excise slider 10% - 25%, baseline 15%)
  const telecomRate = (directives.telecomExciseRate ?? 15) / 15;
  const telecomExciseSYP = Math.round(16_500_000_000 * telecomRate);

  // Fuel Surcharge
  const fuelSurchargeSYP = 10_500_000_000;

  // Utility Bills
  const utilityBillsSYP = Math.round(11_000_000_000 * (macro.dailyPowerHours / 12) * complianceRate * (1 - (macro.energy?.commercialLoss ?? 0)));

  // Central Bank Dollar Auction. The SYP collected at the auction never reaches
  // the treasury — it is withdrawn from the money supply (see
  // computeAuctionAbsorbedSYP). Only the *sterilized* share is a real M2
  // reduction, so that is what this receipt reports; it previously reported the
  // full gross collection, overstating the destruction by 2.5x-3.3x.
  const auctionAbsorbedSYP = computeAuctionAbsorbedSYP(
    directives.dollarAuctionUSD ?? 0,
    macro.parallelRateSYP
  );

  // Growth valve: productive capacity scales the domestic revenue base.
  // Multiplier is zero at the starting baseline (20) by tuning design.
  const capacityPct = macro.productiveCapacityPct ?? GROWTH_TUNING.capacityBaseline;
  const capacityMult =
    1 + Math.max(0, capacityPct - GROWTH_TUNING.capacityBaseline) * GROWTH_TUNING.capacityRate;
  const capacityRevenueBonusSYP = Math.round(
    (corporateTaxSYP + telecomExciseSYP + fuelSurchargeSYP + utilityBillsSYP + recurringSOEProfitSYP) *
      (capacityMult - 1)
  );

  // Executed strategic projects pay recurring SYP revenue from this turn on.
  // A project in the execution plan counts too: the committed audit runs after
  // Phase 4 flips `isExecuted`, while the preview audits it un-mutated. Without
  // this the preview charged the project cost but omitted its first yield.
  const projectsExecutingThisTurn = new Set(execution.provincial.projectIds);
  let projectRevenueSYP = 0;
  for (const gov of Object.values(governorates)) {
    const proj = gov.strategicProject;
    if (proj && (proj.isExecuted || projectsExecutingThisTurn.has(proj.id))) {
      projectRevenueSYP += proj.recurringRevenueSYPPerTurn ?? 0;
    }
  }
  const grossCapturedSYP = postTotal(journal, 'treasurySYP', 1, [
    ['taxes', additionalTax(state, directives), true, 'taxes'],
    ['corporate', corporateTaxSYP, true, 'corporateTaxRate'], ['telecom', telecomExciseSYP, true, 'telecomExciseRate'],
    ['surcharge', fuelSurchargeSYP, true], ['utilities', utilityBillsSYP, true],
    ['dividends', recurringSOEProfitSYP, true], ['productivity', capacityRevenueBonusSYP, true],
    ['projectIncome', projectRevenueSYP, true], ['assets', oligarchCashInflowSYP, false, 'oligarchDecisions'],
    ['land', monetize ? 8_000_000_000 : 0, true, 'propertyRestitution'],
  ]);

  // ---------------------------------------------------------
  // 5. DOMESTIC CURRENCY EXPENDITURES (SYP)
  // ---------------------------------------------------------
  // The headcount here already includes any nationalisations.
  const currentWage = macro.civilServiceWageSYP;
  const allocation = staffingQuote(state, directives.workforceStrategy, currentWage);
  const { monthlySYP, costSYP: civilPayrollSYP } = fundedPayroll(currentWage, directives.wageBumpPercent,
    allocation.paid, state.economy?.realGDPUSD, macro.parallelRateSYP, macro.treasurySYP);
  const staffing = monthlySYP === currentWage ? allocation : staffingQuote(state, directives.workforceStrategy, monthlySYP);
  state.workforce = staffing.workforce;
  macro.civilServiceHeadcount = staffing.paid;
  macro.civilServiceWageSYP = monthlySYP;

  const militaryPayrollSYP = 28_000_000_000;

  // Food Subsidies
  let subsidyCostSYP = 18_000_000_000;
  if (directives.foodSubsidyLevel === 'GENEROUS') subsidyCostSYP = 26_000_000_000;
  if (directives.foodSubsidyLevel === 'AUSTERE') subsidyCostSYP = 9_000_000_000;

  // Ministry operational budgets
  let totalMinistryOpExSYP = 0;
  for (const m of Object.values(ministries)) {
    totalMinistryOpExSYP += m.allocatedBudgetSYP + (m.isOpposition ? oppositionPremiumSYP(m.allocatedBudgetSYP) : 0);
  }

  // Expatriate Brain Gain Contracts
  const brainGainCostSYP = execution.patronage.brainGain ? 3_500_000_000 : 0;

  // Populist patronage: one-shot grant + recurring charity fund, both SYP-funded
  const populistGrantSYP = execution.patronage.populistGrant ? POPULIST_GRANT_COST_SYP : 0;
  const charityFundSYP = execution.patronage.charityFund ? CHARITY_FUND_COST_SYP : 0;

  const golanDrainSYP = directives.golanBorderStance === 'DEPLOY_ARMOR' ? 9_000_000_000 : 0;

  // Overdraft interest: an overdrawn opening treasury pays 5%/turn on the
  // negative balance. The overdraft stays legal (no forced printing), but the
  // hole now digs itself deeper instead of sitting free.
  const overdraftInterestSYP = overdraftInterest(macro.treasurySYP);

  const operatingExpendedSYP = postTotal(journal, 'treasurySYP', -1, [
    ['inspection', quoteFoodInspection(state, directives.foodInspection)?.costSYP ?? 0, false, directives.foodInspection?.province],
    ['staffing', staffing.workforce.programSYP, false, 'workforceStrategy'],
    ['salaries', civilPayrollSYP, true, 'wageBumpPercent'], ['military', militaryPayrollSYP, true],
    ['subsidy', subsidyCostSYP, true, 'foodSubsidyLevel'], ['administration', totalMinistryOpExSYP, true],
    ['border', golanDrainSYP, true, 'golanBorderStance'], ['overdraftInterest', overdraftInterestSYP, true],
    ['experts', brainGainCostSYP, true, 'expatriateBrainGainIncentive'],
    ['allowance', populistGrantSYP, false, 'populistGrant'], ['charity', charityFundSYP, true, 'charityFundActive'],
  ]);
  const investmentExpendedSYP = postTotal(journal, 'treasurySYP', -1, [
    ...contract.items.map(item => ['development', item.costSYP, false, contractKey(item.order)] as ['development', number, boolean, string]),
    ...execution.provincial.clearances.map(({id, quote}): ['clearance', number, boolean, string] =>
      ['clearance', quote.costSYP, false, id]),
    ...execution.provincial.powerIds.map((id): ['power', number, boolean, string] =>
      ['power', LOCAL_GRID.costSYP, false, id]),
    ['procurement', wheatDomesticProcurementSYP, true, 'wheatProcurement'],
    ['projects', provincialProjectsCostSYP, false, projectIds],
  ]);
  const expendedSYP = operatingExpendedSYP + investmentExpendedSYP;

  // Seigniorage & Domestic Fiscal Balance (SYP)
  // Unfunded domestic spending draws down the public treasury directly into an overdraft / deficit.
  const rawSYPDeficit = expendedSYP - grossCapturedSYP;
  const seignioragePrintedSYP = directives.moneyPrintingSYP ?? 0;

  journal?.post('treasurySYP', 'printing', seignioragePrintedSYP, false, 'moneyPrintingSYP');
  const netSYPDelta = grossCapturedSYP + seignioragePrintedSYP - expendedSYP;

  // Runway in turns (sibling of the month-based runway below, for the treasury card).
  // Both runway metrics measure the balance the state will actually hold AFTER
  // this turn's netUSDDelta is applied (turn-manager applies the delta once the
  // audit returns), so they must read reserves + netUSDDelta, not the opening
  // balance — otherwise the tier is derived from a figure the player never sees
  // and a near-insolvent turn reports STABLE.
  const reservesAfterTurnUSD = Math.max(0, macro.reservesUSD + netUSDDelta);

  let runwayTurnsEstimate = 99;
  if (netUSDDelta < 0) {
    const drainPerTurn = Math.abs(netUSDDelta);
    if (drainPerTurn > 0) {
      runwayTurnsEstimate = Math.max(0, Math.min(99, Math.floor(reservesAfterTurnUSD / drainPerTurn)));
    } else {
      runwayTurnsEstimate = 0;
    }
  }

  const interestBurdenPct =
    grossCapturedSYP > 0 ? Number(((overdraftInterestSYP / grossCapturedSYP) * 100).toFixed(1)) : 0;

  // ---------------------------------------------------------
  // 6. FISCAL RUNWAY CALCULATION (in months)
  // ---------------------------------------------------------
  let runwayMonths = 99;
  if (netUSDDelta < 0) {
    const drainPerTurn = Math.abs(netUSDDelta);
    const turnsRemaining = reservesAfterTurnUSD / drainPerTurn;
    // Capped at 99 like its siblings; without the cap a shallow drain rendered
    // an absurd month count straight into the projected-turn summary.
    runwayMonths = Math.max(0.1, Math.min(99, Number((turnsRemaining * 6).toFixed(1))));
  }

  let runwayAlertTier: 'STABLE' | 'WARNING' | 'CRITICAL' = 'STABLE';
  if (runwayMonths <= 3.0) {
    runwayAlertTier = 'CRITICAL';
  } else if (runwayMonths <= 6.0) {
    runwayAlertTier = 'WARNING';
  }

  return {
    tradeSettlement: agreements.settlement,
    compliance: {
      base: baseCompliance, power: powerFactor, competence: competenceFactor,
      corruption: -corruptionDrag, unrest: -unrestDrag,
      integration: macro.militiaAbsorptionBonus ?? 0, applied: complianceRate,
    },
    grossCapturedUSD,
    discretionaryCapturedUSD,
    expendedUSD,
    netUSDDelta,
    runwayMonths,
    runwayAlertTier,
    grossCapturedSYP,
    expendedSYP,
    netSYPDelta,
    seignioragePrintedSYP,
    debtServiceUSD,
    iranOilCouponUSD,
    mortgageDrainUSD,
    debtRepaymentPaidUSD,
    auctionAbsorbedSYP,
    overdraftInterestSYP,
    operatingExpendedSYP,
    investmentExpendedSYP,
    runwayTurnsEstimate,
    capacityRevenueBonusSYP,
    projectRevenueSYP,
    facilityInflowUSD: facilityTurn.inflowUSD,
    facilityLinesAr: facilityTurn.linesAr,
    interestBurdenPct,
  };
}

/**
 * Restates a COMMITTED receipt so `netUSDDelta` is the real change in reserves
 * for the turn (closing − opening), and recomputes the runways from it.
 *
 * The audit only ever sees the flows it books itself, so cash credited before it
 * runs — loan disbursements, mortgage injections, oligarch settlements — was
 * missing from the receipt while it was present in the balance. The rehearsal
 * preview audits an un-mutated clone where those flows ARE booked, so restating
 * the committed receipt also brings the two paths into agreement.
 *
 * Called after every reserve mutation of the turn has landed; it only reports.
 */
export function restateAuditReservesDelta(
  audit: RevenueAudit,
  openingReservesUSD: number,
  closingReservesUSD: number
): void {
  const delta = closingReservesUSD - openingReservesUSD;
  audit.netUSDDelta = delta;

  const reservesAfterTurnUSD = Math.max(0, closingReservesUSD);
  let runwayTurnsEstimate = 99;
  let runwayMonths = 99;
  if (delta < 0) {
    const drainPerTurn = Math.abs(delta);
    if (drainPerTurn > 0) {
      runwayTurnsEstimate = Math.max(
        0,
        Math.min(99, Math.floor(reservesAfterTurnUSD / drainPerTurn))
      );
      runwayMonths = Math.max(
        0.1,
        Math.min(99, Number(((reservesAfterTurnUSD / drainPerTurn) * 6).toFixed(1)))
      );
    } else {
      runwayTurnsEstimate = 0;
      runwayMonths = 0.1;
    }
  }

  audit.runwayTurnsEstimate = runwayTurnsEstimate;
  audit.runwayMonths = runwayMonths;
  audit.runwayAlertTier = runwayMonths <= 3.0 ? 'CRITICAL' : runwayMonths <= 6.0 ? 'WARNING' : 'STABLE';
}
