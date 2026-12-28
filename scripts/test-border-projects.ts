import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/lib/engine/baseline';
import { getDefaultTurnDirectives, simulateTurnTransitions as close } from '../src/lib/engine/turn-manager';
import { ALL_EVENTS } from '../src/lib/engine/deck';
import { resolveEventOption } from '../src/lib/engine/events';

const s = createInitialGameState();
const d = getDefaultTurnDirectives();
const project = (id: string) => [s.governorates[id].strategicProject.id];
const dam = close(s, {...d, provincialProjects: project('raqqa')});
const base = close(s,d);
assert.equal(Math.round(dam.macro.energy!.hydroMW - base.macro.energy!.hydroMW),250);
assert.equal(dam.macro.energy!.installedMW - base.macro.energy!.installedMW,250);
const south = close(s,{...d, golanBorderStance:'DEPLOY_ARMOR',provincialProjects:project('quneitra')});
assert.equal(south.governorates.quneitra.golanTensionIndex,50);
assert.equal(south.governorates.daraa.golanTensionIndex,50);
const gendarmerie = {...d, golanBorderStance:'LOCAL_GENDARMERIE' as const};
const border = close(s,{...gendarmerie, provincialProjects:project('daraa')});
assert.equal(border.governorates.daraa.daraaDefianceIndex!,close(s,gendarmerie).governorates.daraa.daraaDefianceIndex! - 25);
assert.equal(close(border,gendarmerie).governorates.daraa.nassibRevenueCapturePct,85);
for (const [i,change] of [-10,20,12].entries()) {
  const game = createInitialGameState();
  const card = ALL_EVENTS.find(e=>e.id==='event_33_quneitra_buffer_incursion')!;
  game.activeEvents=[card];
  resolveEventOption(game,card.id,card.options[i].id);
  const after = close(game,gendarmerie);
  assert.equal(after.governorates.quneitra.golanTensionIndex,50+change);
  assert.equal(after.governorates.daraa.golanTensionIndex,50+change);
}
s.governorates.daraa.golanTensionIndex=10;
for (const stance of ['RESTRAINT','UN_LIAISON'] as const) {
  assert.equal(close(s,{...d,golanBorderStance:stance,southernPolicy:'HISTORIC_ACCORD'}).governorates.daraa.golanTensionIndex,10);
}
const siege = ALL_EVENTS.find(e=>e.id==='event_s01_lajat_siege')!;
s.activeEvents=[siege];
resolveEventOption(s,siege.id,'opt_arm_tribes');
const closed = close(s,d);
assert.ok(!closed.transactions?.some(t=>t.category==='transit' && t.amount>0));
closed.turnNumber++;
assert.ok(close(closed,d).transactions?.some(t=>t.category==='transit' && t.amount>0));
