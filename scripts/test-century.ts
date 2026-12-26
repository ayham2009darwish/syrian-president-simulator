import { projectInBatches, projectFutures, projectionInput, simulateFuture, YEARS, SCENARIO_COUNT, type Projection } from '../src/lib/engine/century-projection';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { nationalScore, nationalIndicators, SCORE_VERSION } from '../src/lib/engine/national-score';
import { calculateProjectedTurnSummary, executeTurnLifecycle, getDefaultTurnDirectives } from '../src/lib/engine/turn-manager';
import { readGame } from '../src/lib/stores/save-migration';
import { buildMainRunRecord } from '../src/lib/records/main-achievements';
import { sortTopRuns } from '../src/lib/records/store';
import { phoenixPolicy, runLegalGame, survivalEventPicker } from './endings-legal-play';

const start = createInitialGameState(606);
const initial = nationalScore(start);
assert.equal(initial.breakdown.length, 11);
assert.equal(initial.breakdown.reduce((sum, p) => sum + p.maximum, 0), 100);
assert.ok(initial.breakdown[0].points < 15);
assert.ok(initial.breakdown[1].points < 10);
const input = nationalIndicators(start);
const partial = (change: Partial<typeof input>) =>
  nationalScore({ ...start, economy: { ...input, ...change } }).ending;
assert.ok(partial({ employmentPct: 90 }) > partial({ employmentPct: 60 }));
assert.ok(partial({ industryUSD: 6e9 }) > partial({ industryUSD: 1e9 }));
assert.ok(partial({ debtRatioPct: 60 }) < partial({ debtRatioPct: 20 }));
assert.ok(partial({ inflationPct: 60 }) < partial({ inflationPct: 20 }));
assert.ok(partial({ coverageMonths: 2 }) - partial({ coverageMonths: 1 }) >
  partial({ coverageMonths: 5 }) - partial({ coverageMonths: 4 }));
assert.equal(partial({ coverageMonths: 6 }), partial({ coverageMonths: 100 }));
const weak = structuredClone(start);
weak.macro.dailyPowerHours = 0;
assert.ok(nationalScore(weak).ending < initial.ending);
weak.macro.dailyPowerHours = start.macro.dailyPowerHours;
weak.macro.sovereignLeverage = 0;
assert.ok(nationalScore(weak).ending < initial.ending);
weak.macro.sovereignLeverage = start.macro.sovereignLeverage;
weak.governorates.aleppo.reconstructionScore = 0;
assert.ok(nationalScore(weak).breakdown[6].points < initial.breakdown[6].points);

const directives = getDefaultTurnDirectives();
calculateProjectedTurnSummary(start, directives);
const next = executeTurnLifecycle(start, directives);
assert.equal(start.scoreHistory, undefined);
assert.equal(next.scoreHistory?.rows.length, 1);
assert.deepEqual(readGame(structuredClone(next)).scoreHistory, next.scoreHistory);
assert.throws(() => readGame({ ...next, scoreHistory: { version: 2, rows: [[999]] } }));
const { state, violations } = runLegalGame(606, phoenixPolicy, (s, _, opts) => survivalEventPicker(opts, s, 'phoenix'));
assert.equal(violations, 0);
const { breakdown, finalScore, samples } = nationalScore(state);
assert.equal(samples, 40);
assert.equal(state.centuryEnding?.finalScore, finalScore);
assert.equal(state.centuryEnding?.scoreVersion, SCORE_VERSION);
for (const [i, p] of breakdown.entries()) {
  const values = state.scoreHistory!.rows.map(row => row[i]);
  assert.equal(p.last10, values.slice(-10).reduce((a, b) => a + b) / 10);
  assert.equal(p.campaign, values.reduce((a, b) => a + b) / 40);
  assert.equal(p.weighted, 0.5 * p.points + 0.3 * p.last10 + 0.2 * p.campaign);
}
const current = buildMainRunRecord(state)!;
const legacy = { ...current, id: 'legacy', score: 2000, details: undefined };
assert.deepEqual(sortTopRuns([legacy, current]), [current]);
assert.deepEqual(sortTopRuns([legacy, current], 10, 1), [legacy]);
console.log('PASS | 11 pillars, directional incentives, committed history, 50/30/20, isolated score editions');

const transfer = projectionInput(state);
const copy = structuredClone(transfer);
const forecast = projectFutures(transfer);
assert.deepEqual(transfer, copy);
assert.equal(SCENARIO_COUNT, 100);
assert.equal(YEARS, 80);
assert.equal(forecast.ranking.reduce((n, r) => n + r.count, 0), SCENARIO_COUNT);
assert.equal(forecast.examples.length, 3);
assert.equal(new Set(forecast.examples.map(p => p.seed)).size, 3);
assert.deepEqual(projectFutures(transfer), forecast);
assert.notDeepEqual(projectFutures({ ...transfer, seed: transfer.seed + 1 }), forecast);
assert.notDeepEqual(simulateFuture({ ...transfer, power: 0 }, 0).end.industryUSD,
  simulateFuture(transfer, 0).end.industryUSD);
for (const path of forecast.examples) {
  assert.equal(path.years.length, 81);
  assert.equal(path.regions.length, Object.keys(state.governorates).length);
  assert.equal(path.end.year, transfer.initial.year + YEARS);
  assert.ok(path.regions.every(r => r.service >= 0 && r.service <= 100));
  for (const year of path.years) {
    assert.ok(Object.values(year).every(Number.isFinite));
    assert.ok(year.population > 0 && year.gdpUSD > 0 && year.capitalUSD > 0 && year.debtUSD >= 0);
    for (const index of [year.living, year.technology, year.institutions, year.education, year.environment,
      year.infrastructure, year.climateExposure, year.urbanPct]) assert.ok(index >= 0 && index <= 100);
  }
}
const fallback = await new Promise<Projection>(resolve => projectInBatches(transfer, resolve));
assert.deepEqual(fallback, forecast);
console.log('PASS | 100 reproducible 80-year trajectories, bounds, policy consequences and batched fallback');
