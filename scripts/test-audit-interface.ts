import { fmtVal, fmtAnimatedVal, fmtAbsDelta, suffixFor } from '../src/lib/ui/stats/stat-catalog';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { phoenixCriteria, projectCenturyOutcome } from '../src/lib/engine/century-engine';
import { ALL_EVENTS } from '../src/lib/engine/deck';
import { ONCE_PER_EVENT } from '../src/lib/engine/deck/regional';
import { difficultyRules, difficultySummary } from '../src/lib/engine/difficulty';
import { checkFailStates } from '../src/lib/engine/fail-states';
import { setDifficulty } from '../src/lib/engine/policy';
import { executeTurnLifecycle, getDefaultTurnDirectives } from '../src/lib/engine/turn-manager';
import { canQueueDecree } from '../src/lib/ui/decrees/decree-meta';
import { localEffects } from '../src/lib/ui/flow/event-effects';
import { modeBadge, modeSeverity } from '../src/lib/ui/map/map-modes';
import { regionalMap } from '../src/lib/ui/map/region-layers';

// The previous UI compared a gain of eight against a shortfall of twelve,
// leaving the player unable to recover through two smaller gains.
assert.ok(canQueueDecree(-8, -12));
assert.ok(canQueueDecree(-4, -4));
assert.ok(canQueueDecree(0, -4));
assert.ok(canQueueDecree(12, -4, true));
assert.ok(!canQueueDecree(1, -4));
assert.ok(!canQueueDecree(12, 11));
assert.ok(canQueueDecree(12, 12));

for (const fmt of ['per100', 'points', 'pct'] as const) {
  const expected = fmt === 'pct' ? '32.18%' : '32.18';
  assert.equal(fmtVal(fmt, 32.18119472685703), expected);
  assert.equal(fmtAnimatedVal(fmt, 32.18119472685703, 32.18), expected);
  assert.equal(fmtAbsDelta(fmt, 32.18119472685703), expected);
}
assert.equal(fmtVal('hours', 15.800000000003), '15.8');
assert.equal(fmtVal('headcount', 1460000), '1,460,000');
assert.equal(suffixFor('headcount'), 'موظف');

const state = createInitialGameState(20241208);
for (const level of Object.keys(difficultyRules) as (keyof typeof difficultyRules)[]) {
  const copy = structuredClone(state);
  setDifficulty(copy, level);
  const rules = difficultyRules[level];
  const text = difficultySummary(level);
  const delta = Math.round(100 * (copy.macro.reservesUSD / state.macro.reservesUSD - 1));
  assert.equal(delta, 2 * rules.adjustment);
  if (delta) assert.ok(text.includes(Math.abs(delta) + '٪'));
  assert.ok(text.includes('الأحداث الإلزامية'));
  assert.equal(text.includes('تأخّر البناء'), rules.delay > 0);
  if (rules.extra || rules.respite) assert.ok(text.includes((rules.extra || rules.respite) * 100 + '٪'));
}

const provinces = Object.values(state.governorates);
const checks = () => phoenixCriteria(state);
const recovery = () => checks().goals.find(g => g.label === 'متوسط تعافي المحافظات')!;
for (const g of provinces) g.reconstructionScore = .6493;
assert.equal(recovery().met, false);
assert.equal((recovery().gap * recovery().scale).toFixed(2), '0.07');
for (const g of provinces) g.reconstructionScore = .65;
assert.equal(recovery().met, true);
for (const [corruption, expected] of [[40, false], [39.99999, true]] as const) {
  state.macro.systemicCorruption = corruption;
  assert.equal(checks().goals.find(g => g.label === 'الفساد')!.met, expected);
  assert.equal(projectCenturyOutcome(state).id === 'sovereign_phoenix', checks().met);
}

for (const g of provinces.slice(0, 4)) g.tier = 'REVOLT';
state.macro.nationalRRI = 79;
assert.notEqual(checkFailStates(state).type, 'URBAN_INSURRECTION');
state.macro.nationalRRI = 80;
assert.equal(checkFailStates(state).type, 'URBAN_INSURRECTION');
assert.match(checkFailStates(state).narrativeAr!, /٨٠ نقطة أو أكثر/);

const options = ALL_EVENTS.flatMap(event => event.options);
const doctors = options.find(o => o.id === 'opt_doctor_special_wage_hike')!;
assert.equal(doctors.effectRRI, -10);
const [damascus, aleppo] = doctors.governorateEffects!.map(localEffects);
assert.equal(damascus, 'احتقان محلي -12 · المشافي العاملة +15');
assert.equal(aleppo, 'احتقان محلي -10 · المشافي العاملة +12');
assert.ok(options.some(o => o.customEffectAr === ONCE_PER_EVENT));
assert.ok(options.some(o => o.followUpId && o.customEffectAr.includes('بعد دورين')));
assert.ok(options.find(o => o.id === 'opt_coast_endure_blackout')!.customEffectAr.includes('ساعتين'));
for (const effect of options.flatMap(o => o.governorateEffects ?? [])) {
  const values = Object.values(effect).filter(v => typeof v === 'number');
  const rendered = localEffects(effect);
  for (const n of values) assert.ok(rendered.includes(n > 0 ? '+' + n : String(n)), rendered);
}

for (const [hours, level] of [[4, 3], [4.1, 2], [6, 2], [6.2, 1], [8, 1], [8.04, 1], [8.1, 0]]) {
  const g = { ...provinces[0], dailyBlackoutHours: 24 - hours };
  assert.equal(modeSeverity(g, 'power').level, level);
  assert.equal(Number(modeBadge(g, 'power').value), Math.round(hours * 10) / 10);
}
const game = executeTurnLifecycle(createInitialGameState(20241208), getDefaultTurnDirectives());
for (const raw of [49.49, 49.5, 69.52, 69.787, 89.9]) {
  game.economy!.regions.aleppo.employmentPct = raw;
  const layer = regionalMap('jobs', game)!;
  const view = layer.byId.aleppo;
  assert.equal(view.severity.level, layer.level(Number(view.badge.value)));
}
console.log('Difficulty, Phoenix thresholds, revolt threshold, local effects and map bands passed.');
