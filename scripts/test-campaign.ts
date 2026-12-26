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
