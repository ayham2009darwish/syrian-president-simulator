import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { calculateTurnBudget } from '../src/lib/engine/budget';
import { withoutDecision } from '../src/lib/engine/decision-preview';
import { carryForward } from '../src/lib/engine/directives';
import { localIds, setLocalOrder, withLocalIds } from '../src/lib/engine/local-orders';
import { projectPortfolio } from '../src/lib/engine/project-portfolio';
import { resolveProvincialExecution } from '../src/lib/engine/revenues';
import { executeTurnLifecycle, getDefaultTurnDirectives, previewTurn } from '../src/lib/engine/turn-manager';
import { activateCampaign, currentCampaign, decodeCampaign, recordDecision, startCampaign } from '../src/lib/stores/campaign';
import { normalizeStoredDraft } from '../src/lib/stores/draft-store';
import { replayCampaign } from '../src/lib/stores/replay';
import { readDraft } from '../src/lib/stores/save-migration';
import { buildReviewGroups } from '../src/lib/ui/flow/review-items';
import { OPTION_LOCATIONS } from '../src/lib/ui/shell/section-nav';
import { sectorLines, trend } from '../src/lib/ui/stats/sectors';
import { validatePlayerLegalDirectives } from './endings-legal-play';

const state = createInitialGameState(100);
const base = { ...getDefaultTurnDirectives(), gridCapExUSD: 0 };
const ids = ['aleppo', 'idlib'];
const draft = withLocalIds(base, 'power', ids);
assert.deepEqual(draft, withLocalIds(base, 'power', ['idlib','aleppo','aleppo']));
validatePlayerLegalDirectives(state, draft);
const budget = calculateTurnBudget(state, draft);
const initial = calculateTurnBudget(state, base);
assert.equal(budget.committedUSD - initial.committedUSD, 20e6);
assert.equal(budget.committedSYP - initial.committedSYP, 6e9);
const result = executeTurnLifecycle(state, draft);
const control = executeTurnLifecycle(state, base);
const charges = result.transactions!.filter(t => t.category === 'power');
assert.equal(charges.length, 4);
for (const id of ids) {
  assert.deepEqual(charges.filter(t => t.relatedDecisionId === id).map(t => t.amount), [10e6, 3e9]);
  const relief = result.macro.energy!.reliefByProvince[id];
  assert.equal(relief, Math.min(4, control.governorates[id].dailyBlackoutHours));
  assert.equal(result.governorates[id].dailyBlackoutHours, control.governorates[id].dailyBlackoutHours - relief);
  const remaining = localIds(withoutDecision(draft, 'power_' + id), 'power');
  assert.deepEqual(remaining, ids.filter(other => other !== id));
}

const poor = structuredClone(state);
poor.macro.treasurySYP = 0;
poor.macro.reservesUSD = 20e6 + 4e9 / poor.macro.parallelRateSYP;
assert.equal(calculateTurnBudget(poor, draft).overBudget, true);
assert.deepEqual(resolveProvincialExecution(poor, draft).powerIds, ['aleppo']);
assert.equal(calculateTurnBudget(poor, setLocalOrder(draft, 'power', 'idlib', false)).overBudget, false);

state.governorates.aleppo.mineSaturationPct = 1;
state.governorates.idlib.mineSaturationPct = 5;
const combo = withLocalIds(draft,'demining', ids);
validatePlayerLegalDirectives(state, combo);
const projected = previewTurn(state, combo);
const end = executeTurnLifecycle(state, combo);
assert.equal(end.commissions.demining.clearedPoints, 6);
assert.equal(end.governorates.aleppo.mineSaturationPct, 0);
assert.equal(end.governorates.idlib.mineSaturationPct, 0);
assert.deepEqual(projected.transactions, end.transactions);
assert.equal(end.macro.treasurySYP, projected.summary.treasurySYP.projected);
assert.equal(end.macro.reservesUSD, projected.summary.reservesUSD.projected);
assert.deepEqual(projectPortfolio(state, combo).total, { usd: 35e6, syp: 12e9, grant: 0, pc: 0 });
const rows = buildReviewGroups(state, combo).flatMap(g => g.items);
assert.deepEqual(rows.filter(r => /^(power|demining)_/.test(r.id)).map(r => r.id).sort(),
  ['demining_aleppo', 'demining_idlib', 'power_aleppo', 'power_idlib']);
const cancelled = withoutDecision(combo, 'demining_idlib');
assert.deepEqual(localIds(cancelled, 'power'), ids);
assert.deepEqual(localIds(cancelled, 'demining'), ['aleppo']);
assert.equal(projectPortfolio(state, carryForward(combo)).rows.length, 0);
const project = state.governorates.aleppo.strategicProject;
const granted = structuredClone(state);
granted.macro.grantBucketUSD = 10e6;
const byGrant = projectPortfolio(granted, { ...draft, provincialProjects: [project.id, project.id] });
assert.equal(byGrant.total.grant, 10e6);
const request = { ...draft, provincialProjects: [project.id] };
assert.equal(calculateTurnBudget(granted, request).grantsByProject[project.id], 10e6);
const receipt = buildReviewGroups(granted, request).flatMap(g => g.items).find(r=>r.id==='proj_' + project.id)!;
assert.ok(receipt.note?.includes('$10M'));
assert.equal(receipt.costText, '−$' + (project.costUSD - 10e6) / 1e6 + 'M');
assert.equal(byGrant.total.usd, project.costUSD + 10e6);

const run = startCampaign(state, combo);
const restored = decodeCampaign(JSON.stringify(run));
for (const version of ['2.2', '2.3']) {
  const migrated = decodeCampaign(JSON.stringify({...run, engineVersion: version}));
  assert.equal(projectPortfolio(state, migrated.draft).rows.length, version === '2.3' ? 4 : 0);
}
const loaded = normalizeStoredDraft(restored.draft, true);
assert.deepEqual(projectPortfolio(state, loaded), projectPortfolio(state, combo));
activateCampaign(restored);
recordDecision({kind:'turn', directives: loaded}, end);
const checkpoint = decodeCampaign(JSON.stringify(currentCampaign()));
assert.equal(projectPortfolio(end, checkpoint.draft).rows.length, 0);
assert.deepEqual(replayCampaign(checkpoint).transactions, end.transactions);
for (const invalid of [{additionalPowerGovIds:['aleppo']}, {additionalPowerGovIds:['nonexistent']},
  {additionalDeminingGovIds:[null]}, {foodInspection:{province:'aleppo',action:'inspect',venue:'unknown'}},
  {additionalContracts:[{province:'aleppo',sector:'wood',builder:'local'}]}]) {
  assert.throws(() => readDraft({...combo, ...invalid}));
}
const lines = sectorLines(state, projected);
assert.equal(new Set(lines.map(l => l.id)).size, 8);
assert.ok(lines.every(l => l.projected != null && Number.isFinite(l.projected) && OPTION_LOCATIONS[l.option]));
assert.equal(trend(lines.find(l => l.id === 'health')!), 'first');
assert.equal(trend({...lines[1], current:58, projected:54.11342}), 'better');
console.log('PASS | parallel local work, shared FX, grants, cancellation, preview, restore, replay and eight sector links');
