import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { develop, industryState, type Sector } from '../src/lib/engine/development';
import { BATCH_VALUE_USD, closes, INPUT_PRICE_USD } from '../src/lib/engine/materials';
import { executeTurnLifecycle, getDefaultTurnDirectives, previewTurn } from '../src/lib/engine/turn-manager';
import { decodeCampaign, startCampaign } from '../src/lib/stores/campaign';

const plan = getDefaultTurnDirectives();
function workshop(names: Sector[]) {
  const state = createInitialGameState(468);
  state.turnNumber = 5;
  state.calendarYear = 2029;
  state.governorates.aleppo.dailyBlackoutHours = 0;
  state.industry = industryState();
  for (const [i, sector] of names.entries()) state.industry.assets.push({
    id: 'plant-' + i, sector, province: 'aleppo', builder: 'local', start: 1, duration: 2, progress: 2,
    delays: 0, priceUSD: 10e6, condition: 1, output: 0, employed: 0, profitUSD: 0,
  });
  return state;
}
const one = workshop(['cement']);
develop(one, plan);
const first = one.industry!;
const supply = first.flows!.cement;
assert.ok(supply.produced > supply.sold && supply.sold > 0);
assert.equal(supply.closing, supply.produced - supply.sold);
assert.equal(first.inventory.cement, supply.closing);
assert.equal(first.salesUSD, supply.sold * BATCH_VALUE_USD);
assert.equal(first.soldUSD, Math.round(first.salesUSD * .12));
const billed = structuredClone(first);
develop(one, plan);
assert.deepEqual(first, billed);
one.turnNumber++;
one.governorates.aleppo.dailyBlackoutHours = 24;
develop(one, plan);
assert.equal(first.assets[0].operatingLimit, 'electricity');
assert.equal(first.inventory.cement, supply.closing);
assert.equal(first.salesUSD, 0);
assert.equal(first.soldUSD, 0);

const chain = workshop(['wood', 'furniture', 'steel', 'pharma', 'mill', 'bakery', 'power']);
chain.industry!.inventory = {medicine: 100, bread: 4, flour: 12, electricity: 7};
const preview = previewTurn(chain, plan);
const next = executeTurnLifecycle(chain, plan);
const i = next.industry!;
assert.deepEqual(i, preview.industry);
const rows = Object.values(i.flows!);
assert.ok(rows.every(closes));
assert.equal(rows.reduce((sum,r) => sum + r.imported, 0) * INPUT_PRICE_USD, i.importedUSD);
assert.equal(rows.reduce((sum,r) => sum + r.sold, 0) * BATCH_VALUE_USD, i.salesUSD);
assert.equal(i.flows!.flour.sold + i.flows!.bread.sold, 0);
assert.equal(i.flows!.bread.distributed, i.breadConsumed);
assert.ok(i.flows!.medicine.spoiled > 0);
assert.equal(i.inventory.electricity, 0);
assert.equal(next.transactions!.filter(r => r.category === 'output').reduce((n,r) => n + r.amount, 0), i.soldUSD);
for (const [id, row] of Object.entries(i.flows!)) assert.equal(row.closing, i.inventory[id]);
const encoded = JSON.stringify(startCampaign(next));
assert.deepEqual(decodeCampaign(encoded).game.industry?.flows, i.flows);
const broken = JSON.parse(encoded);
broken.game.industry.flows.medicine.sold++;
assert.throws(() => decodeCampaign(JSON.stringify(broken)));

const shortage = workshop(['furniture']);
shortage.macro.reservesUSD = 0;
develop(shortage, plan);
assert.equal(shortage.industry!.salesUSD, 0);
assert.equal(shortage.industry!.assets[0].operatingLimit, 'materials');
const poorRoads = workshop(['cement']);
poorRoads.economy = structuredClone(next.economy!);
poorRoads.economy.regions.aleppo.roads = 0;
const goodRoads = structuredClone(poorRoads);
goodRoads.economy!.regions.aleppo.roads = 100;
develop(goodRoads, plan);
develop(poorRoads, plan);
assert.ok(goodRoads.industry!.outputUSD > poorRoads.industry!.outputUSD);
assert.equal(poorRoads.industry!.assets[0].operatingLimit, 'transport');
console.log('PASS | stock conservation, food distribution, dividends on sales, losses, blackout, transport and save validation');
