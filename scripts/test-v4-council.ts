import assert from 'node:assert/strict';
import { get } from 'svelte/store';
import { advise, specialties, validCouncil, type Council } from '../src/lib/engine/council';
import { getDefaultTurnDirectives, previewTurn } from '../src/lib/engine/turn-manager';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { activateCampaign, councilStore, currentCampaign, decodeCampaign, startCampaign } from '../src/lib/stores/campaign';
import { gameStore } from '../src/lib/stores/game-store';
import { branchCampaign } from '../src/lib/stores/replay';

const game = createInitialGameState(23);
const draft = getDefaultTurnDirectives();
const preview = previewTurn(game, draft);
const before = structuredClone({game, draft, preview});
const advice = specialties.map(s => advise(s, game, draft, preview, 20));
assert.equal(advice.length, 6);
assert(advice.every(a => a.title && a.estimate && a.target && a.alternative));
assert.deepEqual({game, draft, preview}, before);
const health = advice.find(a => a.subject === 'health')!;
assert.equal(health.order?.sector, 'hospital');
assert.equal(advice.find(a => a.subject === 'education')!.order?.sector, 'university');
assert.equal(preview.economy!.regions[health.order!.province].health,
  Math.min(...Object.values(preview.economy!.regions).map(r => r.health)));
const council: Council = { coordinator: 'finance', first: 'health', second: 'services',
  reminder: { due: 2, subject: 'health', title: health.title, estimate: health.estimate } };
assert(validCouncil({}));
assert(validCouncil(council));
for (const invalid of [{coordinator:'finance',first:'finance'}, {first:'other'}, {second:23},
  {reminder:{...council.reminder,due:41}}, {reminder:{...council.reminder,subject:'ghost'}}]) {
  assert(!validCouncil(invalid));
  assert.throws(() => decodeCampaign(JSON.stringify({...startCampaign(game), council: invalid})));
}
gameStore.restore(startCampaign(game));
const original = structuredClone(currentCampaign());
assert(councilStore.save(council));
assert.deepEqual(currentCampaign(), {...original, council});
assert(!councilStore.save({ ...council, first: 'finance' }));
assert.deepEqual(get(councilStore), council);
gameStore.commitTurn(draft);
const saved = decodeCampaign(JSON.stringify(currentCampaign()));
assert.deepEqual(saved.council, council);
assert.deepEqual(saved.game.transactions, preview.transactions);
assert.equal(saved.game.macro.politicalCapital, preview.summary.politicalCapital.projected);
assert.equal(saved.game.macro.civicTrust, preview.summary.civicTrust.projected);
assert.equal(branchCampaign(saved, 0).council, undefined);
gameStore.restore(saved);
assert.equal(get(councilStore).reminder?.due, 2);
const card = saved.game.activeEvents[0];
gameStore.chooseEventOption(card.id,card.options.find(o => o.canChoose)!.id);
gameStore.commitTurn(draft);
assert.equal(currentCampaign().game.turnNumber, 3);
assert.equal(get(councilStore).reminder, undefined);
assert.equal(get(councilStore).coordinator, 'finance');
activateCampaign(startCampaign(game));
assert.deepEqual(get(councilStore), {});
game.turnNumber = 40;
assert(!advise('health',game,draft,previewTurn(game,draft),20).order);
console.log('PASS | six advisory fields, no automatic decisions, campaign-local seats, reminders, replay and expiry');
