/** Complete seeded campaigns through the same preview, store, save and replay paths as the UI. */
import assert from 'node:assert/strict';
import { BASELINE_GOVERNORATES } from '../src/lib/engine/constants';
import { builders, quoteContract, sectors, type Asset } from '../src/lib/engine/development';
import { canAffordEventOption } from '../src/lib/engine/events';
import { ACCOUNT_NAMES } from '../src/lib/engine/ledger';
import { nationalScore } from '../src/lib/engine/national-score';
import { LOCAL_GRID } from '../src/lib/engine/energy';
import { previewTurn } from '../src/lib/engine/turn-manager';
import type { GameState, TurnDirectives } from '../src/lib/engine/types';
import { currentCampaign, decodeCampaign } from '../src/lib/stores/campaign';
import { gameStore } from '../src/lib/stores/game-store';
import { mainRecords } from '../src/lib/stores/main-records';
import { replayCampaign } from '../src/lib/stores/replay';
import { phoenixPolicy, survivalEventPicker, validatePlayerLegalDirectives } from './endings-legal-play';

function finite(x: unknown, path: string) {
  if (typeof x === 'number') assert.ok(Number.isFinite(x), path);
  if (typeof x === 'object' && x !== null) {
    for (const [k, v] of Object.entries(x)) finite(v, path + '.' + k);
  }
}

function bounded(n: number, upper: number) {
  assert.ok(n >= 0 && n <= upper, n + ' outside [0, ' + upper + ']');
}

function close(a: number, b: number, label: string) {
  assert.ok(Math.abs(a - b) < .005, label + ' ' + a + ' vs ' + b);
}

type Account = keyof typeof ACCOUNT_NAMES;
function balance(s: GameState, key: Account) {
  return key === 'overdraftSYP' ? Math.max(0, -s.macro.treasurySYP) : s.macro[key] ?? 0;
}

// A turn opens a new journal. A crisis appends to the signed turn receipt.
function transition(before: GameState, after: GameState, event = false) {
  finite(after, 'state');
  const prefix = event ? before.transactions! : [];
  const all = after.transactions!;
  assert.deepEqual(all.slice(0, prefix.length), prefix);
  assert.equal(new Set(all.map(r => r.id)).size, all.length);
  const rows = all.slice(prefix.length);
  for (const key of Object.keys(ACCOUNT_NAMES) as Account[]) {
    let running = balance(before, key);
    for (const row of rows.filter(r => r.account === key)) {
      assert.equal(row.turn, before.turnNumber);
      assert.ok(row.amount > 0 && row.account.endsWith(row.currency));
      assert.notEqual(row.source === key, row.destination === key);
      close(running, row.balanceBefore, key);
      running += row.destination === key ? row.amount : -row.amount;
      close(running, row.balanceAfter, key);
    }
    close(running, balance(after, key), key);
  }
  bounded(after.macro.systemicCorruption, 100);
  for (const m of Object.values(after.ministries)) bounded(m.competence, 100);
  for (const g of Object.values(after.governorates)) {
    assert.ok(Number.isSafeInteger(g.population) && g.population >= 0);
    bounded(g.skilledLaborCount, g.population);
    bounded(g.mineSaturationPct, 100);
    bounded(g.dailyBlackoutHours, 24);
    bounded(g.reconstructionScore, 1);
    bounded(g.unrepairedDamageUSD, g.totalCapitalUSD + (g.newCapitalUSD ?? 0));
    assert.equal(g.unrepairedDamageUSD + g.repairedCapitalUSD!,
      BASELINE_GOVERNORATES[g.id].unrepairedDamageUSD + (g.additionalDamageUSD ?? 0));
  }
}

function checkTurn(before: GameState, d: TurnDirectives, view: ReturnType<typeof previewTurn>, s: GameState) {
  transition(before, s);
  const { macro: m, economy: e, industry: i, workforce: w, lastMigrationReport: migration } = s;
  assert.ok(e && i && w && migration && m.energy);
  assert.deepEqual(view.transactions, s.transactions);
  assert.deepEqual(view.audit, s.lastTurnAudit);
  assert.deepEqual(view.economy, e);
  assert.deepEqual(view.industry, i);
  assert.deepEqual(view.relations, s.relations);
  assert.deepEqual(view.summary.energy, m.energy);
  assert.deepEqual(view.summary.migrationFlows, migration.flows);
  for (const key of ['treasurySYP', 'reservesUSD', 'dailyPowerHours', 'parallelRateSYP', 'systemicCorruption',
    'civicTrust', 'civilServiceHeadcount', 'taxCompliancePct', 'nationalRRI', 'politicalCapital',
    'sovereignDebtUSD', 'm2MoneySupplySYP', 'sovereignLeverage'] as const) {
    assert.equal(view.summary[key].projected, m[key], key);
  }
  assert.ok(m.parallelRateSYP > 0);
  assert.equal(m.annualInflationPct, e.inflationPct);
  close(e.priceIndex, (before.economy?.priceIndex ?? 1) * Math.sqrt(1 + e.inflationPct / 100), 'prices');
  const grid = m.energy;
  const generation = grid.gasMW + grid.oilMW + grid.hydroMW + grid.solarMW + grid.windMW + grid.batteryMW + grid.importsMW;
  close(grid.availableMW, Math.min(generation, grid.transmissionMW, grid.distributionMW) * (1 - grid.technicalLoss), 'MW');

  const population = (game: GameState) => Object.values(game.governorates).reduce((n,g) => n + g.population, 0);
  assert.equal(e.population, population(s));
  assert.equal(e.population, population(before) + e.naturalIncrease + migration.totalReturnees);
  assert.equal(e.availableReturns + migration.totalReturnees, before.economy?.availableReturns ?? 4e6);
  assert.equal(migration.flows.reduce((n,f) => n + f.count, 0), migration.totalDisplacedMigrants);
  close(Object.values(e.regions).reduce((n,r) => n + r.gdpUSD, 0), e.realGDPUSD, 'GDP');
  bounded(e.participationPct, 100);
  bounded(e.employmentPct, 100);
  for (const unit of w.units) bounded(unit.actualEmployees, unit.authorizedPositions);
  const publicJobs = w.units.reduce((n,u) => n + u.actualEmployees, 0);
  assert.equal(publicJobs + w.uncheckedDuplicates, m.civilServiceHeadcount);
  assert.ok(publicJobs + i.jobs <= e.population * e.participationPct * e.employmentPct / 10000);

  const prior = before.industry?.assets ?? [];
  assert.equal(i.assets.length, prior.length + Number(!!d.construction));
  assert.equal(new Set(i.assets.map(a => a.id)).size, i.assets.length);
  assert.equal(i.jobs, i.assets.reduce((n,a) => n + a.employed, 0));
  for (const a of i.assets) {
    bounded(a.employed, sectors[a.sector].jobs);
    bounded(a.progress, a.duration);
    if (a.progress < a.duration) assert.equal(a.employed + a.output, 0);
  }
  assert.ok(Object.values(i.inventory).every(n => Number.isSafeInteger(n) && n >= 0));
  // In the domestic food chain, no imports can replenish a missing batch.
  if (d.importMaterials === false) {
    assert.equal(i.importedUSD, 0);
    const output = (sector: string) => i.assets.filter(a => a.sector === sector).reduce((n,a) => n + a.output, 0);
    const delta = (item: string) => (i.inventory[item] ?? 0) - (before.industry?.inventory[item] ?? 0);
    assert.equal(delta('flour'), output('mill') - output('bakery'));
    const available = (before.industry?.inventory.bread ?? 0) + output('bakery');
    const demandCap = Math.floor((500e6 + (24 - m.dailyPowerHours) * 3e6) / 50_000);
    assert.equal(i.breadConsumed, Math.min(available, demandCap));
    assert.equal(delta('bread') + i.breadConsumed!, output('bakery'));
  }
  const rows = s.transactions!;
  assert.ok(rows.some(r => r.category === 'taxes' && r.destination === 'treasurySYP'));
  const spending = (key: Account, category: string) => rows.filter(r => r.category === category && r.source === key)
    .reduce((n,r) => n + r.amount, 0);
  const projects = Object.values(before.governorates).map(g => g.strategicProject)
    .filter(p => p && d.provincialProjects.includes(p.id));
  assert.equal(spending('reservesUSD', 'projects') + spending('grantBucketUSD', 'projects'),
    projects.reduce((n,p) => n + p!.costUSD, 0));
  assert.equal(spending('treasurySYP', 'projects'), projects.reduce((n,p) => n + p!.costSYP, 0));
  const bid = quoteContract(before, d.construction);
  assert.equal(spending('reservesUSD', 'development'), bid?.costUSD ?? 0);
  assert.equal(spending('treasurySYP', 'development'), bid?.costSYP ?? 0);
  assert.equal(spending('reservesUSD', 'materials'), i.importedUSD);
  assert.equal(spending('reservesUSD', 'machinery'), i.upkeepUSD);
  assert.equal(rows.filter(r => r.source === 'output').reduce((n,r) => n + r.amount, 0), i.soldUSD);

  for (const g of Object.values(s.governorates)) {
    const old = before.governorates[g.id];
    bounded(e.regions[g.id].employmentPct, 100);
    close(view.summary.provincialPowerHours[g.id], 24 - g.dailyBlackoutHours, g.id);
    const p = g.strategicProject;
    if (p) assert.equal(p.isExecuted, old.strategicProject!.isExecuted || d.provincialProjects.includes(p.id));
    const completed: Asset[] = i.assets.filter(a => a.province === g.id && a.duration === a.progress &&
      !prior.some(b => b.id === a.id && b.progress === b.duration));
    const commissioned = completed.reduce((n,a) => n + Math.round(a.priceUSD * builders[a.builder].quality), 0);
    assert.equal((g.newCapitalUSD ?? 0) - (old.newCapitalUSD ?? 0),
      commissioned + (d.powerBoostGovId === g.id ? LOCAL_GRID.costUSD : 0));
  }
  assert.equal(s.statistics?.length, before.turnNumber);
  assert.equal(s.scoreHistory?.rows.length, before.turnNumber);
}

function roundTrip() {
  const run = currentCampaign();
  const raw = JSON.stringify(run);
  const loaded = decodeCampaign(raw);
  assert.deepEqual(loaded, JSON.parse(raw));
  gameStore.restore(loaded);
}

function play(seed: number, farm: boolean) {
  gameStore.restart(seed);
  const baseline = mainRecords.getCounter('lifetimeTurns');
  const sectors = farm ? ['mill','bakery','irrigation'] as const : ['cement','materials','power'] as const;
  const projects = new Set<string>();
  let options = 0, trade = 0, totalBread = 0, consumed = 0;
  for (let turn = 1; turn <= 40; turn++) {
    const before = currentCampaign().game;
    assert.equal(before.isGameOver, false);
    assert.equal(before.turnNumber, turn);
    const d = phoenixPolicy(before);
    d.importMaterials = !farm;
    d.credit = farm ? 'farm' : 'industry';
    d.taxes = { personal: 4, consumption: 2, customs: 3, property: 1, allowance: d.credit };
    if (turn % 6 === 2) d.partner = 'jordan';
    if (turn % 3 === 1) d.construction = {
      sector: sectors[((turn - 1) / 3) % sectors.length], province: farm ? 'hama' : 'aleppo', builder: 'joint',
    };
    validatePlayerLegalDirectives(before, d);
    for (const id of d.provincialProjects) {
      assert.ok(!projects.has(id));
      projects.add(id);
    }
    const snapshot = structuredClone({ before, d });
    const view = previewTurn(before, d);
    finite(view, 'preview');
    assert.deepEqual({ before, d }, snapshot);
    gameStore.commitTurn(d);
    const run = currentCampaign();
    checkTurn(before, d, view, run.game);
    totalBread += run.game.industry!.assets.filter(a => a.sector === 'bakery').reduce((n,a) => n + a.output, 0);
    consumed += run.game.industry!.breadConsumed ?? 0;
    trade += run.game.transactions!.filter(r => r.source === 'trade').length;
    while (run.game.activeEvents.length) {
      const open = run.game;
      const event = open.activeEvents[0];
      const choices = event.options.filter(o => canAffordEventOption(open, o).ok);
      if (choices.length) {
        const option = survivalEventPicker(choices, open, 'phoenix');
        gameStore.chooseEventOption(event.id, option.id);
        options++;
      } else gameStore.triggerUnresolvedCrisisPenalty(event.id);
      assert.equal(run.game.flags['event_resolved_' + event.id], 1);
      assert.equal(run.game.activeEvents.length, open.activeEvents.length - 1);
      transition(open, run.game, true);
    }
    if (turn === 20 || turn === 40) roundTrip();
  }

  const run = currentCampaign();
  const s = run.game;
  assert.ok(options > 0 && trade > 0 && projects.size > 0 && s.industry!.jobs > 0);
  if (farm) {
    assert.ok(totalBread > 0 && consumed > 0);
    assert.equal(s.industry!.inventory.bread, totalBread - consumed);
  }
  assert.ok(s.isGameOver && s.centuryEnding && s.runMeta?.recorded);
  assert.equal(s.centuryEnding.finalScore, nationalScore(s).finalScore);
  assert.equal(mainRecords.getCounter('lifetimeTurns'), baseline + 40);
  const runs = mainRecords.getRunsSnapshot();
  const unlocked = mainRecords.getUnlockedSnapshot();
  assert.ok(Object.keys(unlocked).length > 0);
  assert.equal(runs.filter(r => r.id === s.runMeta!.runId).length, 1);
  const replay = replayCampaign(run);
  finite(replay, 'replay');
  // Detached replay does not record another leaderboard entry.
  assert.equal(replay.runMeta?.recorded, false);
  assert.deepEqual(JSON.parse(JSON.stringify(replay)), { ...s, runMeta: { ...s.runMeta, recorded: false } });
  assert.equal(mainRecords.getCounter('lifetimeTurns'), baseline + 40);
  assert.deepEqual(mainRecords.getUnlockedSnapshot(), unlocked);
  assert.deepEqual(mainRecords.getRunsSnapshot(), runs);
  console.log({ seed, turns: 40, options, trade, projects: projects.size, contracts: s.industry!.assets.length,
    ending: s.centuryEnding.id, score: s.centuryEnding.finalScore });
}

play(26, false);
play(9431, true);
console.log('Full campaigns, previews, conservation, checkpoint reload and deterministic replay passed.');
