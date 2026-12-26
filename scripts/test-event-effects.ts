/**
 * Regression test for authored event effects.
 *
 * Every numeric field on an option's `governorateEffects` and on its
 * `effectCompetence` must be applied EXACTLY ONCE. Two real defects lived in
 * this code:
 *
 *  - effects targeting a governorate that lacks the optional field were skipped
 *    outright, silently discarding authored content;
 *  - the same effect being applied twice (a duplicated applier block).
 *
 * Both are invisible to the deck-shape checks. This walks every option in the
 * master deck, pins each affected governorate field to a mid-range value so
 * clamping cannot mask a miscount, resolves the option, and compares against the
 * expected clamped result.
 */
import { ALL_EVENTS } from '../src/lib/engine/deck';
import { resolveEventOption, eventCompetenceDelta } from '../src/lib/engine/events';
import { createInitialGameState } from '../src/lib/engine/baseline';
import type { GameState, GovernorateNode } from '../src/lib/engine/types';

let failures = 0;
let assertions = 0;

function check(name: string, cond: boolean, detail = ''): void {
  assertions++;
  if (cond) return;
  failures++;
  console.error(`  FAIL: ${name}${detail ? ' — ' + detail : ''}`);
}

/** Mid-range probe value and clamp bounds for each appliable field. */
const FIELD_RULES: Record<string, { base: number; min: number; max: number }> = {
  prri: { base: 50, min: 0, max: 100 },
  dailyBlackoutHours: { base: 12, min: 0, max: 24 },
  sectarianAnxiety: { base: 50, min: 0, max: 100 },
  securityEfficacy: { base: 50, min: 0, max: 100 },
  activeHospitalsPct: { base: 50, min: 0, max: 100 },
  reconstructionScore: { base: 0.5, min: 0, max: 1 },
  suwaydaIntegrationIndex: { base: 50, min: 0, max: 100 },
  suwaydaSecessionProb: { base: 50, min: 0, max: 100 },
  tribalRageIndex: { base: 50, min: 0, max: 100 },
  golanTensionIndex: { base: 50, min: 0, max: 100 },
  daraaDefianceIndex: { base: 50, min: 0, max: 100 },
  nassibRevenueCapturePct: { base: 50, min: 0, max: 100 },
  skilledLaborCount: { base: 5_000, min: 0, max: Number.MAX_SAFE_INTEGER },
};

/** These options have bespoke handlers that overwrite Suwayda state wholesale. */
const SPECIAL_CASE_OPTIONS = new Set(['opt_historic_accord', 'opt_disarm_suwayda']);

function freshRichState(): GameState {
  const state = createInitialGameState();
  // Unblock every option so affordability is never what fails a check here.
  state.macro.reservesUSD = 1e12;
  state.macro.treasurySYP = 1e12;
  state.macro.politicalCapital = 200;
  return state;
}

function setProbe(gov: GovernorateNode, field: string): void {
  const rule = FIELD_RULES[field];
  (gov as unknown as Record<string, number>)[field] = rule.base;
}

// Exercise the real resolver, including the formerly ambiguous ±1 boundary.
const card = ALL_EVENTS.find(c => c.id === 'event_25_cement_cartel')!;
const option = card.options[0];
const previous = option.governorateEffects;
try {
  for (const points of [-100, -2, -1, -0.5, 0, 0.01, 0.1, 1, 2, 100]) {
    const state = freshRichState();
    const gov = state.governorates.aleppo;
    gov.reconstructionScore = 0.5;
    option.governorateEffects = [{ governorateId: gov.id, reconstructionPercentagePoints: points }];
    resolveEventOption(state, card.id, option.id);
    check('explicit points ' + points, gov.reconstructionScore === Math.max(0, Math.min(1, 0.5 + points / 100)));
  }
} finally {
  option.governorateEffects = previous;
}

console.log('=== TEST 1: every governorate effect is applied exactly once ===');
for (const card of ALL_EVENTS) {
  for (const option of card.options) {
    if (!option.governorateEffects?.length) continue;

    // Accumulate expected end values per (governorate, field) so an option that
    // stacks two effects on one field is still checked as a sum applied once each.
    const expected = new Map<string, Map<string, number>>();
    for (const eff of option.governorateEffects) {
      if (!expected.has(eff.governorateId)) expected.set(eff.governorateId, new Map());
      const perGov = expected.get(eff.governorateId)!;
      for (const field of Object.keys(FIELD_RULES)) {
        const raw = field === 'reconstructionScore' ? eff.reconstructionPercentagePoints :
          field === 'dailyBlackoutHours' ? eff.blackoutHoursDelta :
          (eff as unknown as Record<string, number | undefined>)[field];
        if (raw === undefined) continue;
        const rule = FIELD_RULES[field];
        const delta = field === 'reconstructionScore' ? raw / 100 : raw;
        const start = perGov.has(field) ? perGov.get(field)! : rule.base;
        perGov.set(field, Math.max(rule.min, Math.min(rule.max, start + delta)));
      }
    }

    const state = freshRichState();
    for (const govId of expected.keys()) {
      const gov = state.governorates[govId];
      if (!gov) continue;
      for (const field of expected.get(govId)!.keys()) setProbe(gov, field);
    }

    if (card.followUpOnly) state.flags['event_due_' + card.id] = state.turnNumber;
    resolveEventOption(state, card.id, option.id);

    for (const [govId, perGov] of expected) {
      const gov = state.governorates[govId];
      if (!gov) continue;
      const skip = SPECIAL_CASE_OPTIONS.has(option.id) && govId === 'as_suwayda';
      for (const [field, want] of perGov) {
        if (skip) continue;
        const got = (gov as unknown as Record<string, number>)[field];
        check(
          `${card.id}/${option.id} -> ${govId}.${field}`,
          got === want,
          `expected ${want}, got ${got}`
        );
      }
    }
  }
}
console.log(`  ${assertions} effect assertions across ${ALL_EVENTS.length} cards`);

console.log('\n=== TEST 2: every effectCompetence is applied exactly once ===');
{
  let competenceChecked = 0;
  for (const card of ALL_EVENTS) {
    for (const option of card.options) {
      if (!option.effectCompetence) continue;
      const state = freshRichState();
      const ministries = Object.values(state.ministries);
      const before = ministries.map(m => m.competence);
      check(`${card.id} targets a cabinet portfolio`, !!state.ministries[card.competenceMinistryId]);
      if (card.followUpOnly) state.flags['event_due_' + card.id] = state.turnNumber;
      resolveEventOption(state, card.id, option.id);
      // All baseline competences are below the taper. Verify each portfolio
      // separately so an unintentional national bonus cannot pass.
      ministries.forEach((m, i) => {
        const points = m.id === card.competenceMinistryId ? option.effectCompetence : 0;
        const expected = Math.max(0, Math.min(100, before[i] + points));
        check(`${card.id}/${option.id} -> ${m.id}`, m.competence === expected,
          `expected ${expected}, got ${m.competence}`);
      });
      competenceChecked++;
    }
  }
  console.log(`  ${competenceChecked} competence effects checked`);
}

check('positive gain at 70', eventCompetenceDelta(70, 10) === 10);
check('positive gain at 85 halves', eventCompetenceDelta(85, 10) === 5);
check('positive gain at ceiling', eventCompetenceDelta(100, 10) === 0);
check('loss at ceiling remains intact', eventCompetenceDelta(100, -10) === -10);
check('loss at floor clamps', eventCompetenceDelta(3, -10) === -3);

console.log(failures === 0 ? '\nALL EVENT-EFFECT TESTS PASSED!' : `\n${failures} FAILURES of ${assertions}`);
process.exit(failures === 0 ? 0 : 1);
