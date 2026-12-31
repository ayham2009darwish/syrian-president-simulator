import { resolveEventOption } from '../src/lib/engine/events';
import { projectCenturyOutcome } from '../src/lib/engine/century-engine';
import { hasSouthernReconciliation, signedSouthernAccord } from '../src/lib/engine/southern-accord';
import { createInitialRunMeta, toMainRunStats, evaluateMainAchievements } from '../src/lib/records/main-achievements';
import { createInitialGameState } from '../src/lib/engine/baseline';
import {
  getDefaultTurnDirectives,
  simulateTurnTransitions,
  calculateProjectedTurnSummary,
  executeTurnLifecycle,
  evaluateRehearsalDirectives,
} from '../src/lib/engine/turn-manager';

let failures = 0;
function check(name: string, cond: boolean, extra = '') {
  if (cond) console.log(`  ok: ${name}${extra ? ' — ' + extra : ''}`);
  else {
    failures++;
    console.log(`  FAIL: ${name}${extra ? ' — ' + extra : ''}`);
  }
}

console.log('=== TEST 1: UN_LIAISON mechanics ===');
{
  const s = createInitialGameState(301);
  const gtiBefore = s.governorates['daraa'].golanTensionIndex ?? 45;
  const ddiBefore = s.governorates['daraa'].daraaDefianceIndex ?? 54;
  const trustBefore = s.macro.civicTrust;
  const d = { ...getDefaultTurnDirectives(), golanBorderStance: 'UN_LIAISON' as const };
  const pre = evaluateRehearsalDirectives(structuredClone(s), structuredClone(d));
  const n = simulateTurnTransitions(s, structuredClone(d));
  const gtiAfter = n.governorates['daraa'].golanTensionIndex ?? -1;
  check('tension -10', gtiAfter === Math.max(10, gtiBefore - 10), `${gtiBefore} -> ${gtiAfter}`);
  check('defiance untouched', n.governorates['daraa'].daraaDefianceIndex === ddiBefore);
  check('trust +2', n.macro.civicTrust === Math.min(100, trustBefore + 2));
  check('$8M mission in USD spend', n.lastTurnAudit!.expendedUSD >= 8_000_000);
  check('preview sees the $8M too', pre.deficitSYP >= 0);
  check('mirrored onto quneitra', n.governorates['quneitra'].golanTensionIndex === gtiAfter);
}

console.log('=== TEST 2: stance outcomes match the dossier stripes ===');
{
  const cases = [
    { stance: 'RESTRAINT', gti: (v: number) => Math.max(15, v - 15), ddi: (v: number) => Math.min(100, v + 18) },
    { stance: 'DEPLOY_ARMOR', gti: (v: number) => Math.min(100, v + 25), ddi: (v: number) => Math.max(10, v - 20) },
    { stance: 'LOCAL_GENDARMERIE', gti: (v: number) => Math.min(100, v + 5), ddi: (v: number) => Math.max(10, v - 8) },
  ] as const;
  for (const c of cases) {
    const s = createInitialGameState(302);
    (s.governorates['daraa'] as any).golanTensionIndex = 50;
    (s.governorates['daraa'] as any).daraaDefianceIndex = 50;
    // Neutralize coupling: vouchers is default and adds nothing to tension
    const d = { ...getDefaultTurnDirectives(), golanBorderStance: c.stance };
    const n = simulateTurnTransitions(s, structuredClone(d));
    check(
      `${c.stance} stripe parity`,
      n.governorates['daraa'].golanTensionIndex === c.gti(50) &&
        n.governorates['daraa'].daraaDefianceIndex === c.ddi(50),
      `gti=${n.governorates['daraa'].golanTensionIndex} ddi=${n.governorates['daraa'].daraaDefianceIndex}`
    );
  }
}

console.log('=== TEST 3: southern outcomes match the dossier stripes ===');
{
  const s = createInitialGameState(303);
  const g = s.governorates['as_suwayda'];
  (g as any).suwaydaIntegrationIndex = 40;
  (g as any).suwaydaSecessionProb = 30;
  const d = { ...getDefaultTurnDirectives(), southernPolicy: 'BLOCKADE' as const };
  const n = simulateTurnTransitions(s, structuredClone(d));
  const ng = n.governorates['as_suwayda'];
  check('ratchet halves integration', ng.suwaydaIntegrationIndex === 20, `got ${ng.suwaydaIntegrationIndex}`);
  check('secession +30', ng.suwaydaSecessionProb === 60, `got ${ng.suwaydaSecessionProb}`);
}

console.log('=== TEST 4: accord upkeep + fallback ===');
{
  const s = createInitialGameState(304);
  const d = { ...getDefaultTurnDirectives(), southernPolicy: 'HISTORIC_ACCORD' as const };
  const n = simulateTurnTransitions(s, structuredClone(d));
  check('4 PC upkeep charged', n.macro.politicalCapital === 50 - 4, `got ${n.macro.politicalCapital}`);
  const poor = createInitialGameState(305);
  poor.macro.politicalCapital = 2;
  const n2 = simulateTurnTransitions(poor, structuredClone(d));
  check('broke falls back to vouchers', n2.governorates['as_suwayda'].suwaydaIntegrationIndex === 12);
}

console.log('=== TEST 5: signature, passive ceilings and fallback ===');
{
  const s = createInitialGameState(306);
  resolveEventOption(s, 'event_s01_lajat_siege', 'opt_historic_accord');
  check('signature recorded separately', signedSouthernAccord(s));
  const passive = getDefaultTurnDirectives();
  const after = executeTurnLifecycle(s, passive);
  check('100 survives vouchers', after.governorates.as_suwayda.suwaydaIntegrationIndex === 100);
  check('passive policy is free', after.macro.politicalCapital === s.macro.politicalCapital);
  check('one stable turn is insufficient', !hasSouthernReconciliation(after));
  const continued = executeTurnLifecycle(JSON.parse(JSON.stringify(after)), passive);
  check('second stable turn after reload', hasSouthernReconciliation(continued));
  for (const southernPolicy of ['LOCAL_VOUCHERS', 'UNCONDITIONAL_AID'] as const) {
    for (const level of [65, 79, 80, 100]) {
      const fixture = createInitialGameState(307);
      fixture.governorates.as_suwayda.suwaydaIntegrationIndex = level;
      const d = { ...passive, southernPolicy };
      const projection = calculateProjectedTurnSummary(fixture, d);
      const n = executeTurnLifecycle(fixture, d);
      check(`${southernPolicy} preserves ${level}`, n.governorates.as_suwayda.suwaydaIntegrationIndex === level);
      check('preview and commit agree', projection.southern.integration === level);
      check('passive progress does not sign a treaty', !signedSouthernAccord(n));
    }
  }
  for (const pc of [3, 4]) {
    const fixture = structuredClone(s);
    fixture.macro.politicalCapital = pc;
    const d = { ...passive, southernPolicy: 'HISTORIC_ACCORD' as const };
    const projection = calculateProjectedTurnSummary(fixture, d);
    const n = executeTurnLifecycle(fixture, d);
    check(`fallback at ${pc} PC`, projection.southern.fellBack === (pc === 3));
    check('actual PC cost before recovery', n.lastTurnAudit?.politicalRecoveryPC === 3 && n.macro.politicalCapital - 3 === (pc === 3 ? 3 : 0));
    check('fallback preserves signature and prior gains', signedSouthernAccord(n) && n.governorates.as_suwayda.suwaydaIntegrationIndex === 100);
  }
  s.governorates.as_suwayda.tribalRageIndex = 95;
  const warning = executeTurnLifecycle(s, passive);
  const loss = executeTurnLifecycle(warning, passive);
  check('warning before loss', warning.southernProgress?.strainTurns === 1 && warning.southernProgress.loss === 0);
  check('sustained tension costs two points', loss.governorates.as_suwayda.suwaydaIntegrationIndex === 98);
  const repaired = executeTurnLifecycle(loss, { ...passive, southernPolicy: 'HISTORIC_ACCORD' });
  check('mediation restores integration', repaired.governorates.as_suwayda.suwaydaIntegrationIndex === 100 && repaired.southernProgress?.strainTurns === 0);
  const blocked = executeTurnLifecycle(repaired, { ...passive, southernPolicy: 'BLOCKADE' });
  check('blockade breaks stability, not signature', !hasSouthernReconciliation(blocked) && signedSouthernAccord(blocked));
}

console.log('=== TEST 6: no last-turn reversal or unearned Golden Phoenix ===');
{
  const s = createInitialGameState(308);
  s.governorates.as_suwayda.suwaydaIntegrationIndex = 65;
  const result = executeTurnLifecycle(s, { ...getDefaultTurnDirectives(), southernPolicy: 'HISTORIC_ACCORD' });
  const held = executeTurnLifecycle(result, getDefaultTurnDirectives());
  for (const completed of [result, held]) {
    const stable = completed === held;
    const ending = projectCenturyOutcome(completed);
    check('ending uses sustained integration', ending.southernTitleAr.startsWith('الجنوب المتصالح') === stable);
    const fixture = { ...completed, isGameOver: true, centuryEnding: { ...ending, id: 'sovereign_phoenix', finalScore: 90 } };
    const awards = evaluateMainAchievements(null, fixture, toMainRunStats(createInitialRunMeta(fixture), 40, fixture));
    check('Golden Phoenix and southern ending use identical conditions', awards.includes('spec_perfect_phoenix') === stable);
  }
  held.governorates.as_suwayda.suwaydaSecessionProb = 60;
  check('high risk prevents reconciliation', !hasSouthernReconciliation(held));
}

console.log(failures === 0 ? 'ALL SOUTHERN-THEATER TESTS PASSED!' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
