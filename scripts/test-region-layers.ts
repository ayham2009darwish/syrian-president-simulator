import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { executeTurnLifecycle, getDefaultTurnDirectives } from '../src/lib/engine/turn-manager';
import { regionalLayers, regionalMap } from '../src/lib/ui/map/region-layers';
const opening = createInitialGameState(105);
assert.equal(regionalMap('gdp', opening)?.byId.damascus.badge.value, '—');
for (const id of ['satisfaction', 'pollution']) {
  assert.deepEqual(regionalMap(id, opening)?.byId.homs.badge,{value:'—',suffix:''});
}
const game = executeTurnLifecycle(opening, getDefaultTurnDirectives());
assert.equal(new Set(regionalLayers.map(l => l.id)).size,18);
for (const item of regionalLayers) {
  const view = regionalMap(item.id,game)!;
  assert.equal(view.legend.length,4);
  for(const g of Object.values(game.governorates)) {
    assert.ok(Number.isFinite(item.read(g,game)), g.id + ' ' + item.id);
    assert.ok(view.byId[g.id].severity.fill);
    assert.equal(view.byId[g.id].badge.value, String(Math.round(item.read(g,game)!)));
  }
}
assert.equal(regionalMap('unknown',game), undefined);
assert.equal(regionalMap('poverty',game)?.level(95),3);
assert.equal(regionalMap('jobs',game)?.level(95),0);
console.log('18 map layers across all 14 provinces, units, missing history and direction passed.');
