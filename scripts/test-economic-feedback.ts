import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { getDefaultTurnDirectives, simulateTurnTransitions as close } from '../src/lib/engine/turn-manager';
import { develop, industryState, quoteContract, settleCementChoice } from '../src/lib/engine/development';
import { ALL_EVENTS } from '../src/lib/engine/deck';
import { resolveEventOption } from '../src/lib/engine/events';
import { taxDefaults } from '../src/lib/engine/policy';
const s = createInitialGameState(48);
const d = getDefaultTurnDirectives();
const homes = { province:'aleppo', sector:'homes', builder:'local' } as const;
const road = { ...homes, sector:'roads' } as const;
const prices = [homes,road].map(order=>quoteContract(s,order)!.value);
settleCementChoice(s,'opt_cement_price_support');
assert.equal(quoteContract(s,homes)!.value,prices[0]*.92);
assert.equal(quoteContract(s,road)!.value,prices[1]);
const later = close(s,{...d,construction:road});
later.turnNumber++;
assert.ok(quoteContract(later,homes)!.support);
develop(later,{...d,construction:homes});
later.turnNumber++;
assert.equal(quoteContract(later,homes)!.value,prices[0]);
const poor = structuredClone(s);
poor.macro.reservesUSD=0;
develop(poor,{...d,construction:homes});
assert.ok(quoteContract(poor,homes)!.support);
poor.turnNumber+=2;
assert.ok(!quoteContract(poor,homes)!.support);

const start=createInitialGameState();
const baseline = close(start,d);
for (const allowance of ['farm','small','export','industry'] as const) {
  const alt=close(start,{...d,taxes:{...taxDefaults,allowance}});
  assert.deepEqual(alt.economy,baseline.economy);
}
const inflation = close(start,{...d,moneyPrintingSYP:50e9});
assert.ok(inflation.macro.monthlyFoodBasketSYP > baseline.macro.monthlyFoodBasketSYP);
assert.ok(inflation.economy!.purchasingPower < baseline.economy!.purchasingPower);
const event = ALL_EVENTS.find(card=>card.options.some(o=>o.id==='opt_emergency_print'))!;
const shock = createInitialGameState();
shock.activeEvents=[event];
resolveEventOption(shock,event.id,'opt_emergency_print');
assert.equal(shock.flags.crisisIssuance,12e9);
const noShock = structuredClone(shock);
noShock.flags = {};
const priced=close(shock,d);
assert.ok(priced.economy!.inflationPct > close(noShock,d).economy!.inflationPct);
assert.equal(priced.macro.m2MoneySupplySYP,shock.macro.m2MoneySupplySYP);
assert.equal(priced.flags.crisisIssuance,undefined);

start.industry=industryState();
start.industry.inventory.bread=1;
const served=close(start,d);
assert.equal(served.industry!.breadConsumed,1);
assert.equal(served.industry!.inventory.bread,0);
assert.equal(close(served,d).industry!.breadConsumed,0);
assert.ok(served.economy!.importsUSD < baseline.economy!.importsUSD);
const operating = createInitialGameState();
operating.turnNumber=5;
operating.industry=industryState();
for (const sector of ['homes','water','auto'] as const) {
  operating.industry.assets.push({...homes,sector,id:sector,start:1,progress:2,duration:2,
    priceUSD:1e6,condition:0,profitUSD:0,employed:0,output:0,delays:0});
}
let idle=operating;
for (let t=0;t<3;t++) {
  idle=close(idle,{...d,maintainAssets:false,importMaterials:false});
  idle.turnNumber++;
}
assert.equal(idle.industry!.jobs,0);
const resumed=structuredClone(idle);
for(const a of resumed.industry!.assets) a.condition=1;
const active=close(resumed,d);
const inactive=close(idle,{...d,maintainAssets:false});
assert.ok(active.industry!.jobs>0);
assert.ok(active.economy!.regions.aleppo.water > inactive.economy!.regions.aleppo.water);
assert.equal(active.economy!.regions.aleppo.housing - inactive.economy!.regions.aleppo.housing,450);
assert.equal(inactive.economy!.regions.aleppo.housing,idle.economy!.regions.aleppo.housing);
