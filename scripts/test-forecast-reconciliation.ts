import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { getDefaultTurnDirectives, previewTurn, simulateTurnTransitions } from '../src/lib/engine/turn-manager';
import { startCampaign } from '../src/lib/stores/campaign';
import { projectEffects } from '../src/lib/ui/panels/project-effects';
import { annotations } from '../src/lib/ui/stats/annotations';
import { historyCsv } from '../src/lib/ui/stats/dashboard';
import { buildTurnHeadlines } from '../src/lib/ui/flow/turn-headlines';
import { buildShellAlerts } from '../src/lib/ui/shell/alerts';

import { runLegalGame, phoenixPolicy, survivalEventPicker } from './endings-legal-play';
import { buildSecondaryStats } from '../src/lib/ui/shell/topbar-stats';

const state = createInitialGameState(26);
const d = getDefaultTurnDirectives();
const preview = previewTurn(state, d);
for (const [runway, tier] of [[3, 'high'], [3.1, 'warn'], [6, 'warn'], [6.1, undefined]] as const) {
  const alert = buildShellAlerts(state, { ...preview.ranges, runwayMonthsEstimated: runway }, [], () => {})
    .find(a => a.id === 'reserves-runway');
  assert.equal(alert?.severity, tier);
}
const close = simulateTurnTransitions(state, d);
const headline = buildTurnHeadlines(close).find(c => c.id === 'reserves')!;
assert.doesNotMatch(headline.body, /شهراً من الاستيراد/);
assert.match(headline.body, /استنزاف/);

const campaign = startCampaign(state);
const row = close.statistics![0];
function csv(southernPolicy: 'BLOCKADE' | 'UNCONDITIONAL_AID') {
  const directives = { ...d, southernPolicy, oligarchDecisions: { syriatel_mtn: 'NATIONALIZE_SOE' as const } };
  campaign.decisions = [{ turn: row.turn, pending: [], treasurySYP: 0, reservesUSD: 0, trust: 0, power: 0,
    action: {kind: 'turn', directives} }];
  return historyCsv([row], [annotations(row, campaign)]);
}
assert.match(csv('BLOCKADE'), /الحصار/);
assert.match(csv('UNCONDITIONAL_AID'), /مساعدات غير مشروطة/);
assert.match(csv('BLOCKADE'), /تأميم/);

const ample = createInitialGameState(42);
ample.macro.reservesUSD = 1e9;
ample.macro.politicalCapital = 200;
ample.macro.treasurySYP = 300e9;
for (const g of Object.values(ample.governorates)) {
  const withDraft = { ...d, provincialProjects: [g.strategicProject.id] };
  const rows = projectEffects(ample, withDraft, g.id);
  const settled = simulateTurnTransitions(ample, withDraft);
  assert.ok(rows.length, g.id);
  assert.equal(Number(rows.find(r => r.label.includes('التقنين'))!.after),
    Number(settled.governorates[g.id].dailyBlackoutHours.toFixed(1)));
  assert.equal(ample.governorates[g.id].strategicProject.isExecuted, false);
  if (g.strategicProject.wheatImportSavingsUSD) {
    const premium = projectEffects(ample, { ...d, wheatProcurement: 'PREMIUM_INCENTIVE' }, g.id);
    assert.equal(premium.find(r => r.label.includes('القمح'))!.delta, '');
  }
  if (g.strategicProject.mineClearancePct) {
    g.mineSaturationPct = 0;
    assert.equal(projectEffects(ample, d, g.id).find(r => r.label === 'الألغام %')!.delta, '');
  }
}
const risk = (southernPolicy: 'BLOCKADE' | 'LOCAL_VOUCHERS') => projectEffects(ample,
  { ...d, southernPolicy }, 'as_suwayda').find(r => r.label.includes('الانفصال'))!.after;
assert.notEqual(risk('BLOCKADE'), risk('LOCAL_VOUCHERS'));
const transit = projectEffects(ample, d, 'daraa').find(r => r.label.includes('العبور'))!;
assert.ok(Number(transit.after) > Number(transit.before));
ample.flags.nassibClosedTurn = ample.turnNumber;
assert.equal(projectEffects(ample, d, 'daraa').find(r => r.label.includes('العبور'))!.after, '0');
let tenths = 0;
runLegalGame(100, game => {
  for (let grid = 0; grid <= 80; grid += 5) {
    const { summary } = previewTurn(game, { ...d, gridCapExUSD: grid * 1e6 });
    const p = summary.dailyPowerHours;
    const popover = buildSecondaryStats(summary).find(entry => entry.id === 'dailyPowerHours')!;
    assert.equal(popover.hasDelta, popover.value !== popover.projected);
    const difference = Math.round(p.projected * 10) - Math.round(p.current * 10);
    if (Math.abs(difference) === 1) tenths++;
    assert.equal(p.isChanged, difference !== 0);
    assert.equal(p.delta, difference / 10);
  }
  return phoenixPolicy(game);
}, (s, _, choices) => survivalEventPicker(choices, s, 'phoenix'));
assert.ok(tenths);
console.log('PASS | reserve bands, policy CSV, all 14 project closes, dispatch tenths, import and clearance floors');
