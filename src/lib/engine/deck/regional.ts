import type { EventCard, EventGovernorateDelta, EventMinistryId, GameState } from '../types';

export const ONCE_PER_EVENT = 'تُحتسب الآثار المعروضة مرة واحدة.';

/** Authoring units only. The shared resolver receives whole USD, new SYP,
 * points of the named indices and absolute counts of skilled workers. */
type Outcome = {
  usdM?: number;
  sypB?: number;
  pc?: number;
  trust?: number;
  rri?: number;
  corruption?: number;
  competence?: number;
  local?: Omit<EventGovernorateDelta, 'governorateId'>;
  followUp?: string;
};
type Choice = [key: string, label: string, consequence: string, effects: Outcome];
type Gate = number | 'followUp' | ((state: GameState) => boolean);

export function regional(
  key: string, province: string, category: EventCard['category'], ministry: EventMinistryId,
  gate: Gate, sourceAr: string, titleAr: string, descriptionAr: string,
  ...choices: [Choice, Choice, ...Choice[]]
): EventCard {
  return {
    id: 'event_' + key,
    targetGovernorateId: province,
    competenceMinistryId: ministry,
    category, titleAr, sourceAr, descriptionAr,
    followUpOnly: gate === 'followUp',
    triggerCondition: typeof gate === 'number' ? s => s.turnNumber >= gate :
      typeof gate === 'function' ? gate : undefined,
    options: choices.map(([action, labelAr, text, effect]) => ({
      id: 'opt_' + key + '_' + action,
      labelAr,
      descriptionAr: text,
      costSYP: Math.round((effect.sypB ?? 0) * 1_000_000_000),
      costUSD: Math.round((effect.usdM ?? 0) * 1_000_000),
      costPC: effect.pc ?? 0,
      effectTrust: effect.trust ?? 0,
      effectRRI: effect.rri ?? 0,
      effectCorruption: effect.corruption ?? 0,
      effectCompetence: effect.competence ?? 0,
      governorateEffects: effect.local ? [{ governorateId: province, ...effect.local }] : undefined,
      followUpId: effect.followUp && 'event_' + effect.followUp,
      customEffectAr: effect.followUp ? 'يتطلب القرار متابعة بعد دورين.' : ONCE_PER_EVENT,
    })),
  };
}
