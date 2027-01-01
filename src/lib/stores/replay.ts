import { cloneGameState } from '../engine/state-clone';
import { executeTurnLifecycle, getDefaultTurnDirectives } from '../engine/turn-manager';
import { resolveEventOption, applyUnresolvedCrisisPenalty } from '../engine/events';
import { checkFailStates } from '../engine/fail-states';
import { advanceRunMetaOnTransition, createInitialRunMeta } from '../records/main-achievements';
import { requireSave } from './save-migration';
import type { Campaign } from './campaign';

/** Run on a detached copy. Never touch achievements, the active save or analytics. */
export function replayCampaign(campaign: Campaign, until = campaign.decisions.length) {
  const steps = replaySteps(campaign, until);
  let result = steps.next();
  while (!result.done) result = steps.next();
  return result.value;
}

/** Consume through completion before presenting any data. This yields after
 * each checked step so a long account statement can give the UI time to paint. */
export function* replaySteps(campaign: Campaign, until = campaign.decisions.length) {
  requireSave(Number.isInteger(until) && until >= 0 && until <= campaign.decisions.length);
  let game = cloneGameState(campaign.initial);
  for (const [index, checkpoint] of campaign.decisions.slice(0, until).entries()) {
    const { action } = checkpoint;
    const previous = game;
    const fail = (field: string): never => {
      throw new Error(`اختلفت الإعادة عند الخطوة ${index + 1}، الدور ${checkpoint.turn} · ${field}`);
    };
    if (game.isGameOver || game.turnNumber !== checkpoint.turn) fail('الدور');
    if (action.kind === 'turn') {
      if (game.activeEvents.length) fail('أزمة معلّقة');
      game = executeTurnLifecycle(game, action.directives);
    } else {
      if (!game.activeEvents.some(e => e.id === action.eventId)) fail('الأزمة');
      game = cloneGameState(game);
      if (action.kind === 'option') resolveEventOption(game, action.eventId, action.optionId);
      else applyUnresolvedCrisisPenalty(game, action.eventId);
      if (game.activeEvents.some(e => e.id === action.eventId)) fail('الخيار');
      const result = checkFailStates(game);
      if (result.isFailed) {
        game.isGameOver = true;
        game.failState = result;
      }
    }
    game.runMeta = advanceRunMetaOnTransition(previous, game, action.kind === 'turn');
    const m = game.macro;
    if (m.treasurySYP !== checkpoint.treasurySYP) fail('الخزينة');
    if (m.reservesUSD !== checkpoint.reservesUSD) fail('الاحتياطي');
    if (m.civicTrust !== checkpoint.trust) fail('الثقة');
    if (m.dailyPowerHours !== checkpoint.power) fail('الكهرباء');
    if (JSON.stringify(game.activeEvents.map(e => e.id)) !== JSON.stringify(checkpoint.pending)) fail('تسلسل الأزمات');
    yield { previous, game, checkpoint, index };
  }
  if (until === campaign.decisions.length) {
    const saved = campaign.game;
    const m = game.macro;
    if (game.turnNumber !== saved.turnNumber || game.calendarYear !== saved.calendarYear ||
        game.season !== saved.season || game.isGameOver !== saved.isGameOver ||
        game.failState?.type !== saved.failState?.type ||
        game.centuryEnding?.id !== saved.centuryEnding?.id ||
        game.centuryEnding?.finalScore !== saved.centuryEnding?.finalScore ||
        m.treasurySYP !== saved.macro.treasurySYP || m.reservesUSD !== saved.macro.reservesUSD ||
        m.civicTrust !== saved.macro.civicTrust || m.dailyPowerHours !== saved.macro.dailyPowerHours ||
        JSON.stringify(game.activeEvents.map(e => e.id)) !== JSON.stringify(saved.activeEvents.map(e => e.id))) {
      throw new Error('لا تطابق حالة الحملة المحفوظة آخر نقطة في سجل القرارات.');
    }
  }
  return game;
}

export function branchCampaign(campaign: Campaign, until: number): Campaign {
  requireSave(!campaign.ironman);
  const game = replayCampaign(campaign, until);
  requireSave(!game.isGameOver);
  const fresh = createInitialRunMeta(game);
  game.runMeta = { ...fresh, ...game.runMeta, runId: fresh.runId, startedAt: fresh.startedAt, recorded: false };
  return {
    ...campaign, council: undefined, game, name: campaign.name.slice(0, 60) + ' · مسار ' + game.turnNumber,
    initial: structuredClone(campaign.initial),
    draft: getDefaultTurnDirectives(),
    decisions: structuredClone(campaign.decisions.slice(0, until))
  };
}
