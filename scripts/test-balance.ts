/** Shared-seed policy comparisons. Every executed action passes the same validator as the ending fixtures. */
import assert from 'node:assert/strict';
import { nationalScore, mean } from '../src/lib/engine/national-score';
import { PRNG } from '../src/lib/engine/prng';
import { taxDefaults } from '../src/lib/engine/policy';
import { getDefaultTurnDirectives } from '../src/lib/engine/turn-manager';
import type { GameState, TurnDirectives } from '../src/lib/engine/types';
import type { Sector } from '../src/lib/engine/development';
import { fitGridCapEx, phoenixPolicy, runLegalGame, survivalEventPicker, validatePlayerLegalDirectives } from './endings-legal-play';

const policies = ['fiscal', 'growth', 'industry', 'farming', 'high-spend', 'austerity', 'infrastructure',
  'borrowing', 'debt-free-policy', 'welfare', 'regional', 'independence', 'score', 'random', 'neglect'] as const;
type Strategy = typeof policies[number];
const count = Number(process.argv[2] ?? 100);
const first = Number(process.argv[3] ?? 1);
assert.ok(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(first));
const start = performance.now();

function decide(s: GameState, mode: Strategy, rng: PRNG) {
  const d = phoenixPolicy(s);
  const t = s.turnNumber;
  const provinces = Object.values(s.governorates);
  const least = provinces.slice().sort((a,b) => a.reconstructionScore - b.reconstructionScore)[0];
  const order = (ids: Sector[], period = 2, province = least.id) => {
    if ((t-1) % period === 0 && s.macro.reservesUSD > 100e6)
      d.construction = { sector: ids[((t-1) / period) % ids.length], province, builder: 'joint' };
  };
  switch (mode) {
    case 'fiscal':
      d.taxes = {...taxDefaults, personal: 4, consumption: 3}; d.credit = 'cautious'; d.wageBumpPercent = 0;
      break;
    case 'growth':
      d.corporateTaxRate = 12; d.credit = 'industry'; d.taxes = {...taxDefaults, allowance: 'export'};
      order(['logistics','telecom','software','port'], 3);
      if (t % 6 === 1) d.partner = 'jordan';
      break;
    case 'industry':
      d.credit = 'industry'; d.taxes = {...taxDefaults, allowance: 'industry'};
      order(['cement','wood','steel','furniture','machinery','electronics','auto','pharma'],2,'aleppo');
      break;
    case 'farming':
      d.wheatProcurement = 'PREMIUM_INCENTIVE'; d.credit = 'farm'; d.taxes = {...taxDefaults, allowance: 'farm'};
      order(['irrigation','mill','bakery','fertilizer'], 2, 'hama'); break;
    case 'high-spend':
      d.wageBumpPercent = 10; d.foodSubsidyLevel = 'GENEROUS';
      fitGridCapEx(s, d, 65); order(['hospital','homes','university'], 2); break;
    case 'austerity':
      d.wageBumpPercent = 0; d.foodSubsidyLevel = 'AUSTERE'; d.gridCapExUSD = 0;
      d.powerBoostGovId = null; d.provincialProjects = []; d.workforceStrategy = 'RETIRE'; break;
    case 'infrastructure':
      fitGridCapEx(s,d,45); order(['water','rail','roads','power','bridge','airport'],2); break;
    case 'borrowing': {
      const loan = s.foreignLoans.find(l=>!l.isSigned);
      if (loan) d.signedLoanIds = [loan.id];
      order(['park','refinery','power','port'], 2); break;
    }
    case 'debt-free-policy':
      d.signedLoanIds = []; d.signedFacilityIds = []; d.executedMortgageIds = [];
      d.taxes = {...taxDefaults, customs: 4}; break;
    case 'welfare':
      d.foodSubsidyLevel = 'GENEROUS'; d.credit = 'housing';
      order(['hospital','water','homes','university','waste'],2); break;
    case 'regional':
      d.powerBoostGovId = least.id;
      d.deminingPriorityId = provinces.slice().sort((a,b)=>b.mineSaturationPct-a.mineSaturationPct)[0].id;
      order(['water','roads','homes'], 3); break;
    case 'independence':
      d.dieselSmuggling = 'CRACKDOWN'; d.importMaterials = false;
      d.workforceStrategy = t % 4 === 1 ? 'RETRAIN' : 'MAINTAIN';
      order(['refinery','power','mill'], 4); break;
    case 'score':
      order(['hospital','university','waste','homes'], 3); break;
    case 'random':
      d.wageBumpPercent = 5 * rng.nextInt(0,4); d.corporateTaxRate = rng.nextInt(10,35);
      d.foodSubsidyLevel = (['STANDARD','GENEROUS','AUSTERE'] as const)[rng.nextInt(0,2)];
      fitGridCapEx(s,d,5*rng.nextInt(0,16));
      d.powerBoostGovId = rng.chance(.5) ? provinces[rng.nextInt(0,provinces.length-1)].id : null;
      break;
    case 'neglect':
      d.gridCapExUSD = 0; d.powerBoostGovId = null; d.maintainAssets = false; d.provincialProjects = []; break;
  }
  return d;
}

function simulate(mode: Strategy, seed: number) {
  const rng = new PRNG(0x7821 + seed);
  let replans = 0;
  const { state, violations, violationMessages } = runLegalGame(seed, s => {
    const d = decide(s,mode,rng);
    // Drop optional commitments in order if the UI would reject the bundle.
    const options: Partial<TurnDirectives>[] = [{}, {construction:undefined}, {signedLoanIds:[],partner:undefined},
      {deminingPriorityId:null}, {powerBoostGovId:null,provincialProjects:[]},
      {activePoliticalActions:[],oligarchDecisions:{},gridCapExUSD:0,southernPolicy:'LOCAL_VOUCHERS'}];
    for (const [i, patch] of options.entries()) {
      Object.assign(d,patch);
      try { validatePlayerLegalDirectives(s,d); }
      catch (err) {
        if (!(err instanceof Error) || !err.message.startsWith('Illegal player directives')) throw err;
        continue;
      }
      if (i) replans++;
      return d;
    }
    throw new Error('Unplayable policy at seed '+seed+', turn '+s.turnNumber);
  }, (s,_e,opts) => mode === 'random' ? opts[rng.nextInt(0,opts.length-1)] : survivalEventPicker(opts,s,'phoenix'));
  assert.equal(violations,0,violationMessages.join('\n'));
  const history = state.statistics!;
  const score = nationalScore(state);
  const region = Object.values(state.economy!.regions).map(g=>g.poverty);
  const end = state.centuryEnding?.id ?? state.failState?.type ?? 'unknown';
  const values = {
    turns:history.length, weighted:score.weighted, gdpB:state.economy!.realGDPUSD/1e9,
    power:mean(history.map(h=>h.power)), employment:mean(history.map(h=>h.jobs)),
    poverty:mean(history.map(h=>h.poverty)), povertyGap:Math.max(...region)-Math.min(...region),
    reconstruction:history.at(-1)!.restoration, stability:100-state.macro.nationalRRI,
    debtB:history.at(-1)!.debt/1e9, reservesB:state.macro.reservesUSD/1e9, replans,
    contracts:state.industry!.assets.length, loans:state.foreignLoans.filter(l=>l.isSigned).length,
  };
  assert.ok(Object.values(values).every(Number.isFinite));
  return {seed, end, values, score:state.centuryEnding?.finalScore ?? 0};
}
for (const mode of policies) {
  const runs = Array.from({length:count},(_,i)=>simulate(mode,first+i));
  const finished = runs.filter(r=>r.score);
  const scores = finished.map(r=>r.score).sort((a,b)=>a-b);
  const average = mean(scores);
  const stats = Object.fromEntries((Object.keys(runs[0].values) as (keyof typeof runs[0]['values'])[])
    .map(key=>[key,mean(runs.map(r=>r.values[key]))]));
  const outcomes = runs.reduce<Record<string,number>>((acc,r)=>{acc[r.end]=(acc[r.end]??0)+1; return acc;}, {});
  console.log(JSON.stringify({mode,count,first,finished:finished.length,outcomes,average,
    median:scores.length ? (scores[Math.floor((scores.length-1)/2)]+scores[Math.floor(scores.length/2)])/2 : null,
    sd:Math.sqrt(mean(scores.map(n=>(n-average)**2))),includingFailures:mean(runs.map(r=>r.score)),
    perfect:finished.filter(r=>r.score===100).length,
    best:finished.sort((a,b)=>b.values.weighted-a.values.weighted).slice(0,4).map(r=>[r.seed,r.values.weighted]),...stats}));
}
console.error(policies.length * count+' legal campaigns in '+((performance.now()-start)/1000).toFixed(2)+' seconds');
