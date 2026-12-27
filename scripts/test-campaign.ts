import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { ALL_EVENTS } from '../src/lib/engine/deck';
import { getDefaultTurnDirectives } from '../src/lib/engine/turn-manager';
import { decodeCampaign, loadCampaign } from '../src/lib/stores/campaign';
import { CAMPAIGN_KEY, LEGACY_GAME, LEGACY_DRAFT } from '../src/lib/stores/save-migration';

const raw = new Map<string, string>();
const storage = {
  getItem(key: string) { return raw.get(key) ?? null; },
  setItem(key: string, value: string) { raw.set(key, value); }
};
const game = createInitialGameState(42);
game.turnNumber = 10;
game.macro.civilServiceHeadcount = 604_125;
game.macro.civilServiceWageSYP = 19_602;
game.activeEvents = [ALL_EVENTS[2], ALL_EVENTS[8]];
game.governorates.aleppo.strategicProject!.isExecuted = true;
const draft = { ...getDefaultTurnDirectives(), wageBumpPercent: 120, workforceStrategy: 'PRUNE_CIVIL_SERVICE' };
const legacy = JSON.stringify(game);
raw.set(LEGACY_GAME, legacy);
raw.set(LEGACY_DRAFT, JSON.stringify(draft));
const upgraded = loadCampaign(storage);
assert.equal(upgraded.game.macro.civilServiceHeadcount, 604_125);
assert.equal(upgraded.game.macro.civilServiceWageSYP, 19_602);
assert.equal(upgraded.draft.wageBumpPercent, 0);
assert.equal(upgraded.draft.workforceStrategy, 'MAINTAIN');
assert.deepEqual(upgraded.game.activeEvents.map(e => e.id), game.activeEvents.map(e => e.id));
assert.equal(upgraded.decisions.length, 0);
assert.equal(upgraded.initial.turnNumber, 10);
const committed = JSON.stringify(upgraded);
raw.set(CAMPAIGN_KEY, committed);
assert.equal(JSON.stringify(loadCampaign(storage)), committed, 'Repeated loads must not remigrate existing projects');
assert.equal(raw.get(LEGACY_GAME), legacy);
assert.equal(raw.get(LEGACY_DRAFT), JSON.stringify(draft));
for (const bad of ['{', '{}', '{"schema":3}', '{"__proto__":{}}',
  JSON.stringify({ ...upgraded, game: { ...game, activeEvents: [{ id: 'missing' }] } }),
  JSON.stringify({ ...upgraded, draft: { ...draft, signedLoanIds: [null] } }),
  JSON.stringify({ ...upgraded, initial: { ...game, seed: 104 } })
]) {
  assert.throws(() => decodeCampaign(bad));
  raw.set(CAMPAIGN_KEY, bad);
  assert.throws(() => loadCampaign(storage));
  assert.equal(raw.get(CAMPAIGN_KEY), bad);
}
console.log('Campaign migration, pending order, malformed inputs and idempotence passed.');

// An executed legacy project has already awarded its service bonus.
{
  const { readGame } = await import('../src/lib/stores/save-migration');
  const legacy = createInitialGameState(21);
  const a = legacy.governorates.aleppo;
  a.strategicProject!.isExecuted = true;
  delete a.repairedCapitalUSD;
  a.reconstructionScore = 0.6;
  const migrated = readGame(legacy, true);
  assert.equal(migrated.governorates.aleppo.unrepairedDamageUSD, 30_060_000_000);
  assert.equal(readGame(migrated).governorates.aleppo.reconstructionScore, 0.6);
  assert.equal(migrated.governorates.aleppo.unrepairedDamageUSD, 30_060_000_000);
}
// Simulate a reload while the second event is pending. Replaying a prefix
// must re-create exactly that pending card without granting any achievements.
import { startCampaign, activateCampaign } from '../src/lib/stores/campaign';
import { gameStore } from '../src/lib/stores/game-store';
import { mainRecords } from '../src/lib/stores/main-records';
import { branchCampaign, replayCampaign } from '../src/lib/stores/replay';
import { canAffordEventOption } from '../src/lib/engine/events';
Object.assign(upgraded.game.macro, { civicTrust: 90, politicalCapital: 120, nationalRRI: 10, reservesUSD: 5e9 });
const run = startCampaign(structuredClone(upgraded.game));
gameStore.restore(run);
const card = run.game.activeEvents[0];
const option = card.options.find(o => canAffordEventOption(run.game, o).ok)!;
assert.ok(option);
gameStore.chooseEventOption(card.id, option.id);
assert.equal(run.game.activeEvents.length, 1);
const saved = decodeCampaign(JSON.stringify(run));
gameStore.restore(saved);
gameStore.triggerUnresolvedCrisisPenalty(saved.game.activeEvents[0].id);
assert.equal(saved.game.activeEvents.length, 0);
gameStore.commitTurn(getDefaultTurnDirectives());
const lifetime = mainRecords.getCounter('lifetimeTurns');
const again = decodeCampaign(JSON.stringify(saved));
assert.deepEqual(replayCampaign(again).macro, again.game.macro);
assert.equal(mainRecords.getCounter('lifetimeTurns'), lifetime);
const branch = branchCampaign(again, 1);
assert.deepEqual(branch.game.activeEvents.map(e => e.id), run.game.activeEvents.map(e => e.id));
assert.notEqual(branch.game.runMeta?.runId, again.game.runMeta?.runId);
assert.equal(again.decisions.length, 3);
again.ironman = true;
assert.throws(() => branchCampaign(again, 1));
again.decisions[0].power++;
assert.throws(() => replayCampaign(again), /الكهرباء/);
const generated = startCampaign(createInitialGameState(9431));
gameStore.restore(generated);
gameStore.commitTurn(getDefaultTurnDirectives());
assert.deepEqual(replayCampaign(generated).activeEvents, generated.game.activeEvents);
activateCampaign(saved);
console.log('Seeded draw, ordered replay, divergent checkpoints, branches and Ironman passed.');
{
  const { executeTurnLifecycle } = await import('../src/lib/engine/turn-manager');
  const next = executeTurnLifecycle(createInitialGameState(23), { ...getDefaultTurnDirectives(),
    partner: 'iraq', construction: { province: 'aleppo', sector: 'wood', builder:'local' } });
  const archive = startCampaign(next);
  assert.deepEqual(decodeCampaign(JSON.stringify(archive)).game.industry, next.industry);
  for (const changes of [{relations:{deals:[{}]}}, {economy:{regions:{}}},
    {industry:{...next.industry,assets:[{...next.industry!.assets[0],sector:'unknown'}]}},
    {statistics:[{turn:0}]}]) {
    assert.throws(()=>decodeCampaign(JSON.stringify({...archive, game:{...next,...changes}})));
  }
  for (const draft of [{construction:{sector:'missing'}},{credit:'unknown'},{taxes:{personal:100}}]) {
    assert.throws(()=>decodeCampaign(JSON.stringify({...archive,draft})));
  }
  console.log('Invalid contracts, credit, accounts, regional data and history rejected.');
}
