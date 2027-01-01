import { closes } from '../engine/materials';
import { validFoodInspection } from '../engine/food-safety';
import { builders, sectors, contractKey, contracts, validConstructionActions } from '../engine/development';
import { allowances, creditNames, partners, difficultyNames } from '../engine/policy';
import { syncNationalPower } from '../engine/energy';
import { ACCOUNT_NAMES, CATEGORY_NAMES } from '../engine/ledger';
import { SCORE_VERSION, validScoreHistory } from '../engine/national-score';
import { migrateProvincialCapital } from '../engine/provincial-capital';
import { createInitialGameState } from '../engine/baseline';
import { MAX_TURNS, BASELINE_GOVERNORATES } from '../engine/constants';
import { ALL_EVENTS } from '../engine/deck';
import { playableCard } from '../engine/events';
import { getDefaultTurnDirectives } from '../engine/turn-manager';
import type { GameState, TurnDirectives } from '../engine/types';
import { hydrateLoadedMainRunMeta } from './main-records';

export const LEGACY_GAME = 'president_game_state_v1';
export const LEGACY_DRAFT = 'syria_president_draft_v1';
export const CAMPAIGN_KEY = 'president_campaign_v2';
export const PREVIOUS_RULES = '2.3';
export const RULES_VERSION = '2.4';

// Earlier 2.x checkpoints share the envelope. Rebase their logs for
// today's opening-term recovery, one-shot decisions and crisis rules.
export function needsRulesUpgrade(version: unknown) {
  return version === '2.0' || version === '2.1' || version === '2.2' || version === PREVIOUS_RULES;
}

export function requireSave(condition: unknown): asserts condition {
  if (!condition) throw new Error('ملف الحفظ غير مكتمل أو غير متوافق مع هذا الإصدار.');
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseSave(raw: string): unknown {
  requireSave(raw.length <= 8_000_000);
  return JSON.parse(raw, (key, value) => {
    requireSave(key !== '__proto__' && key !== 'constructor' && key !== 'prototype');
    requireSave(typeof value !== 'number' || (Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER));
    return value;
  });
}

/** Fill absent fields on the decoded copy only. Reject incompatible shapes. */
function fill(target: unknown, template: unknown): void {
  if (Array.isArray(template)) {
    requireSave(Array.isArray(target));
    if (template.length) for (const entry of target) fill(entry, template[0]);
  } else if (record(template)) {
    requireSave(record(target));
    for (const [k, baseline] of Object.entries(template)) {
      if (!Object.hasOwn(target, k)) target[k] = structuredClone(baseline);
      else fill(target[k], baseline);
    }
  } else if (template !== null) {
    requireSave(typeof target === typeof template);
  }
}

/** Version-one upgrades run exactly once, never against a resumed v2 save. */
export function upgradeLegacyGame(game: GameState): void {
  const baseline = createInitialGameState();
  for (const gov of Object.values(game.governorates)) {
    // The historical map used different hex coordinates.
    const original = baseline.governorates[gov.id];
    requireSave(original);
    gov.hexQ = original.hexQ;
    gov.hexR = original.hexR;
  }
}

function validContract(order: unknown): boolean {
  return record(order) && typeof order.builder === 'string' && Object.hasOwn(builders, order.builder)
    && typeof order.sector === 'string' && Object.hasOwn(sectors, order.sector)
    && typeof order.province === 'string' && Object.hasOwn(BASELINE_GOVERNORATES, order.province);
}

function numericFields(value: unknown, fields: string) {
  return record(value) && fields.split(' ').every(k => Number.isFinite(value[k]));
}

function validateExtensions(s: GameState) {
  if (s.transactions !== undefined) {
    requireSave(Array.isArray(s.transactions));
    const seen = new Set<string>();
    for (const row of s.transactions) {
      requireSave(record(row) && typeof row.id === 'string' && row.id && !seen.has(row.id));
      seen.add(row.id);
      requireSave(numericFields(row, 'turn amount balanceBefore balanceAfter') &&
        Number.isInteger(row.turn) && row.turn >= 1 && row.turn <= s.turnNumber &&
        typeof row.account === 'string' && Object.hasOwn(ACCOUNT_NAMES, row.account) &&
        typeof row.category === 'string' && Object.hasOwn(CATEGORY_NAMES, row.category) &&
        (row.currency === 'SYP' || row.currency === 'USD') && row.account.endsWith(row.currency) &&
        row.amount > 0 && typeof row.recurring === 'boolean' &&
        (row.relatedDecisionId === undefined || typeof row.relatedDecisionId === 'string'));
      const incoming = row.destination === row.account && row.source === row.category;
      const outgoing = row.source === row.account && row.destination === row.category;
      requireSave((incoming || outgoing) &&
        row.balanceBefore + (incoming ? row.amount : -row.amount) === row.balanceAfter);
    }
  }
  const bread = (s.industry as { breadConsumed?: number } | undefined)?.breadConsumed;
  requireSave(bread === undefined || (Number.isFinite(bread) && bread >= 0));
  if (s.workforce !== undefined) {
    requireSave(record(s.workforce));
    // The 2.1 format allows four batches of up to 35,000 people.
    for (const [field, upper] of [['integrationRemaining', 140_000], ['integratedThisTurn', 35_000]] as const) {
      const count = s.workforce[field];
      requireSave(count === undefined ||
        (typeof count === 'number' && Number.isInteger(count) && count >= 0 && count <= upper));
    }
  }

  requireSave(s.difficulty === undefined || Object.hasOwn(difficultyNames, s.difficulty));
  const industry = s.industry;
  if (industry !== undefined) {
    requireSave(numericFields(industry, 'jobs constructionIndex soldUSD outputUSD importedUSD upkeepUSD') &&
      industry.constructionIndex > 0 && industry.jobs >= 0 && record(industry.inventory) &&
      Object.values(industry.inventory).every(n => Number.isFinite(n) && n >= 0));
    if (industry.salesUSD !== undefined) requireSave(Number.isFinite(industry.salesUSD) &&
      industry.salesUSD >= 0 && industry.salesUSD <= industry.outputUSD && industry.soldUSD <= industry.salesUSD);
    if (industry.flows !== undefined) {
      requireSave(record(industry.flows));
      for (const flow of Object.values(industry.flows)) {
        requireSave(numericFields(flow, 'opening supplied imported produced consumed sold spoiled distributed closing') &&
          Object.values(flow).every(n => Number.isSafeInteger(n) && n >= 0) && closes(flow));
      }
    }
    if (industry.lastOperationsTurn !== undefined) requireSave(Number.isInteger(industry.lastOperationsTurn) &&
      industry.lastOperationsTurn >= 1 && industry.lastOperationsTurn <= s.turnNumber);
    requireSave(Array.isArray(industry.assets) && industry.assets.length <= MAX_TURNS * Object.keys(sectors).length * Object.keys(BASELINE_GOVERNORATES).length + 1);
    const ids = new Set<string>();
    for (const asset of industry.assets) {
      requireSave(validContract(asset) && typeof asset.id === 'string' && !ids.has(asset.id) &&
        numericFields(asset, 'start duration progress delays priceUSD condition output employed profitUSD') &&
        Number.isInteger(asset.duration) && asset.duration > 0 && asset.progress >= 0 &&
        asset.progress <= asset.duration && asset.priceUSD >= 0 && asset.output >= 0 && asset.employed >= 0 &&
        asset.condition >= 0 && asset.condition <= 1);
      if (asset.soldBatches !== undefined) requireSave(Number.isInteger(asset.soldBatches) &&
        asset.soldBatches >= 0 && asset.soldBatches <= asset.output);
      const idle = (asset as { idleTurns?: number }).idleTurns;
      requireSave(idle === undefined || (Number.isInteger(idle) && idle >= 0));
      ids.add(asset.id);
    }
  }
  if (s.relations !== undefined) {
    const f = s.relations;
    requireSave(numericFields(f, 'breaches completed') && numericFields(f.trust, Object.keys(partners).join(' ')) &&
      Object.values(f.trust).every(x=>Number.isFinite(x) && x>=0 && x<=100) && Array.isArray(f.deals));
    const seen = new Set<string>();
    for (const deal of f.deals) {
      requireSave(numericFields(deal,'start end tradeUSD') && Object.hasOwn(partners,deal.partner) &&
        !seen.has(deal.partner) && deal.end >= deal.start && deal.tradeUSD >= 0);
      seen.add(deal.partner);
    }
  }
  if (s.economy !== undefined) {
    const e = s.economy;
    requireSave(numericFields(e,'nominalGDPUSD realGDPUSD growthPct inflationPct priceIndex employmentPct participationPct povertyPct confidence informalPct debtRatioPct coverageMonths producerInflationPct consumptionUSD investmentUSD governmentUSD exportsUSD importsUSD industryUSD agricultureUSD perCapitaUSD educationPct healthPct environmentPct depositsUSD loansUSD badLoanPct interestPct capitalUSD foreignInvestmentUSD population availableReturns naturalIncrease graduates purchasingPower diversification') &&
      e.priceIndex > 0 && e.availableReturns >= 0 && e.employmentPct >= 0 && e.employmentPct <= 100 && record(e.regions));
    for (const id of Object.keys(s.governorates)) {
      requireSave(numericFields(e.regions[id], 'gdpUSD employmentPct housing rentUSD education water roads environment industryUSD agricultureUSD budgetSYP satisfaction health poverty corruption'));
    }
  }
  if (s.statistics !== undefined) {
    requireSave(Array.isArray(s.statistics) && s.statistics.length <= MAX_TURNS);
    let last = 0;
    for (const sample of s.statistics) {
      requireSave(numericFields(sample, 'turn treasury reserves fx inflation gdp perCapita debt taxes spending jobs poverty trust corruption power restoration industry agriculture imports exports people returns') &&
        Number.isInteger(sample.turn) && sample.turn > last && sample.turn < s.turnNumber &&
        Array.isArray(sample.notes) && sample.notes.every(key => typeof key === 'string'));
      last = sample.turn;
    }
  }
}

export function readGame(input: unknown, legacy = false, upgrading = legacy): GameState {
  requireSave(record(input) && record(input.governorates) && Object.keys(input.governorates).length);
  requireSave(Number.isInteger(input.turnNumber) && Number(input.turnNumber) >= 1 &&
    Number(input.turnNumber) <= MAX_TURNS + 1 && typeof input.isGameOver === 'boolean');
  requireSave(record(input.macro));
  const baseline = createInitialGameState();
  if (!legacy) {
    // An opening budget is never a substitute for missing checkpoint data.
    requireSave(numericFields(input, 'calendarYear seed') &&
      (input.season === 'H1_HARVEST' || input.season === 'H2_WINTER') &&
      numericFields(input.macro, 'treasurySYP reservesUSD dailyPowerHours civicTrust') &&
      Array.isArray(input.activeEvents));
  }
  // Detect unbooked completed legacy repairs before filling new ledger fields.
  if (legacy) migrateProvincialCapital(input as unknown as GameState);
  fill(input, baseline);
  const state = input as unknown as GameState;
  requireSave(Number.isSafeInteger(state.seed) && Number.isInteger(state.calendarYear));
  for (const [id, gov] of Object.entries(state.governorates)) {
    requireSave(Object.hasOwn(baseline.governorates, id) && gov.id === id);
    if (upgrading) {
      gov.strategicProject = {
        ...structuredClone(baseline.governorates[id].strategicProject),
        isExecuted: gov.strategicProject.isExecuted,
      };
    }
    requireSave(gov.population >= 0 && gov.mineSaturationPct >= 0 && gov.mineSaturationPct <= 100);
    requireSave(gov.dailyBlackoutHours >= 0 && gov.dailyBlackoutHours <= 24);
    requireSave(gov.powerShockHours === undefined ||
      (Number.isFinite(gov.powerShockHours) && Math.abs(gov.powerShockHours) <= 24));
    requireSave(gov.reconstructionScore >= 0 && gov.reconstructionScore <= 1);
  }
  requireSave(state.macro.gridCapacityMW >= 0 && state.macro.gridCapacityMW <= 6000);
  const energy = state.macro.energy;
  if (energy !== undefined) {
    requireSave(record(energy));
    const { reliefByProvince, ...numbers } = energy;
    requireSave(Object.values(numbers).every(Number.isFinite));
    if (reliefByProvince !== undefined) requireSave(record(reliefByProvince) &&
      Object.entries(reliefByProvince).every(([id,h]) => Object.hasOwn(BASELINE_GOVERNORATES,id) &&
        Number.isFinite(h) && h >= 0 && h <= 4));
    requireSave(energy.renewableMW >= 0 && energy.renewableMW <= 40_000 &&
      energy.conventionalMW === state.macro.gridCapacityMW);
  }
  validateExtensions(state);
  const power = state.macro.dailyPowerHours;
  syncNationalPower(state);
  requireSave(legacy || state.macro.dailyPowerHours === power);
  if (state.failState !== null) {
    requireSave(record(state.failState) && typeof state.failState.isFailed === 'boolean');
    const { failedTurn, failedYear } = state.failState;
    if (failedTurn !== undefined || failedYear !== undefined) {
      requireSave(failedTurn === state.turnNumber - 1 &&
        failedYear === state.calendarYear - (state.season === 'H1_HARVEST' ? 1 : 0));
    }
  }
  if (state.centuryEnding !== null) {
    requireSave(record(state.centuryEnding) && typeof state.centuryEnding.id === 'string' &&
      Number.isFinite(state.centuryEnding.finalScore));
  }
  requireSave(state.enactedDecrees?.every(id => typeof id === 'string'));
  requireSave(state.facilities.every(record));
  if (state.scoreHistory !== undefined) {
    const version: unknown = state.scoreHistory?.version;
    requireSave(version === SCORE_VERSION || (upgrading && version === 2));
    // Validate the complete history before upgrading its version. The recorded
    // contributions are observations from prior turns and retain their values.
    requireSave(validScoreHistory(state.scoreHistory, state));
    if (upgrading) state.scoreHistory.version = SCORE_VERSION;
  }
  if (state.runMeta) requireSave(record(state.runMeta));
  if (state.lastTurnAudit) requireSave(record(state.lastTurnAudit));
  if (legacy) upgradeLegacyGame(state);
  // A stale event description must never show different effects from those
  // resolved by ID. Preserve draw order, including a partially resolved pair.
  const seen = new Set<string>();
  state.activeEvents = state.activeEvents.flatMap(event => {
    requireSave(record(event) && typeof event.id === 'string');
    const id = event.id;
    if (state.flags['event_resolved_' + id] || state.flags['event_failed_' + id]) {
      requireSave(legacy);
      return [];
    }
    const card = ALL_EVENTS.find(c => c.id === id);
    requireSave(card && !seen.has(id));
    seen.add(id);
    return [playableCard(state, card)];
  });
  hydrateLoadedMainRunMeta(state);
  return state;
}

export function readDraft(input: unknown, legacy = false): TurnDirectives {
  requireSave(record(input));
  fill(input, getDefaultTurnDirectives());
  const draft = input as unknown as TurnDirectives;
  if (draft.taxes !== undefined) {
    const t = draft.taxes;
    requireSave(numericFields(t,'personal consumption customs property') && Object.hasOwn(allowances,t.allowance)
      && [t.personal,t.consumption,t.customs,t.property].every(v => Number.isInteger(v) && v >= 0 && v <= 20));
  }
  requireSave(draft.construction === undefined || validContract(draft.construction));
  if (draft.additionalContracts !== undefined) {
    requireSave(!!draft.construction && Array.isArray(draft.additionalContracts) &&
      draft.additionalContracts.every(validContract));
    const orders = contracts(draft);
    requireSave(new Set(orders.map(contractKey)).size === orders.length);
  }
  requireSave(draft.constructionActions === undefined || validConstructionActions(draft.constructionActions));
  requireSave(draft.foodInspection === undefined || (validFoodInspection(draft.foodInspection) &&
    Object.hasOwn(BASELINE_GOVERNORATES, draft.foodInspection.province)));
  for (const [first, extra] of [[draft.deminingPriorityId, draft.additionalDeminingGovIds],
    [draft.powerBoostGovId, draft.additionalPowerGovIds]] as const) {
    requireSave(first === null || (typeof first === 'string' && Object.hasOwn(BASELINE_GOVERNORATES, first)));
    if (extra !== undefined) requireSave(!!first && Array.isArray(extra) &&
      extra.every(id => typeof id === 'string' && Object.hasOwn(BASELINE_GOVERNORATES, id)) &&
      new Set([first, ...extra]).size === extra.length + 1);
  }
  requireSave(draft.credit === undefined || Object.hasOwn(creditNames, draft.credit));
  requireSave(draft.partner === undefined || Object.hasOwn(partners, draft.partner));
  for (const flag of [draft.terminateDeal,draft.importMaterials,draft.maintainAssets,draft.wageRecurring,draft.borderSweepRecurring]) {
    requireSave(flag === undefined || typeof flag === 'boolean');
  }
  for (const list of [draft.activePoliticalActions, draft.provincialProjects, draft.signedFacilityIds,
    draft.signedLoanIds, draft.executedMortgageIds, draft.terminatedLoanIds]) {
    requireSave(list.every(id => typeof id === 'string'));
  }
  if (legacy) {
    // An inherited repeating directive does not prove that the player meant
    // to repeat it. Actual wages and already earned positions stay untouched.
    if (input.wageRecurring !== true) draft.wageBumpPercent = 0;
    if (draft.workforceStrategy === 'PRUNE_CIVIL_SERVICE') draft.workforceStrategy = 'MAINTAIN';
    draft.signedLoanIds = [];
    draft.executedMortgageIds = [];
    draft.signedFacilityIds = [];
    draft.provincialProjects = [];
    draft.oligarchDecisions = {};
  }
  return draft;
}
