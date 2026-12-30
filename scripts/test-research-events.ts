import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { ALL_EVENTS } from '../src/lib/engine/deck';
import { drawEventsForTurn, resolveEventOption } from '../src/lib/engine/events';
import { PRNG } from '../src/lib/engine/prng';

const s = createInitialGameState(42);
const eligible = (id: string) => ALL_EVENTS.find(c => c.id === 'event_' + id)!.triggerCondition!(s);
assert.equal(eligible('inheritance'), false);
s.governorates.rif_dimashq.strategicProject.isExecuted = true;
assert.equal(eligible('inheritance'), true);
s.turnNumber = 3;
assert.equal(eligible('retrofit'), false);
s.governorates.hasakeh.dailyBlackoutHours = 7;
assert.equal(eligible('solar_surplus'), false);
s.governorates.hasakeh.dailyBlackoutHours = 8;
assert.equal(eligible('solar_surplus'), true);
s.turnNumber = 4;
assert.equal(eligible('retrofit'), true);
const other = structuredClone(s);
resolveEventOption(other, 'event_retrofit', 'opt_retrofit_phase');
assert.ok(!other.flags.event_due_event_retrofit_review);
resolveEventOption(s, 'event_retrofit', 'opt_retrofit_rent');
const restored = JSON.parse(JSON.stringify(s));
for (const turn of [5, 6]) {
  restored.turnNumber = turn;
  assert.equal(drawEventsForTurn(restored, new PRNG(42)).some(e => e.id === 'event_retrofit_review'), turn === 6);
}
resolveEventOption(restored, 'event_retrofit_review', 'opt_retrofit_review_stage');
assert.ok(!restored.flags.event_due_event_retrofit_review);
assert.equal(eligible('allouk'), false);
s.governorates.hasakeh.dailyBlackoutHours = 12;
assert.equal(eligible('allouk'), true);
console.log('Research event gates, alternative and delayed branch passed');
