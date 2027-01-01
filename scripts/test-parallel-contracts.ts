import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { calculateTurnBudget } from '../src/lib/engine/budget';
import {
  contractKey, contracts, develop, quoteContract, quoteContracts, quoteConstructionActions,
  settleCementChoice, upsertContract, withContracts, withoutConstructionAction, worksCost,
  type Contract,
} from '../src/lib/engine/development';
import { withoutDecision } from '../src/lib/engine/decision-preview';
import { carryForward } from '../src/lib/engine/directives';
import { getDefaultTurnDirectives, previewTurn, simulateTurnTransitions as close } from '../src/lib/engine/turn-manager';
import { readDraft, readGame } from '../src/lib/stores/save-migration';

const base = getDefaultTurnDirectives();
const rail: Contract = { sector: 'rail', province: 'aleppo', builder: 'local' };
const factory: Contract = { ...rail, sector: 'steel' };
const school: Contract = { ...rail, sector: 'university', province: 'idlib', builder: 'joint' };
const orders = [rail, factory, school];
const draft = withContracts(base, orders);
const reverse = withContracts(base, [...orders].reverse());
const state = createInitialGameState(91);
state.macro.treasurySYP = 300e9;
const bid = quoteContracts(state, draft)!;
assert.deepEqual(contracts(draft), orders);
assert.deepEqual(contracts(withoutDecision(draft, 'construction_' + contractKey(rail))), [factory, school]);
assert.deepEqual(contracts(withoutDecision(draft, 'construction_' + contractKey(factory))), [rail, school]);
assert.equal(contracts(withContracts(draft, [])).length, 0);
assert.deepEqual(contracts(carryForward(draft)), []);
assert.deepEqual(contracts(readDraft(JSON.parse(JSON.stringify(draft)))), orders);
assert.equal(quoteContracts(state, withContracts(base, [rail, rail])), null);
assert.equal(quoteContracts(state, withContracts(base, [{ ...rail, province: 'missing' }])), null);
assert.deepEqual(contracts(upsertContract(draft, { ...rail, builder: 'foreign' })),
  [{ ...rail, builder: 'foreign' }, factory, school]);
for (const key of ['costUSD', 'costSYP'] as const) {
  assert.equal(quoteContracts(state, reverse)![key], bid[key]);
  assert.equal(bid[key], orders.reduce((n, item) => n + quoteContract(state, item)![key], 0));
}

// One subsidy, attached to the first housing project. The queue controls priority.
const homes: Contract[] = orders.slice(1).map(item => ({ ...item, sector: 'homes' }));
const support = structuredClone(state);
settleCementChoice(support, 'opt_cement_price_support');
for (const list of [homes, [...homes].reverse()]) {
  const d = withContracts(base, list);
  const quote = quoteContracts(support, d)!;
  assert.deepEqual(quote.items.map(q => q.support), [true, false]);
  const funded = structuredClone(support);
  assert.deepEqual(develop(funded, d).items, quote.items);
  assert.equal(funded.flags.cementSupportUntil, undefined);
  const after = structuredClone(funded);
  assert.equal(develop(funded, d).costUSD, 0);
  assert.deepEqual(funded, after, 'no second payment, progress, materials or grant in one turn');
}
const short = structuredClone(state);
short.macro.reservesUSD = bid.costUSD - 1;
assert.equal(develop(short, draft).items.length, 0, 'no silent subset when the batch is underfunded');
assert.equal(short.industry!.assets.length, 0);

// Progress, external crews and cancellation all operate against the opening asset id.
const works = structuredClone(state);
develop(works, draft);
works.turnNumber++;
const [a, b, c] = works.industry!.assets;
const actions = { ...base, constructionActions: {
  [a.id]: 'accelerate', [b.id]: 'pause', [c.id]: 'terminate',
} as const };
const quote = quoteConstructionActions(works, actions)!;
assert.equal(quote.costUSD, Math.round(a.priceUSD * .08) +
  Math.round(c.priceUSD * .08 * (c.duration - c.progress) / c.duration));
assert.equal(worksCost(b, 'pause'), 0);
assert.equal(quoteConstructionActions(works, { ...base, constructionActions: { missing: 'pause' } }), null);
assert.deepEqual(withoutConstructionAction(actions, b.id).constructionActions,
  { [a.id]: 'accelerate', [c.id]: 'terminate' });
assert.deepEqual(withoutDecision(actions, 'works_' + b.id), withoutConstructionAction(actions, b.id));
const insufficient = structuredClone(works);
insufficient.macro.reservesUSD = quote.costUSD - 1;
assert.equal(calculateTurnBudget(insufficient, actions).overBudget, true);
assert.equal(develop(insufficient, actions).actions.length, 0);
assert.deepEqual(insufficient.industry!.assets.map(x => x.id), [a.id, b.id, c.id]);
const managed = structuredClone(works);
const bill = develop(managed, actions);
assert.equal(bill.costUSD, quote.costUSD);
assert.deepEqual(bill.actions, quote.items);
assert.deepEqual(managed.industry!.assets.map(x => x.progress), [a.progress + 2, b.progress]);
assert.equal(managed.industry!.jobs, 0);
assert.equal(managed.industry!.assets.some(x => x.id === c.id), false);
assert.equal(managed.governorates.idlib.skilledLaborCount, state.governorates.idlib.skilledLaborCount);
assert.equal(managed.governorates.aleppo.newCapitalUSD, state.governorates.aleppo.newCapitalUSD);
assert.equal(quoteConstructionActions(managed, actions), null);
assert.equal(develop(managed, actions).costUSD, 0);

// A completed facility cannot be paused or sold a second time. No further work beyond the contract term.
const completion = structuredClone(works);
completion.industry!.assets[0].progress = a.duration - 1;
assert.equal(quoteConstructionActions(completion, actions), null);
completion.industry!.assets[0].progress++;
assert.equal(quoteConstructionActions(completion, { ...base, constructionActions: { [a.id]: 'pause' } }), null);

// Capacity queues work, not signatures. Make the last queued project first next turn.
const large = structuredClone(state);
large.macro.reservesUSD = 1e10;
large.macro.treasurySYP = 1e13;
const many: Contract[] = Object.keys(large.governorates).flatMap(province =>
  orders.map(item => ({ ...item, province })));
assert.equal(develop(large, withContracts(base, many)).items.length, many.length);
const assets = large.industry!.assets;
assert.equal(assets.length, 42);
assert.equal(new Set(assets.map(x => x.id)).size, many.length);
assert.equal(new Set(assets.map(contractKey)).size, many.length);
const last = assets.at(-1)!;
assert.equal(last.progress + last.delays, 0);
large.turnNumber++;
const priority = { ...base, constructionActions: { [last.id]: 'prioritize' } as const };
assert.equal(develop(large, priority).costUSD, 0);
assert.equal(last.progress + last.delays, 1, 'priority admits the selected job before ordinary sites');
assert.equal(large.industry!.assets.at(-1)!.id, last.id, 'priority does not reorder the ledger');
console.log('Parallel pricing, priorities, capacity, subsidy, termination and idempotence passed.');

// End-to-end accounting, validation and compatibility beyond one project per turn.
assert.equal(readGame(JSON.parse(JSON.stringify(large))).industry!.assets.length, 42);
assert.equal(carryForward(actions).constructionActions, undefined);
assert.equal(calculateTurnBudget(short, draft).constructionCovered, false);
assert.throws(() => readDraft({ ...draft, additionalContracts: [rail] }));
assert.throws(() => readDraft({ ...draft, constructionActions: { [a.id]: 'unknown' } }));
for (const [s, d, amountUSD, amountSYP] of [
  [state, draft, bid.costUSD, bid.costSYP],
  [state, reverse, bid.costUSD, bid.costSYP],
  [works, actions, quote.costUSD, 0],
  [works, withContracts(actions, orders), quote.costUSD + bid.costUSD, bid.costSYP],
] as const) {
  const budget = calculateTurnBudget(s, d);
  const opening = calculateTurnBudget(s, base);
  assert.equal(budget.committedUSD - opening.committedUSD, amountUSD);
  assert.equal(budget.committedSYP - opening.committedSYP, amountSYP);
  const preview = previewTurn(s, d);
  const settled = close(s, d);
  assert.deepEqual(preview.industry, settled.industry);
  assert.deepEqual(preview.transactions, settled.transactions);
  const invoices = settled.transactions!.filter(t => t.category === 'development');
  assert.equal(invoices.filter(t => t.currency === 'USD').reduce((n, t) => n + t.amount, 0), amountUSD);
  assert.equal(invoices.filter(t => t.currency === 'SYP').reduce((n, t) => n + t.amount, 0), amountSYP);
  for (const item of quoteContracts(s, d)?.items ?? []) {
    const rows = invoices.filter(row => row.relatedDecisionId === contractKey(item.order));
    assert.deepEqual(rows.map(row => row.amount).sort(), [item.costUSD, item.costSYP].sort());
  }
  for (const item of quoteConstructionActions(s, d)!.items) {
    const rows = invoices.filter(row => row.relatedDecisionId === item.id);
    assert.deepEqual(rows.map(row => row.amount), item.costUSD ? [item.costUSD] : []);
  }
  assert.equal(settled.industry!.assets.length, (s === works ? 2 : 0) + contracts(d).length);
}
console.log('Multi-contract save, budget, preview and ledger checks passed.');
