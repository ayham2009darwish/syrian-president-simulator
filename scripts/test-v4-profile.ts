import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { industryState, sectors, withContracts, type Contract } from '../src/lib/engine/development';
import { setLocalOrder } from '../src/lib/engine/local-orders';
import { executeTurnLifecycle, getDefaultTurnDirectives } from '../src/lib/engine/turn-manager';
import { decodeMapView } from '../src/lib/ui/map/map-view';
import { regionalMap } from '../src/lib/ui/map/region-layers';
import { formatMeasure, localPriorities, localProjects, profileMeasures } from '../src/lib/ui/map/regional-profile';

const opening = createInitialGameState(2201);
const base = getDefaultTurnDirectives();
const settled = executeTurnLifecycle(opening, base);
const ready = settled.governorates.aleppo;
assert.ok(settled.economy);
assert.equal(Object.keys(opening.governorates).length, 14);
assert.equal(regionalMap('health', opening)?.labelAr, 'المشافي العاملة');
assert.equal(regionalMap('health', settled)?.labelAr, 'الرعاية الصحية');

for (const g of Object.values(settled.governorates)) {
  const first = profileMeasures(opening, opening.governorates[g.id], 'economy');
  assert.equal(formatMeasure(first[0]), '—');
  const services = profileMeasures(settled, g, 'services');
  assert.equal(services.find(row => row.label === 'المشافي العاملة')?.value, g.activeHospitalsPct);
  assert.equal(services.find(row => row.label === 'الرعاية الصحية')?.value, settled.economy.regions[g.id].health);
  for (const page of ['services', 'economy', 'administration'] as const) {
    const rows = profileMeasures(settled, g, page);
    assert.equal(new Set(rows.map(item => item.label)).size, rows.length);
    for (const row of rows) {
      assert.ok(Number.isFinite(row.value), g.id + ' ' + row.label);
      assert.doesNotMatch(formatMeasure(row), /\.\d{2,}|NaN|undefined/);
    }
  }
  const priorities = localPriorities(settled, g);
  assert.ok(priorities.length <= 2);
  assert.ok(priorities.every((item, index) => item.gap > 25 && (!index || priorities[index - 1].gap >= item.gap)));
}
assert.equal(formatMeasure({label: 'فساد', value: 2.18119472685703, unit:'/100'}), '2.2/100');
const before = structuredClone(ready);
const healthy = { ...ready, dailyBlackoutHours: 0, activeHospitalsPct: 100, mineSaturationPct: 0 };
assert.deepEqual(localPriorities(opening, healthy), []);
const blackout = { ...healthy, dailyBlackoutHours: 24 };
assert.equal(localPriorities(settled, blackout)[0].label, 'الكهرباء');
assert.ok(localPriorities(settled, healthy).every(p => p.label !== 'الكهرباء'));
assert.deepEqual(ready, before);

const aleppo: Contract = { province: 'aleppo', sector: 'hospital', builder: 'local' };
const idlib: Contract = { province: 'idlib', sector: 'university', builder: 'joint' };
const orders = withContracts(base, [idlib, aleppo]);
const draft = setLocalOrder(setLocalOrder(orders, 'power', 'idlib', true), 'power', 'aleppo', true);
draft.provincialProjects = [ready.strategicProject.id];
const sample = structuredClone(settled);
sample.industry = industryState();
const construction = {
  ...aleppo, id: 'one', start: 1, duration: 3, progress: 1, delays: 0, priceUSD: 30e6,
  condition: 1, output: 0, employed: 0, profitUSD: 0,
};
sample.industry.assets.push(construction, { ...construction, id: 'two', progress: 3 },
  { ...construction, ...idlib, id: 'three' });
const frozen = structuredClone(draft);
const projects = localProjects(sample, ready, draft);
assert.equal(projects.strategicStatus, 'في المسودة');
assert.deepEqual(projects.queued, [aleppo]);
assert.deepEqual(projects.building.map(a => a.id), ['one']);
assert.deepEqual(projects.completed.map(a => a.id), ['two']);
assert.equal(projects.available.length, Object.keys(sectors).length - 1);
assert.ok(!projects.available.includes('hospital') && projects.available.includes('university'));
assert.equal(projects.local.length, 1);
assert.deepEqual(localProjects(sample, sample.governorates.idlib, draft).queued, [idlib]);
assert.deepEqual(localProjects(sample, sample.governorates.damascus, draft).local, []);
assert.deepEqual(draft, frozen);

const view = { mode: 'power', metric: 'water', selectedId: 'aleppo' };
const raw = JSON.stringify({ ...view, seed: opening.seed });
const reset = {mode: 'unrest', metric: '', selectedId: null};
assert.deepEqual(decodeMapView(raw, settled, null), view);
assert.deepEqual(decodeMapView(raw, opening, 'mines'), { ...reset, mode: 'mines' });
assert.deepEqual(decodeMapView(raw, createInitialGameState(2001), null), reset);
assert.deepEqual(decodeMapView('{', opening, null), reset);
assert.deepEqual(decodeMapView(JSON.stringify({
  seed: opening.seed, mode: 'other', metric: 'missing', selectedId: 'constructor',
}), opening, null), reset);
console.log('14 governorate profiles, indicators, priorities, concurrent projects and map preferences passed.');
