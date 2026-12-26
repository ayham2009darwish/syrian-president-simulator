import { syncNationalPower } from '../engine/energy';
import { validScoreHistory } from '../engine/national-score';
import { migrateProvincialCapital } from '../engine/provincial-capital';
import { createInitialGameState } from '../engine/baseline';
import { MAX_TURNS } from '../engine/constants';
import { ALL_EVENTS } from '../engine/deck';
import { validateOptionAvailability } from '../engine/events';
import { getDefaultTurnDirectives } from '../engine/turn-manager';
import type { GameState, TurnDirectives } from '../engine/types';
import { hydrateLoadedMainRunMeta } from './main-records';

export const LEGACY_GAME = 'president_game_state_v1';
export const LEGACY_DRAFT = 'syria_president_draft_v1';
export const CAMPAIGN_KEY = 'president_campaign_v2';
export const RULES_VERSION = '2.0';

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
    requireSave(typeof value !== 'number' || Number.isFinite(value));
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

export function readGame(input: unknown, legacy = false): GameState {
  requireSave(record(input) && record(input.governorates) && Object.keys(input.governorates).length);
  requireSave(Number.isInteger(input.turnNumber) && Number(input.turnNumber) >= 1 &&
    Number(input.turnNumber) <= MAX_TURNS + 1 && typeof input.isGameOver === 'boolean');
  requireSave(record(input.macro));
  const baseline = createInitialGameState();
  // Detect unbooked completed legacy repairs before filling new ledger fields.
  if (legacy) migrateProvincialCapital(input as unknown as GameState);
  fill(input, baseline);
  const state = input as unknown as GameState;
  requireSave(Number.isSafeInteger(state.seed) && Number.isInteger(state.calendarYear));
  for (const [id, gov] of Object.entries(state.governorates)) {
    requireSave(Object.hasOwn(baseline.governorates, id) && gov.id === id);
    requireSave(gov.population >= 0 && gov.mineSaturationPct >= 0 && gov.mineSaturationPct <= 100);
    requireSave(gov.dailyBlackoutHours >= 0 && gov.dailyBlackoutHours <= 24);
    requireSave(gov.powerShockHours === undefined ||
      (Number.isFinite(gov.powerShockHours) && Math.abs(gov.powerShockHours) <= 24));
    requireSave(gov.reconstructionScore >= 0 && gov.reconstructionScore <= 1);
  }
  requireSave(state.macro.gridCapacityMW >= 0 && state.macro.gridCapacityMW <= 6000);
  const energy = state.macro.energy;
  if (energy !== undefined) {
    requireSave(record(energy) && Object.values(energy).every(Number.isFinite));
    requireSave(energy.renewableMW >= 0 && energy.renewableMW <= 40_000 &&
      energy.conventionalMW === state.macro.gridCapacityMW);
  }
  syncNationalPower(state);
  requireSave(state.enactedDecrees?.every(id => typeof id === 'string'));
  requireSave(state.facilities.every(record));
  if (state.scoreHistory !== undefined) requireSave(validScoreHistory(state.scoreHistory, state));
  if (state.runMeta) requireSave(record(state.runMeta));
  if (state.lastTurnAudit) requireSave(record(state.lastTurnAudit));
  if (legacy) upgradeLegacyGame(state);
  // A stale event description must never show different effects from those
  // resolved by ID. Preserve draw order, including a partially resolved pair.
  const seen = new Set<string>();
  state.activeEvents = state.activeEvents.flatMap(event => {
    requireSave(record(event) && typeof event.id === 'string');
    const id = event.id;
    if (state.flags['event_resolved_' + id] || state.flags['event_failed_' + id]) return [];
    const card = ALL_EVENTS.find(c => c.id === id);
    requireSave(card && !seen.has(id));
    seen.add(id);
    const { triggerCondition: _condition, ...data } = card;
    return [{ ...data, options: card.options.map(o => ({
      ...o, canChoose: validateOptionAvailability(state, o)
    })) }];
  });
  hydrateLoadedMainRunMeta(state);
  return state;
}

export function readDraft(input: unknown, legacy = false): TurnDirectives {
  requireSave(record(input));
  fill(input, getDefaultTurnDirectives());
  const draft = input as unknown as TurnDirectives;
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
