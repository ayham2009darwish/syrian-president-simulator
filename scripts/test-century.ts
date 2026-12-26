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
