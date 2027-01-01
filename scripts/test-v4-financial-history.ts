import assert from 'node:assert/strict';
import { canAffordEventOption } from '../src/lib/engine/events';
import { getDefaultTurnDirectives } from '../src/lib/engine/turn-manager';
import { currentCampaign, decodeCampaign } from '../src/lib/stores/campaign';
import { gameStore } from '../src/lib/stores/game-store';
import { financialCsv, financialHistory } from '../src/lib/ui/stats/financial-history';
import { phoenixPolicy, survivalEventPicker, validatePlayerLegalDirectives } from './endings-legal-play';

gameStore.restart(26);
const run = currentCampaign();
assert.deepEqual(await financialHistory(run), []);
const expected = [];
for (let t = 1; t <= 40; t++) {
  assert.equal(run.game.turnNumber, t);
  const draft = phoenixPolicy(run.game);
  validatePlayerLegalDirectives(run.game, draft);
  gameStore.commitTurn(draft);
  expected.push(...run.game.transactions!);
  while (run.game.activeEvents.length) {
    const event = run.game.activeEvents[0];
    const count = run.game.transactions!.length;
    const legal = event.options.filter(o => canAffordEventOption(run.game, o).ok);
    if (legal.length) gameStore.chooseEventOption(event.id, survivalEventPicker(legal, run.game, 'phoenix').id);
    else gameStore.triggerUnresolvedCrisisPenalty(event.id);
    expected.push(...run.game.transactions!.slice(count));
  }
}
assert(run.game.centuryEnding);
const raw = JSON.stringify(run);
const history = await financialHistory(run);
assert.equal(history.length, run.decisions.length);
assert.equal(history.filter(s => !s.crisis).length, 40);
assert(history.some(s => s.crisis && s.entries.length));
assert(history.some(s => s.wage && s.wage.nominal > 0 && s.wage.real > 0));
const entries = history.flatMap(step => step.entries);
assert.deepEqual(entries, expected);
assert.equal(new Set(entries.map(r => r.id)).size, entries.length);
const output = financialCsv(history);
assert(output.startsWith('\uFEFF'));
assert(output.includes('رصيد') && output.includes('SYP') && output.includes('USD'));
assert.equal(output.split('\r\n').length, 1 + entries.length + history.filter(s => !s.entries.length).length);
assert.equal(JSON.stringify(run), raw);
const restored = decodeCampaign(raw);
restored.draft = { ...getDefaultTurnDirectives(), moneyPrintingSYP: 40e9 };
assert.equal(financialCsv(await financialHistory(restored)), output);
restored.decisions[0].treasurySYP += 1;
await assert.rejects(() => financialHistory(restored), /الخزينة/);
const cancel = new AbortController();
cancel.abort();
await assert.rejects(() => financialHistory(run, cancel.signal), { name: 'AbortError' });
console.log('PASS | 40 closes,', history.length - 40, 'crisis decisions,', entries.length,
  'unique ledger entries, identical export after loading, no added save bytes, mismatched and cancelled replay rejected');
