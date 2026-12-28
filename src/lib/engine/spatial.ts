import { cappedImprovement } from './southern-accord';
import { BASELINE_COMMISSIONS, BASELINE_GOVERNORATES } from './constants';
import { capitalStockUSD, remainingDamageUSD, quoteRepair } from './provincial-capital';
import type { GameState, DeminingQuote, GovernorateNode, UnrestTier, TurnDirectives, MigrationFlow, MigrationSummary } from './types';

/**
 * Computes the Provincial Riot Risk Index (PRRI) for a governorate.
 */
export function calculateProvincialPRRI(
  node: GovernorateNode,
  realWageUSD: number,
  foodBasketUSD: number
): number {
  const wageRatio = foodBasketUSD > 0 ? (foodBasketUSD / Math.max(10, realWageUSD)) : 1.0;
  const wageFactor = Math.min(100, wageRatio * 15) * 0.35;
  const blackoutFactor = (node.dailyBlackoutHours / 24) * 20.0;
  const damageRatio = capitalStockUSD(node) > 0 ? (remainingDamageUSD(node) / capitalStockUSD(node)) : 0.5;
  const damageFactor = damageRatio * 15.0;
  const sectarianFactor = (node.sectarianAnxiety / 100) * 15.0;
  const securityDampener = (node.securityEfficacy / 100) * 25.0;

  const rawPRRI = wageFactor + blackoutFactor + damageFactor + sectarianFactor - securityDampener;
  return Math.round(Math.max(5, Math.min(100, rawPRRI)));
}

/**
 * Determines the unrest status tier based on PRRI score.
 */
export function getUnrestTier(prri: number): UnrestTier {
  if (prri < 40) return 'CALM';
  if (prri < 65) return 'TENSE';
  if (prri < 85) return 'RIOT';
  return 'REVOLT';
}

/**
 * Evaluates spatial contagion across connected highways when any node is in REVOLT.
 */
export function applySpatialContagion(governorates: Record<string, GovernorateNode>): void {
  const revoltingIds = Object.values(governorates)
    .filter((g) => g.tier === 'REVOLT')
    .map((g) => g.id);

  if (revoltingIds.length === 0) return;

  for (const sourceId of revoltingIds) {
    const sourceNode = governorates[sourceId];
    for (const targetId of sourceNode.connectedGovernorateIds) {
      const targetNode = governorates[targetId];
      if (targetNode && targetNode.tier !== 'REVOLT') {
        const contagionDelta = Math.round((sourceNode.prri * 0.10));
        targetNode.prri = Math.min(100, targetNode.prri + contagionDelta);
        targetNode.tier = getUnrestTier(targetNode.prri);
      }
    }
  }
}

/**
 * Updates Southern Front parameters (As-Suwayda & Daraa) based on policy directives.
 */
export function updateSouthernFront(
  governorates: Record<string, GovernorateNode>,
  directives: TurnDirectives
): void {
  const suwayda = governorates['as_suwayda'];
  const daraa = governorates['daraa'];

  if (suwayda) {
    let sii = suwayda.suwaydaIntegrationIndex ?? 8;
    let ssp = suwayda.suwaydaSecessionProb ?? 24;
    let tri = suwayda.tribalRageIndex ?? 74;

    switch (directives.southernPolicy) {
      case 'HISTORIC_ACCORD':
        sii = Math.min(100, sii + 18);
        ssp = Math.max(0, ssp - 15);
        tri = Math.max(0, tri - 25);
        suwayda.prri = Math.max(10, suwayda.prri - 8);
        break;
      case 'UNCONDITIONAL_AID':
        sii = cappedImprovement(sii, 3, 55);
        ssp = Math.max(0, ssp - 10);
        tri = Math.min(100, tri + 20);
        break;
      case 'BLOCKADE':
        // Ratchet: one blockade halves accumulated integration gains back
        // toward the base (8) — the accord must be rebuilt, not resumed.
        sii = Math.max(8, Math.floor(sii / 2));
        ssp = Math.min(100, ssp + 30);
        tri = Math.max(0, tri - 15);
        suwayda.prri = Math.min(100, suwayda.prri + 25);
        break;
      case 'LOCAL_VOUCHERS':
        sii = cappedImprovement(sii, 4, 65);
        ssp = Math.max(0, ssp - 5);
        tri = Math.max(0, tri - 2);
        break;
    }

    suwayda.suwaydaIntegrationIndex = sii;
    suwayda.suwaydaSecessionProb = ssp;
    suwayda.tribalRageIndex = tri;
    suwayda.tier = getUnrestTier(suwayda.prri);
  }

  if (daraa) {
    let gti = daraa.golanTensionIndex ?? 45;
    let ddi = daraa.daraaDefianceIndex ?? 54;
    let nrc = daraa.nassibRevenueCapturePct ?? 32;

    switch (directives.golanBorderStance) {
      case 'RESTRAINT':
        gti = Math.min(gti, Math.max(15, gti - 15));
        ddi = Math.min(100, ddi + 18);
        daraa.prri = Math.min(100, daraa.prri + 10);
        break;
      case 'DEPLOY_ARMOR':
        gti = Math.min(100, gti + 25);
        ddi = Math.max(10, ddi - 20);
        daraa.prri = Math.max(15, daraa.prri - 8);
        break;
      case 'LOCAL_GENDARMERIE':
        gti = Math.min(100, gti + 5);
        ddi = Math.max(10, ddi - 8);
        nrc = cappedImprovement(nrc, 5, 80);
        break;
      case 'UN_LIAISON':
        // UNDOF liaison office (Quneitra dossier only): quiet de-escalation
        // with no defiance movement — money buys calm, not control.
        gti = Math.min(gti, Math.max(10, gti - 10));
        break;
    }

    daraa.golanTensionIndex = gti;
    if (governorates['quneitra']) {
      governorates['quneitra'].golanTensionIndex = gti;
    }
    // Theater coupling: the southern strategy bleeds across the border.
    // Accord diplomacy cools the frontier; blockade mobilization heats it.
    if (directives.southernPolicy === 'HISTORIC_ACCORD') {
      const cooled = Math.min(gti, Math.max(15, gti - 5));
      daraa.golanTensionIndex = cooled;
      if (governorates['quneitra']) {
        governorates['quneitra'].golanTensionIndex = cooled;
      }
    } else if (directives.southernPolicy === 'BLOCKADE') {
      const heated = Math.min(100, gti + 10);
      daraa.golanTensionIndex = heated;
      if (governorates['quneitra']) {
        governorates['quneitra'].golanTensionIndex = heated;
      }
    }
    daraa.daraaDefianceIndex = ddi;
    daraa.nassibRevenueCapturePct = nrc;
    daraa.tier = getUnrestTier(daraa.prri);
  }
}

/** The single provincial budget slot is priced after any local strategic
 * project. The project already pays for its own reduction and service gain. */
export function quoteDemining(gov: GovernorateNode, projectIds: string[] = []): DeminingQuote {
  const project = gov.strategicProject;
  const included = project && !project.isExecuted && projectIds.includes(project.id);
  const openingPct = Math.max(0, gov.mineSaturationPct - (included ? project.mineClearancePct : 0));
  const recovery = included ? quoteRepair(gov, project.damageRepairedUSD).recovery : gov.reconstructionScore;
  const clearedPercent = Math.min(8, openingPct);
  const prri = Math.max(0, gov.prri + (included ? project.prriDelta : 0));
  return {
    openingPct,
    clearedPercent,
    remainingPct: openingPct - clearedPercent,
    costUSD: Math.round(2_500_000 * clearedPercent),
    costSYP: Math.round(1_000_000_000 * clearedPercent),
    recoveryGain: Math.max(0, Math.min(1 - recovery, clearedPercent * 0.003)),
    unrestRelief: Math.min(prri, Math.round(5 * clearedPercent / 8)),
  };
}

export function applyDemining(
  governorates: Record<string, GovernorateNode>,
  targetGovernorateId: string | null,
  approved?: DeminingQuote
): { clearedPercent: number; governorateNameAr?: string } {
  const target = targetGovernorateId && governorates[targetGovernorateId];
  if (!target) return { clearedPercent: 0 };
  const quote = approved ?? quoteDemining(target);
  target.mineSaturationPct = quote.remainingPct;
  target.reconstructionScore = Math.min(1, target.reconstructionScore + quote.recoveryGain);
  target.prri = Math.max(0, target.prri - quote.unrestRelief);
  return { clearedPercent: quote.clearedPercent, governorateNameAr: target.nameAr };
}

/** Equal-province risk points, not hectares. Include project reductions.
 * A legacy campaign has no counter so infer its starting progress once. */
export function updateClearanceProgress(state: GameState, clearedPoints: number): void {
  const previous = state.commissions.demining;
  const remaining = Object.values(state.governorates).reduce((sum, g) => sum + g.mineSaturationPct, 0);
  const cleared = previous?.clearedPoints === undefined
    ? Math.max(clearedPoints, Object.values(BASELINE_GOVERNORATES).reduce((sum, g) => sum + g.mineSaturationPct, 0) - remaining)
    : previous.clearedPoints + clearedPoints;
  const total = cleared + remaining;
  state.commissions.demining = {
    ...BASELINE_COMMISSIONS.demining,
    clearedPoints: cleared,
    progress: total > 0 ? Math.round(1000 * cleared / total) / 10 : 100,
  };
}

/**
 * Executes dynamic inter-provincial demographic migration.
 * Displaced persons and vulnerable populations flee riot/revolt zones,
 * while calm and reconstructed hubs attract returnees and economic migrants.
 */
export function processInterProvincialMigration(
  governorates: Record<string, GovernorateNode>,
  previous?: import('./economy').Economy,
  restitution?: import('./types').TurnDirectives['propertyRestitution']
): MigrationSummary {
  let totalDisplacedMigrants = 0;
  let totalReturnees = 0;
  const summaryAr: string[] = [];
  const flows: MigrationFlow[] = [];

  const govList = Object.values(governorates);
  const safeDestinations = govList.filter((g) => g.tier === 'CALM');
  const targetSafe = safeDestinations.length > 0 ? safeDestinations : govList.filter((g) => g.tier === 'TENSE');

  for (const node of govList) {
    // 1. Conflict Flight: If province is in RIOT or REVOLT
    if (node.tier === 'REVOLT' || node.tier === 'RIOT') {
      const flightRatio = node.tier === 'REVOLT' ? 0.03 : 0.015;
      const fledCount = Math.round(node.population * flightRatio);
      if (fledCount > 1000 && targetSafe.length > 0) {
        const skilled = Math.min(node.skilledLaborCount, Math.round(node.skilledLaborCount * fledCount / node.population));
        node.skilledLaborCount -= skilled;
        node.population -= fledCount;
        node.idpPopulation = Math.max(0, (node.idpPopulation ?? 0) - fledCount);
        for (const [i, dest] of targetSafe.entries()) {
          const perDest = Math.floor(fledCount / targetSafe.length) + Number(i < fledCount % targetSafe.length);
          dest.skilledLaborCount += Math.floor(skilled / targetSafe.length) + Number(i < skilled % targetSafe.length);
          dest.population += perDest;
          dest.idpPopulation = (dest.idpPopulation ?? 0) + perDest;
          if (perDest > 0) flows.push({ fromId: node.id, toId: dest.id, count: perDest, kind: 'flight' });
        }
        totalDisplacedMigrants += fledCount;
        summaryAr.push(`نزوح ${fledCount.toLocaleString('en-US')} مواطن من ${node.nameAr} بسبب اشتعال الشغب نحو المحافظات الآمنة.`);
      }
    }

    // 2. Reconstruction Attraction & Returnees
    if (node.reconstructionScore >= 0.55 && node.dailyBlackoutHours <= 16 && node.tier === 'CALM') {
      const local = previous?.regions[node.id];
      const returneeRate = local
        ? .01 * Math.min(1, local.housing * 5.5 / Math.max(1, node.population), local.employmentPct / 80,
          .5 + (local.education + local.health) / 220) * (restitution === 'MONETIZE_AS_STATE_LAND' ? .65 : 1)
        : .01;
      const newReturnees = Math.min((previous?.availableReturns ?? 4e6) - totalReturnees, Math.round(node.population * returneeRate));
      if (newReturnees > 0) {
        node.population += newReturnees;
        node.returneePopulation = (node.returneePopulation ?? 0) + newReturnees;
        totalReturnees += newReturnees;
        summaryAr.push(`استقطاب ${newReturnees.toLocaleString('en-US')} عائد ومغترب إلى ${node.nameAr} بفضل استقرار الخدمات.`);
      }
    }
  }

  return {
    totalDisplacedMigrants,
    totalReturnees,
    summaryAr,
    flows,
  };
}
