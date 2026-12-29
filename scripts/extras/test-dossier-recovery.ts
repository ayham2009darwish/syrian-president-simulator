import assert from 'node:assert/strict';
import { DOSSIER_DECK as deck } from '../../src/extras/dossier/content';
import { chooseAnswer, createGame, getCurrentCard, SAVE_KEY } from '../../src/extras/dossier/engine/engine';
import { computeDossierRunScore } from '../../src/extras/dossier/records/evaluate';
import { attachFreshDossierRunMeta } from '../../src/extras/dossier/records/store';
import { persistDossierDecision, DossierConflict } from '../../src/extras/dossier/records/persistence';
import { createRecordsStore } from '../../src/lib/records';

const draw = (seed: number) => attachFreshDossierRunMeta(createGame(deck, seed));
const repeat = draw(62);
for (const move of 'lrllrlrllrrlrlrlrlrlrlrrrlrrrlllrlrlrllrlrrlrlrlrrlllrlrlllrrlllrrrllll') {
  chooseAnswer(repeat, move === 'r' ? 'right' : 'left', deck);
  if (repeat.filesResolved === 50) assert.ok(!repeat.decrees.includes('MONEY_PRINTING'));
}
assert.equal(repeat.filesResolved, 71);
assert.ok(repeat.decrees.includes('MONEY_PRINTING'));
assert.equal(repeat.currentCardId, 'followup_inflation_spike');
chooseAnswer(repeat, 'right', deck);
assert.ok(!repeat.decrees.includes('MONEY_PRINTING'));

const data = new Map<string, string>();
let failedKey = '';
const storage = {
  getItem: (key: string) => data.get(key) ?? null,
  removeItem: (key: string) => { data.delete(key); },
  setItem: (key: string, value: string) => {
    if (failedKey && key.includes(failedKey)) throw new Error('quota');
    data.set(key, value);
  },
};

function play(seed: number, moves: string) {
  let game = draw(seed);
  storage.setItem(SAVE_KEY, JSON.stringify(game));
  for (const move of moves) {
    const next = structuredClone(game);
    const card = getCurrentCard(game, deck)!;
    chooseAnswer(next, move === 'r' ? 'right' : 'left', deck);
    if (next.isGameOver && seed === 1) {
      for (const key of ['runs', 'achievements', 'counters']) {
        const before = new Map(data);
        failedKey = key;
        assert.throws(() => persistDossierDecision(storage, game, next, card), /quota/);
        assert.equal(next.runMeta?.recorded, false);
        assert.deepEqual(data, before);
      }
      failedKey = '';
    }
    persistDossierDecision(storage, game, next, card);
    assert.throws(() => persistDossierDecision(storage, game, next, card), DossierConflict);
    game = next;
  }
  assert.equal(game.isGameOver, true);
  assert.equal(game.history.length, game.turn + 1);
  assert.equal(storage.getItem(SAVE_KEY), null);
  return game;
}
const oldTab = createRecordsStore('dossier', { storage });
const victory = play(1, 'rlrlrlrllrrlllrlrrlrrrlrllrrrrrllrlllrllrrlllrrrrlrlrlrlrlrrlllllllrllllrllrlllr');
assert.equal(victory.history[1].treasury, 56);
assert.equal(victory.endingId, 'term_phoenix');
const finish = createRecordsStore('dossier', { storage });
assert.equal(finish.getCounter('turns'), 40);
assert.equal(finish.getRunsSnapshot()[0].score, computeDossierRunScore(victory));
assert.equal(Object.keys(finish.getUnlockedSnapshot()).length, 10);
play(127, 'rllllllll');
oldTab.reload();
assert.equal(oldTab.getCounter('turns'), 44);
assert.equal(oldTab.getRunsSnapshot().length, 2);
assert.ok(Object.keys(finish.getUnlockedSnapshot()).every(id => oldTab.isUnlocked(id)));
console.log('Dossier recurring consequences, quota rollback, retry and cross-tab records passed.');
