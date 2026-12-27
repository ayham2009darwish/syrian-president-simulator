import assert from 'node:assert/strict';
import { get } from 'svelte/store';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { builders, quoteContract, sectors, type Contract, type Sector } from '../src/lib/engine/development';
import { taxDefaults, updateRelations } from '../src/lib/engine/policy';
import { draftStore } from '../src/lib/stores/draft-store';
import { buildReviewGroups } from '../src/lib/ui/flow/review-items';
import { sectionNav } from '../src/lib/ui/shell/section-nav';
import { materialNames, setTaxes, setTrade, usd } from '../src/lib/ui/sections/treasury/development-view';

const state = createInitialGameState(83);
draftStore.reset();
const items = () => buildReviewGroups(state, get(draftStore)).flatMap(group => group.items);
const item = (id: string) => {
  const match = items().filter(row => row.id === id);
  assert.equal(match.length, 1, id);
  return match[0];
};

// Exercise every engine recipe, including infrastructure without saleable output.
for (const sector of Object.keys(sectors) as Sector[]) {
  const recipe = sectors[sector];
  for (const id of [...recipe.needs, recipe.output]) {
    if (id) assert.match(materialNames[id], /\p{Script=Arabic}/u, id);
  }
  for (const builder of Object.keys(builders) as Contract['builder'][]) {
    const construction = { province: 'homs', sector, builder };
    draftStore.setField('construction', construction);
    const quote = quoteContract(state, construction)!;
    const row = item('construction');
    assert.ok(row.title.includes(recipe.name) && row.title.includes('حمص'));
    assert.ok(row.note?.includes(builders[builder].name));
    assert.equal(row.costText, '−' + usd(quote.costUSD));
  }
}
setTaxes({ ...taxDefaults, customs: 14, allowance: 'farm' });
assert.ok(item('taxes').note?.includes('14%'));
draftStore.setField('credit', 'housing');
draftStore.setField('importMaterials', false);
draftStore.setField('maintainAssets', false);
setTrade('iraq');
assert.equal(item('partner').costText, '−$11M');

for (const [id, page] of Object.entries({
  construction: 'construction', taxes: 'policy', credit: 'policy', partner: 'trade',
  importMaterials: 'operations', maintainAssets: 'operations',
})) {
  const row = item(id);
  row.onJump();
  assert.equal(get(sectionNav).treasuryTab, 'development');
  assert.equal(get(sectionNav).developmentPage, page);
  row.onCancel();
  assert.ok(!items().some(r => r.id === id));
}

setTrade('jordan');
updateRelations(state, get(draftStore));
setTrade('jordan', true);
assert.equal(item('terminateDeal').costText, '−$5M');
item('terminateDeal').onCancel();
assert.equal(get(draftStore).terminateDeal, false);
assert.equal(get(draftStore).partner, undefined);
state.relations!.trust.iraq = 39;
setTrade('iraq');
assert.equal(item('partner').costText, '−$2M');
setTaxes(taxDefaults);
assert.equal(get(draftStore).taxes, undefined);
draftStore.reset();
console.log('Development catalogue, Arabic review, navigation, cancellation and treaty costs passed.');
