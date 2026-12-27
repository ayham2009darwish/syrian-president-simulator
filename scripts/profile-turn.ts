/** Run with tsx scripts/profile-turn.ts. No rendering, validation, storage or seed setup is timed. */
import assert from 'node:assert/strict';
import { arch, cpus, platform } from 'node:os';
import { taxDefaults } from '../src/lib/engine/policy';
import { executeTurnLifecycle, getDefaultTurnDirectives, previewTurn } from '../src/lib/engine/turn-manager';
import type { GameState } from '../src/lib/engine/types';
import { phoenixPolicy, runLegalGame, survivalEventPicker, validatePlayerLegalDirectives } from './endings-legal-play';

const seed = 26;
const turns = [1, 20, 39];
const states: GameState[] = [];
const run = runLegalGame(seed, state => {
  if (turns.includes(state.turnNumber)) states.push(structuredClone(state));
  return phoenixPolicy(state);
}, (s, _, options) => survivalEventPicker(options, s, 'phoenix'), turns.at(-1));
assert.equal(run.violations, 0, run.violationMessages.join('\n'));
assert.deepEqual(states.map(s => s.turnNumber), turns);

const draft = { ...getDefaultTurnDirectives(), taxes: { ...taxDefaults, personal: 4 } };
for (const state of states) validatePlayerLegalDirectives(state, draft);

const warmupRounds = 15, rounds = 100;
console.log(JSON.stringify({
  node: process.version, platform: platform(), arch: arch(), cpu: cpus()[0]?.model,
  seed, turns, policy: 'phoenix', action: 'defaults with 4% personal tax', warmupRounds, rounds,
}));

function profile(operation: string, execute: typeof previewTurn | typeof executeTurnLifecycle, targetMs: number) {
  const samples: number[] = [];
  for (let round = -warmupRounds; round < rounds; round++) {
    for (const state of states) {
      const start = performance.now();
      execute(state, draft);
      const elapsed = performance.now() - start;
      if (round >= 0) samples.push(elapsed);
    }
  }
  samples.sort((a, b) => a - b);
  const mid = samples.length / 2;
  const median = (samples[mid - 1] + samples[mid]) / 2;
  const p95 = samples[Math.ceil(samples.length * .95) - 1];
  console.log(JSON.stringify({ operation, samples: samples.length, medianMs: +median.toFixed(3),
    p95Ms: +p95.toFixed(3), targetMs, p95UnderTarget: p95 < targetMs }));
}

profile('previewTurn', previewTurn, 50);
profile('executeTurnLifecycle', executeTurnLifecycle, 200);
