import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { ALL_EVENTS } from '../src/lib/engine/deck';
import { getDefaultTurnDirectives, simulateTurnTransitions } from '../src/lib/engine/turn-manager';
import { startCampaign } from '../src/lib/stores/campaign';
import { annotations } from '../src/lib/ui/stats/annotations';
import { changeText, csv, historyCsv, metrics, period, plot, regionalCsv, regionalData, regionMetrics, yearAgo } from '../src/lib/ui/stats/dashboard';

const game = createInitialGameState(26);
const campaign = startCampaign(game);
const d = { ...getDefaultTurnDirectives(), wageBumpPercent: 10, credit: 'farm' as const };
let result = game;
for (let turn = 1; turn <= 4; turn++) {
  result.turnNumber = turn;
  result = simulateTurnTransitions(result, d);
}
const rows = result.statistics!;
assert.equal(metrics.length, 21);
assert.deepEqual(rows.map(row => row.turn), [1,2,3,4]);
assert.equal(period(1), 'الحصاد 2027');
assert.equal(period(4), 'الشتاء 2028');
assert.equal(yearAgo(rows, 4), rows[1]);
assert.equal(yearAgo(rows.slice(2), 4), undefined);
assert.equal(changeText(-50, -100), '+50%');
assert.equal(changeText(-100, 50), '-300%');
assert.equal(changeText(0, 0), '—');
assert.equal(changeText(10), '—');
assert.equal(plot([0,0], 200, 120).points[1].y, 60);
assert.equal(plot([-1,1], 200, 120).zero, 60);
assert.equal(plot([0], 200, 120).points[0].x, 100);
assert.equal(new Set(plot([23.111, 23.112], 200, 120).ticks.map(t => t.text)).size, 5);

const event = ALL_EVENTS.find(card => card.options.length)!;
const receipt = { turn: 1, pending: [], treasurySYP: game.macro.treasurySYP, reservesUSD: game.macro.reservesUSD - 123, trust: 0, power: 0 };
campaign.decisions.push(
  { ...receipt, action: { kind: 'option', eventId: event.id, optionId: event.options[0].id } },
  { ...receipt, action: { kind: 'turn', directives: d } },
);
const notes = rows.map(row => annotations(row, campaign));
assert.match(notes[0][0], /نقص 123 دولار/);
assert.ok(notes[0].includes('زيادة الأجور 10%'));
assert.ok(notes[0].includes('ائتمان · الزراعة'));
assert.ok(notes[1].includes('الأجور'));
const history = historyCsv(rows, notes);
assert.ok(history.startsWith('\uFEFF'));
assert.ok(history.includes(String(rows.at(-1)!.gdp)));
assert.ok(history.includes('زيادة الأجور 10%'));
assert.equal(csv([['=HYPERLINK()', 'a"b', -5]]), '\uFEFF"\'=HYPERLINK()","a""b",-5');

assert.equal(regionMetrics.length, 15);
const data = regionalData(result.economy!.regions, result.governorates, 'gdpUSD');
assert.equal(data.length, 14);
assert.ok(data.every((d,i) => !i || d.region.gdpUSD <= data[i-1].region.gdpUSD));
assert.equal(regionalCsv(data, 4, false).split('\r\n').length, 15);
assert.ok(regionalCsv(data, 4, true).includes('توقّعات المسوّدة'));
console.log('Dashboard history, comparisons, decisions and exports passed.');
