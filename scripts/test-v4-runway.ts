import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { setDifficulty } from '../src/lib/engine/policy';
import { getDefaultTurnDirectives, previewTurn, simulateTurnTransitions } from '../src/lib/engine/turn-manager';
import { buildTurnHeadlines } from '../src/lib/ui/flow/turn-headlines';
import { reserveRunway } from '../src/lib/ui/reserve-runway';
import { buildShellAlerts } from '../src/lib/ui/shell/alerts';

// Exercise the exact case from the phone and distinguish a 99-month ceiling
// from no net drain. Two different caps apply to months and full turns.
const game = createInitialGameState(20241208);
setDifficulty(game, 'sandbox');
for (const [auctionM, months, turns, severity] of [
  [0, 'يرتفع', 'يرتفع', undefined],
  [31, '99 شهراً فأكثر', '99 دوراً فأكثر', undefined],
  [40, '99 شهراً فأكثر', '54 دوراً', undefined],
  [100, '38.4 شهر', '6 أدوار', undefined],
  [300, '5.4 شهر', 'أقل من دور', 'warn'],
  [512, '0.4 شهر', 'أقل من دور', 'high'],
] as const) {
  const d = { ...getDefaultTurnDirectives(), dollarAuctionUSD: auctionM * 1e6 };
  const p = previewTurn(game, d);
  const reserves = p.summary.reservesUSD;
  const forecast = reserveRunway(reserves.projected, reserves.delta, p.ranges.runwayMonthsEstimated);
  const committed = simulateTurnTransitions(game, d);
  const audit = committed.lastTurnAudit!;
  const receipt = reserveRunway(committed.macro.reservesUSD, audit.netUSDDelta, audit.runwayMonths, audit.runwayTurnsEstimate);
  const headline = buildTurnHeadlines(committed).find(c => c.id === 'reserves')!;
  const alert = buildShellAlerts(game, p.ranges, [], () => {}, reserves).find(a => a.id === 'reserves-runway');
  assert.equal(forecast.months, months);
  assert.equal(receipt.months, forecast.months);
  assert.equal(receipt.turns, turns);
  assert.ok(headline.body.includes(forecast.detail));
  assert.equal(alert?.severity, severity);
  if (alert) assert.ok(alert.detail.includes(months));
  if (!auctionM) assert.doesNotMatch(headline.body, /99 شهراً/);
}

assert.equal(reserveRunway(10, 0, 99).months, 'ثابت');
assert.equal(reserveRunway(9896, -600, 99).months, 'نحو 99 شهراً');
assert.equal(reserveRunway(1, -10000, 0.1, 0).months, 'أقل من 0.1 شهر');
assert.equal(reserveRunway(0, -10000, 0.1, 0).months, 'نافد');
assert.equal(reserveRunway(0, 0, 99, 99).turns, 'نافد');
for (const invalid of [NaN, Infinity, -Infinity]) {
  assert.equal(reserveRunway(invalid, 0, 99).months, 'غير متاح');
  assert.equal(reserveRunway(10, invalid, 99).months, 'غير متاح');
  assert.equal(reserveRunway(10, -1, invalid).months, 'غير متاح');
}
const base = previewTurn(game, getDefaultTurnDirectives());
const dry = { ...base.summary.reservesUSD, projected: 0, delta: 0 };
const exhausted = buildShellAlerts(game, base.ranges, [], () => {}, dry).find(a => a.id === 'reserves-runway');
assert.equal(exhausted?.severity, 'high');
assert.match(exhausted!.title, /نفاد/);
console.log('Reserve runway labels, headline, alerts and receipts passed');
