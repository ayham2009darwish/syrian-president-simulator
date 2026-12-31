import assert from 'node:assert/strict';
import { get } from 'svelte/store';
import { canAffordEventOption } from '../src/lib/engine/events';
import { previewTurn } from '../src/lib/engine/turn-manager';
import { currentCampaign } from '../src/lib/stores/campaign';
import { comparisonRows, draftComparison, largestCashChanges } from '../src/lib/stores/draft-comparison';
import { draftStore, previewStore } from '../src/lib/stores/draft-store';
import { gameStore } from '../src/lib/stores/game-store';

function reset() {
  gameStore.restart(42);
  draftStore.reset();
}

reset();
const opening = get(gameStore);
const before = structuredClone(opening);
const initial = get(previewStore);
const unsubscribe = draftComparison.subscribe(() => {});
assert(draftComparison.save());
unsubscribe(); // close the review, edit, then reopen it
draftStore.setField('corporateTaxRate', 25);
draftStore.togglePoliticalAction('ANTI_CORRUPTION_COMMISSION');
const active = get(previewStore);
const saved = get(draftComparison)!;
assert.deepEqual(saved.forecast, initial);
const rows = comparisonRows(saved.forecast, active, 'healthPct');
assert.equal(rows.length, 4);
assert.deepEqual(rows[0].values, [
  initial.staffing.treasury / 1e9, active.staffing.treasury / 1e9,
  (active.staffing.treasury - initial.staffing.treasury) / 1e9,
]);
assert.equal(rows[1].values![2], (active.summary.reservesUSD.projected - initial.summary.reservesUSD.projected) / 1e6);
assert.equal(rows[2].values![2], -15);
assert.equal(rows[3].values![1], active.economy!.healthPct);
assert.equal(comparisonRows(initial, active, 'dailyPowerHours')[3].values![1], active.summary.dailyPowerHours.projected);
assert.equal(comparisonRows(initial, { ...active, economy: undefined }, 'educationPct')[3].values, null);
assert.equal(comparisonRows(initial, active, '').length, 3);

const ranked = largestCashChanges(initial.transactions, active.transactions, opening.macro.parallelRateSYP);
assert.equal(ranked.length, 2);
assert.equal(ranked[0].category, 'corporate');
assert(ranked[0].delta > 0);
assert.deepEqual(largestCashChanges(initial.transactions, initial.transactions, 100), []);
const loan = previewTurn(opening, { ...saved.draft, signedLoanIds: ['loan_imf_wb'], corporateTaxRate: 25 });
const removed = largestCashChanges(loan.transactions, initial.transactions, opening.macro.parallelRateSYP);
assert.deepEqual(removed[0], { category: 'loan', currency: 'USD', delta: -500_000_000 });
assert.equal(removed[1].category, 'corporate'); // no duplicate from the debt account

// Restore exactly once, including nested and single-use instructions, without
// the normalization applied when reading older saved campaigns.
draftStore.setField('taxes', { consumption: 3, personal: 4, property: 0, customs: 0, allowance: 'none' });
draftStore.toggleProvincialProject('proj_aleppo_power');
draftStore.setField('wageBumpPercent', 5);
const pinned = structuredClone(get(draftStore));
assert(draftComparison.save());
draftStore.reset();
const observed: unknown[] = [];
const stop = draftStore.subscribe(value => observed.push(value));
assert(draftComparison.restore());
stop();
assert.equal(observed.length, 2);
assert.deepEqual(observed[1], pinned);
assert.notEqual(get(draftStore).taxes, get(draftComparison)!.draft.taxes);
assert.deepEqual(currentCampaign().draft, pinned);
assert.deepEqual(get(gameStore), before);
assert.equal(currentCampaign().decisions.length, 0);
const forecast = get(draftComparison)!.forecast;
gameStore.commitTurn(get(draftStore));
const closed = get(gameStore);
assert.equal(get(draftComparison), null);
assert.deepEqual(closed.transactions, forecast.transactions);
assert.equal(closed.macro.politicalCapital, forecast.summary.politicalCapital.projected);
assert.equal(closed.macro.treasurySYP, forecast.summary.treasurySYP.projected);
assert.equal(closed.macro.reservesUSD, forecast.summary.reservesUSD.projected);
assert.equal(currentCampaign().decisions.length, 1);
assert(!draftComparison.restore());
assert(!draftStore.restorePinnedDraft(opening, pinned));
const event = closed.activeEvents[0];
assert(event);
assert(!draftComparison.save()); // unresolved crisis
gameStore.chooseEventOption(event.id, event.options.find(o => canAffordEventOption(closed, o).ok)!.id);
assert(!draftStore.restorePinnedDraft(closed, pinned)); // same turn, different state

reset();
assert(draftComparison.save());
const original = get(draftComparison)!;
reset(); // another game with matching turn and seed
assert.equal(get(draftComparison), null);
assert(!draftStore.restorePinnedDraft(original.opening, original.draft));
draftStore.setField('dollarAuctionUSD', 2e9);
assert(!draftComparison.save());
assert.equal(get(draftComparison), null);
console.log('PASS draft comparison, service outcomes, mixed currency drivers, atomic restore and invalidation');
