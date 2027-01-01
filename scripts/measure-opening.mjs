// Run with node --import tsx scripts/measure-opening.mjs [seeds per strategy] [--ten-turn].
// No state patches. Each policy must submit a legal draft before its turn.
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline.ts';
import { getDefaultTurnDirectives, executeTurnLifecycle, previewTurn } from '../src/lib/engine/turn-manager.ts';
import { canAffordEventOption, resolveEventOption, applyUnresolvedCrisisPenalty } from '../src/lib/engine/events.ts';
import { carryForward } from '../src/lib/engine/directives.ts';
import { calculateTurnBudget } from '../src/lib/engine/budget.ts';
import { publicDebt } from '../src/lib/engine/public-debt.ts';
import { setDifficulty } from '../src/lib/engine/policy.ts';
import { checkFailStates } from '../src/lib/engine/fail-states.ts';
import { validatePlayerLegalDirectives as validate, survivalEventPicker } from './endings-legal-play.ts';
import { cloneGameState } from '../src/lib/engine/state-clone.ts';

const count = Number(process.argv[2] ?? 100);
assert(Number.isSafeInteger(count) && count > 0);
const moderate = {personal:4, consumption:3, customs:0, property:0, allowance:'none'};
const higher = {personal:6, consumption:5, customs:4, property:3, allowance:'none'};

function legal(game, draft) {
  try { validate(game, draft); return true; }
  catch (error) {
    if (!error.message.startsWith('Illegal player directives')) throw error;
    return false;
  }
}

function policy(game, carried, mode) {
  const turn = game.turnNumber;
  const d = structuredClone(carried);
  if (mode !== 'base') {
    d.corporateTaxRate = 25;
    d.telecomExciseRate = mode === 'pace' ? 20 : mode === 'supported' && turn <= 6 ? 30 : 25;
    d.taxes = mode === 'steady' || (mode === 'supported' && turn <= 6) ? higher : moderate;
    d.activePoliticalActions = ['CABINET_HEARING'];
    if (!game.enactedDecrees.includes('ANTI_CORRUPTION_COMMISSION')) {
      d.activePoliticalActions.push('ANTI_CORRUPTION_COMMISSION');
    }
    const floor = turn <= 6 ? 30 : 15;
    if (turn > 1 && game.macro.systemicCorruption >= 20 && calculateTurnBudget(game,d).remainingPC >= floor + 12) {
      d.activePoliticalActions.push('SMUGGLING_BORDER_SWEEP');
    }
    const queue = Object.values(game.governorates).map(g => g.strategicProject)
      .filter(p => p && !p.isExecuted).sort((a,b) => a.costUSD - b.costUSD);
    for (const project of queue) {
      const proposed = {...d, provincialProjects: [project.id]};
      const plan = calculateTurnBudget(game,proposed);
      if (plan.remainingPC >= floor && plan.remainingUSD >= 35e6 && legal(game,proposed)) {
        d.provincialProjects = proposed.provincialProjects;
        break;
      }
    }
    if (mode !== 'pace' && turn === 1) d.activePoliticalActions.push('OPPOSITION_SEATS','UNITY_SPEECH');
  }
  for (const change of [{powerBoostGovId:null}, {provincialProjects:[]}, {gridCapExUSD:0},
    {southernPolicy:'LOCAL_VOUCHERS'}, {oligarchDecisions:{}}, {activePoliticalActions:[]}]) {
    if (legal(game,d)) break;
    Object.assign(d,change);
  }
  validate(game,d);
  return d;
}

function simulate(mode, seed, level = 'normal', sample = null) {
  let game = createInitialGameState(seed);
  setDifficulty(game,level);
  let carried = getDefaultTurnDirectives();
  const result = { reached7:0, blocked7:0, mediation:0, nonnegative10:0, completed:0 };
  for (let turn=1; turn<=(sample ? 10 : 40) && !game.isGameOver; turn++) {
    assert.equal(game.turnNumber,turn);
    assert.equal(game.activeEvents.length,0);
    const draft = policy(game, carried, mode);
    const next = executeTurnLifecycle(game,draft);
    if (seed === 1) {
      const preview = previewTurn(game,draft);
      assert.deepEqual(next.transactions,preview.transactions);
      assert.deepEqual(next.lastTurnAudit,preview.audit);
    }
    if (turn === 10 && next.macro.treasurySYP >= 0) result.nonnegative10++;
    if (sample) {
      // Before the next period's event. Survivors are counted explicitly.
      if (turn === 1 || turn === 2 || turn === 6 || turn === 10) {
        const { macro, economy, governorates } = next;
        sample.push({
          turn, cashB: macro.treasurySYP / 1e9, interestB: next.lastTurnAudit.overdraftInterestSYP / 1e9,
          pc: macro.politicalCapital, poverty: economy.povertyPct, growth: economy.growthPct,
          powerHours: macro.dailyPowerHours, health: economy.healthPct, education: economy.educationPct,
          totalDebtB: publicDebt(macro).total / 1e9,
          projects: Object.values(governorates).filter(g => g.strategicProject?.isExecuted).length,
        });
      }
      if (turn === 10) break;
    }
    game = next;
    carried = carryForward(draft);
    while (!game.isGameOver && game.activeEvents.length) {
      const event = game.activeEvents[0];
      const options = event.options.filter(o => canAffordEventOption(game,o).ok);
      const safe = !['base','pace'].includes(mode) && game.turnNumber <= 6 ?
        options.filter(o => game.macro.politicalCapital - o.costPC >= 20 && game.macro.reservesUSD - o.costUSD >= 50e6) : [];
      const option = options.length && survivalEventPicker(safe.length ? safe : options,game,'phoenix');
      if (event.id === 'event_s01_lajat_siege') {
        result.reached7++;
        if (!option) result.blocked7++;
        if (option?.id === 'opt_civil_mediation') result.mediation++;
      }
      game = cloneGameState(game);
      if (option) resolveEventOption(game,event.id,option.id);
      else applyUnresolvedCrisisPenalty(game,event.id);
      assert(!game.activeEvents.some(c => c.id === event.id));
      const failure = checkFailStates(game);
      if (failure.isFailed) { game.isGameOver = true; game.failState = failure; }
    }
  }
  if (game.centuryEnding) result.completed++;
  return result;
}

function measureTenTurns() {
  for (const level of ['sandbox','easy','normal','hard','realistic']) {
    for (const mode of ['base','guided','steady','supported']) {
      const sample = [];
      for (let seed = 1; seed <= count; seed++) simulate(mode, seed, level, sample);
      for (const turn of [1,2,6,10]) {
        const rows = sample.filter(row => row.turn === turn);
        const averages = {};
        if (rows.length) for (const key of Object.keys(rows[0])) {
          if (key === 'turn') continue;
          const mean = rows.reduce((sum,row) => sum + row[key],0) / rows.length;
          assert(Number.isFinite(mean));
          averages[key] = Number(mean.toFixed(2));
        }
        console.log(JSON.stringify({ level, mode, count, turn, closed: rows.length,
          covered: rows.filter(row => row.cashB >= 0).length, averages }));
      }
    }
  }
}

if (process.argv.includes('--ten-turn')) measureTenTurns();
else for (const mode of ['base','pace','guided','steady','supported']) {
  const totals = {};
  for (let seed=1; seed<=count; seed++) {
    for (const [k,v] of Object.entries(simulate(mode,seed))) totals[k] = (totals[k] ?? 0) + v;
  }
  console.log(JSON.stringify({mode,count,...totals}));
}
