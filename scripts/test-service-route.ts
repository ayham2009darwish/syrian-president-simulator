import assert from 'node:assert/strict';
import { phoenixPolicy, runLegalGame, survivalEventPicker } from './endings-legal-play';
import { nationalScore } from '../src/lib/engine/national-score';
import { taxDefaults } from '../src/lib/engine/policy';

// A deliberately selected calibration seed proves reachability. It is not
// evidence of the probability of a perfect game across arbitrary seeds.
const services = ['university','hospital','waste'] as const;
const {state, violations, violationMessages} = runLegalGame(34, s => {
  const d = phoenixPolicy(s);
  d.taxes = {...taxDefaults, personal:6, consumption:3, property:3};
  // Version 3 values improvements above 90% employment. Alternate public
  // investments each year and review salaries every other year.
  d.wageBumpPercent = s.turnNumber % 4 === 0 ? 10 : 0;
  if (s.turnNumber % 2 === 1 && s.macro.reservesUSD > 135e6 && s.turnNumber < 37) {
    const province = Object.values(s.governorates)
      .sort((a,b) => a.reconstructionScore - b.reconstructionScore)[0].id;
    d.construction = {province, sector:services[((s.turnNumber - 1) / 2 + 1) % services.length], builder:'local'};
  }
  return d;
}, (s, _event, opts) => survivalEventPicker(opts, s, 'phoenix'));

assert.equal(violations, 0, violationMessages.join('\n'));
assert.equal(state.centuryEnding?.id, 'sovereign_phoenix');
assert.equal(state.centuryEnding.finalScore, 100);
assert.equal(state.statistics?.length, 40);
assert.equal(state.macro.dailyPowerHours, 24);
assert.ok(state.industry!.assets.length >= 10);
console.log('Seed 34 legal investment route', {
  weighted:nationalScore(state).weighted, score:state.centuryEnding.finalScore,
  hours:state.macro.dailyPowerHours, poverty:state.economy!.povertyPct,
  assets:state.industry!.assets.length, violations
});
