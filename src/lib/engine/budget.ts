import { payroll } from './payroll';
import { canAffordDirectiveCost } from './currency';
import { reviewCorruption, updateRelations, type TradeSettlement } from './policy';
import { quoteContracts, quoteConstructionActions, withContracts } from './development';
import { localIds } from './local-orders';
import { quoteFoodInspection } from './food-safety';
import { LOCAL_GRID } from './energy';
import { SOUTHERN_TERMS } from './southern-accord';
import { quoteDemining } from './spatial';
import type { GameState, TurnDirectives } from './types';
import {
  POPULIST_GRANT_COST_SYP, CHARITY_FUND_COST_SYP, IMPORT_SURGE_COST_USD,
  allocateLoanTermination, resolvePoliticalPlan, resolvePatronageExecution,
} from './revenues';
import { computeFacilityTurn, getFacilityDef } from './facilities';
import { FINANCING_COST, acceptedLoans, loanRestriction, requestedLoans } from './financing';
import { BASELINE_MACRO } from './constants';

export interface TurnBudget {
  tradeSettlement: TradeSettlement;
  political: ReturnType<typeof resolvePoliticalPlan>;
  loanIds: string[];
  facilityIds: string[];
  termination: ReturnType<typeof allocateLoanTermination>;
  blockingReasons: string[];
  overBudget: boolean;
  constructionCoverUSD: number;
  constructionCovered: boolean;
  constructionFunded: boolean;
  bidCorruption: number;
  repaymentUSD: number;
  initialPC: number;
  initialUSD: number;
  initialSYP: number;

  committedPC: number;
  committedUSD: number;
  committedSYP: number;

  remainingPC: number;
  /** Signed: negative means the draft over-commits reserves (over-budget). */
  remainingUSD: number;
  remainingSYP: number;

  /** Seigniorage the player plans to print this turn (financing, not spending). */
  financingSYP: number;

  /** Largest voluntary early repayment the engine can actually pay this turn. */
  maxDebtRepaymentUSD: number;
  /** Ring-fenced grant dollars still available for further project USD costs. */
  grantAvailableUSD: number;

  usdNeededToCoverSYP: (costSYP: number) => number;
  canAffordWithFxCoverage: (costUSD: number, costSYP: number) => boolean;
  isCoveredByFX: (costUSD: number, costSYP: number) => boolean;
}

export function calculateTurnBudget(gameState: GameState, draft: TurnDirectives): TurnBudget {
  const initialPC = gameState.macro.politicalCapital;
  const initialSYP = gameState.macro.treasurySYP;

  const political = resolvePoliticalPlan(gameState, draft);
  const blockingReasons: string[] = [];
  if (draft.activePoliticalActions?.includes('SMUGGLING_BORDER_SWEEP') &&
      !political.acceptedActions.includes('SMUGGLING_BORDER_SWEEP')) {
    blockingReasons.push('لا تكفي النقاط لتنفيذ حملة ضبط الحدود. ألغِ الحملة أو وفّر رصيداً سياسياً.');
  }
  // Foreign loans are signed before project costs and facility signatures.
  // Buyback rewards arrive after all of these approvals.
  const snapshot = { ...gameState, macro: { ...gameState.macro, politicalCapital: political.pc } };
  const loans = acceptedLoans(snapshot, draft);
  const loanIds = loans.map(l => l.id);
  const requests = requestedLoans(snapshot, draft);
  for (const id of new Set(draft.signedLoanIds ?? [])) {
    if (!loanIds.includes(id)) {
      blockingReasons.push(loanRestriction(gameState, draft, id) ||
        'تعذّر توقيع قرض خارجي. لا يُحتسب رصيد فسخ القروض إلا بعد التوقيع.');
    }
  }
  let committedPC = initialPC - political.requestedBalance + requests.reduce((n, l) => n + l.politicalCapitalCost, 0);
  let cashUSD = gameState.macro.reservesUSD + loans.reduce((n, l) => n + l.disbursementUSD, 0);
  if (political.acceptedActions.includes('SMUGGLING_BORDER_SWEEP')) cashUSD += 15_000_000;
  const mortgages = (gameState.sovereignMortgages ?? []).filter(m => !m.isMortgaged && draft.executedMortgageIds?.includes(m.id));
  for (const mortgage of mortgages) cashUSD += mortgage.immediateCashUSD;
  snapshot.macro.sovereignLeverage = Math.max(0, (gameState.macro.sovereignLeverage ?? 65)
    - loans.length * FINANCING_COST.loanLeverage - mortgages.length * FINANCING_COST.mortgageLeverage
    - (political.acceptedActions.includes('REPUDIATE_PARIS') ? FINANCING_COST.parisLeverage : 0));
  snapshot.macro.reservesUSD = cashUSD;
  const termination = allocateLoanTermination(snapshot, draft);
  if (draft.terminatedLoanIds?.some(id => !termination.terminatedIds.includes(id))) {
    blockingReasons.push('الاحتياطي عند الفسخ لا يكفي لشراء كامل أصل القرض.');
  }
  let grantAvailableUSD = gameState.macro.grantBucketUSD ?? 0;
  let committedUSD = 0;
  let committedSYP = 0;

  // 1. Provincial Projects (ring-fenced grant dollars pay the USD leg first)
  for (const projId of new Set(draft.provincialProjects ?? [])) {
    for (const gov of Object.values(gameState.governorates)) {
      if (gov.strategicProject?.id === projId && !gov.strategicProject.isExecuted) {
        committedPC += gov.strategicProject.costPoliticalCapital;
        const grantCover = Math.min(grantAvailableUSD, gov.strategicProject.costUSD);
        grantAvailableUSD -= grantCover;
        committedUSD += gov.strategicProject.costUSD - grantCover;
        committedSYP += gov.strategicProject.costSYP;
        break;
      }
    }
  }

  for (const id of localIds(draft, 'demining')) {
    if (!Object.hasOwn(gameState.governorates, id)) continue;
    const quote = quoteDemining(gameState.governorates[id], draft.provincialProjects);
    committedUSD += quote.costUSD;
    committedSYP += quote.costSYP;
  }
  for (const id of localIds(draft, 'power')) {
    if (!Object.hasOwn(gameState.governorates, id)) continue;
    committedUSD += LOCAL_GRID.costUSD;
    committedSYP += LOCAL_GRID.costSYP;
  }
  const regionalSYP = committedSYP;
  const inspection = quoteFoodInspection(gameState, draft.foodInspection);
  if (draft.foodInspection && !inspection) blockingReasons.push('تعذّر تنفيذ جولة الرقابة. راجع المنشأة والإجراء.');
  committedSYP += inspection?.costSYP ?? 0;
  const works = quoteConstructionActions(gameState, draft);
  const worksUSD = works?.costUSD ?? 0;
  if (!works || (worksUSD > 0 && worksUSD > cashUSD)) blockingReasons.push('راجع إجراءات المشاريع الجارية والسيولة المتاحة قبل إقفال الدور.');
  committedUSD += worksUSD;

  if (draft.southernPolicy === 'HISTORIC_ACCORD') committedPC += SOUTHERN_TERMS.upkeepPC;

  // Reserve the requested projects' PC before accepting a new tranche as
  // backing. Ring-fenced tranches are not available until the following turn.
  snapshot.macro.politicalCapital = initialPC - committedPC;
  if (political.acceptedActions.includes('ANTI_CORRUPTION_COMMISSION'))
    snapshot.macro.systemicCorruption = Math.max(0, snapshot.macro.systemicCorruption - 8);
  if (political.acceptedActions.includes('SMUGGLING_BORDER_SWEEP'))
    snapshot.macro.systemicCorruption = Math.max(0, snapshot.macro.systemicCorruption - 4);
  for (const a of political.oligarch) {
    if (a.action === 'NATIONALIZE_SOE') snapshot.macro.systemicCorruption = Math.min(100, snapshot.macro.systemicCorruption + 5);
  }
  const facilities = computeFacilityTurn(snapshot, draft);
  const facilityIds = facilities.acceptedSignatures;
  for (const id of facilityIds) committedPC += getFacilityDef(id)!.politicalCapitalCost;
  blockingReasons.push(...facilities.rejected);
  const assetUSD = political.oligarch.reduce((n, a) => n + a.settlementUSD + a.liquidationUSD, 0);
  const initialUSD = cashUSD + assetUSD + facilities.inflowUSD - facilities.ringFencedUSD;

  if (draft.expatriateBrainGainIncentive) {
    committedUSD += 20_000_000;
    committedSYP += 3_500_000_000;
    if (!resolvePatronageExecution(snapshot, draft).brainGain) blockingReasons.push('لا تكفي السيولة لاستقطاب الخبرات قبل تسوية التسهيلات والأصول.');
  }
  if (draft.populistGrant) committedSYP += POPULIST_GRANT_COST_SYP;
  if (draft.charityFundActive) committedSYP += CHARITY_FUND_COST_SYP;
  if (draft.importSurge) committedUSD += IMPORT_SURGE_COST_USD;
  if ((draft.populistGrant && !political.patronage.populistGrant) ||
      (draft.charityFundActive && !political.patronage.charityFund) ||
      (draft.importSurge && !political.patronage.importSurge))
    blockingReasons.push('تتطلب المنح وبرامج الدعم سيولة متاحة في بداية الدور.');
  committedUSD += termination.totalPaidUSD;

  // 8. Grid CapEx
  committedUSD += draft.gridCapExUSD || 0;

  // 8b. UNDOF liaison mission
  if (draft.golanBorderStance === 'UN_LIAISON') {
    committedUSD += 8_000_000;
  }

  // 8c. Golan armored deployment (audit's golanDrainSYP)
  if (draft.golanBorderStance === 'DEPLOY_ARMOR') {
    committedSYP += 9_000_000_000;
  }

  // The quotation may only mutate the cloned foreign-relations ledger.
  snapshot.relations = structuredClone(gameState.relations);
  const { feeUSD, settlement: tradeSettlement } = updateRelations(snapshot, draft);
  committedUSD += feeUSD;
  const contract = quoteContracts(gameState, draft);
  const constructionCoverUSD = Math.max(0, (contract?.costSYP ?? 0) - Math.max(0, initialSYP - committedSYP)) /
    Math.max(1, gameState.macro.parallelRateSYP);
  committedUSD += contract?.costUSD ?? 0;
  committedSYP += contract?.costSYP ?? 0;
  // 9. Central Bank Dollar Auction
  committedUSD += draft.dollarAuctionUSD || 0;

  // 9b. Voluntary early debt repayment. The engine pays it from reserves left
  // after terminations and other outlays, so clamp the commitment to the same
  // envelope; the panel reads maxDebtRepaymentUSD back for its slider.
  const signedPrincipalUSD = (gameState.foreignLoans ?? [])
    .filter((l) => l.isSigned && !termination.terminatedIds.includes(l.id))
    .reduce((sum, l) => sum + (l.remainingPrincipalUSD ?? l.disbursementUSD), 0);
  const maxDebtRepaymentUSD = Math.max(
    0,
    Math.min(signedPrincipalUSD, initialUSD - committedUSD, cashUSD - termination.totalPaidUSD)
  );
  const repaymentUSD = Math.min(Math.max(0, draft.extraDebtRepaymentUSD ?? 0), maxDebtRepaymentUSD);
  committedUSD += repaymentUSD;

  // Kept signed for validation (over-budget must be detectable); only the
  // display layer clamps these to zero.
  //
  // Money printing is FINANCING, not spending: the engine credits it to the
  // treasury in the same audit (`netSYPDelta = captured + printed - expended`),
  // so it reduces the projected SYP shortfall shown in the envelope. It never
  // enters `committedSYP` (that would double-count it as an outlay) and it
  // cannot relax the PC/USD over-budget guard.
  //
  // Affordability is different: Phase 0/1 resolve project, demining, power and
  // patronage commitments against the OPENING treasury (`canAffordDirectiveCost`)
  // before the audit ever credits the print. `usdNeededToCoverSYP` must keep
  // mirroring that gate, or the UI would promise a project the commit rejects;
  // hence it reads `unfundedSYP`, not `remainingSYP`.
  const financingSYP = Math.max(0, draft.moneyPrintingSYP ?? 0);

  const remainingPC = Math.min(200, initialPC - committedPC);
  const remainingUSD = initialUSD - committedUSD;
  const remainingSYP = initialSYP + financingSYP - committedSYP;
  const unfundedSYP = initialSYP - committedSYP;

  const parallelRate = Math.max(
    1,
    gameState.macro.parallelRateSYP || BASELINE_MACRO.parallelRateSYP
  );

  // Reserve backing once across all provinces. It is not a currency purchase.
  const regionalCoverUSD = Math.max(0, regionalSYP - Math.max(0, initialSYP)) / parallelRate;
  if (regionalCoverUSD > 0 && remainingUSD < regionalCoverUSD)
    blockingReasons.push('لا يكفي الغطاء بالقطع الأجنبي لكل طلبات المحافظات. أجّل طلباً من قائمة المشاريع.');
  const usdNeededToCoverSYP = (costSYP: number): number => {
    // Mirrors canAffordDirectiveCost: only the new cost needs FX backing,
    // not the accumulated overdraft — and not the planned print, which lands
    // after the commitment gate.
    const sypShortfall = Math.max(0, costSYP - Math.max(0, unfundedSYP));
    return sypShortfall / parallelRate;
  };

  const canAffordWithFxCoverage = (costUSD: number, costSYP: number): boolean => {
    const extraUSD = usdNeededToCoverSYP(costSYP);
    return remainingUSD >= (costUSD + extraUSD + regionalCoverUSD + constructionCoverUSD);
  };

  const isCoveredByFX = (costUSD: number, costSYP: number): boolean => {
    return costSYP > remainingSYP && canAffordWithFxCoverage(costUSD, costSYP);
  };

  // Backing for the SYP invoice is required after every other commitment.
  // Starting the contract also requires cash on hand before audit credits land.
  const constructionCovered = !draft.construction || (!!contract && remainingUSD >= constructionCoverUSD + regionalCoverUSD);
  const constructionFunded = constructionCovered && !!contract && canAffordDirectiveCost(
    cashUSD - worksUSD, initialSYP, contract.costUSD, contract.costSYP, parallelRate);
  let bidCorruption = 0;
  if (contract) {
    snapshot.macro.civilServiceWageSYP = payroll(gameState.macro.civilServiceWageSYP, draft.wageBumpPercent, 1).monthlySYP;
    snapshot.enactedDecrees = [...(gameState.enactedDecrees ?? []), ...political.acceptedActions];
    bidCorruption = reviewCorruption(snapshot, draft) - reviewCorruption(snapshot, withContracts(draft, []));
  }
  if (!constructionCovered) {
    blockingReasons.push(`العقد يحتاج إلى غطاء بقيمة $${((constructionCoverUSD + regionalCoverUSD) / 1e6).toFixed(2)}M لعجز الليرة بعد حجز المدفوعات بالدولار. يبقى العجز على الخزينة.`);
  }

  return {
    political, loanIds, facilityIds, termination, repaymentUSD, tradeSettlement,
    constructionCoverUSD, constructionCovered, constructionFunded, bidCorruption, blockingReasons,
    overBudget: remainingPC < 0 || remainingUSD < 0 || blockingReasons.length > 0,
    initialPC,
    initialUSD,
    initialSYP,
    committedPC,
    committedUSD,
    committedSYP,
    remainingPC,
    remainingUSD,
    remainingSYP,
    financingSYP,
    maxDebtRepaymentUSD,
    grantAvailableUSD,
    usdNeededToCoverSYP,
    canAffordWithFxCoverage,
    isCoveredByFX,
  };
}
