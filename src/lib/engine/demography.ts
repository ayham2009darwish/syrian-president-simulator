import type { GameState, TurnDirectives } from './types';

// Scenario starting advantages, not measured governorate accounts.
export const specializations: Record<string, [string,number]> = {
  aleppo: ['الصناعة التحويلية',1.45], damascus: ['الإدارة والخدمات',.8],
  rif_dimashq:['التصنيع والخدمات اللوجستية',1.3], homs:['الطاقة والنقل',1.2],
  hama:['الزراعة والصناعات الغذائية',1.1], idlib:['الزراعة والتجارة',.95],
  latakia:['الشحن والسياحة',.95], tartus:['التجارة البحرية',.95],
  hasakeh:['الزراعة والطاقة',1.05], deir_ez_zor:['الطاقة والتجارة',1.15],
  raqqa:['الزراعة والكهرباء',1.05], daraa:['الزراعة والعبور',.9],
  as_suwayda:['الزراعة والخدمات',.85], quneitra:['الزراعة والإعمار',.85],
};

/** Net natural increase is separate from border crossings and domestic flows.
 * Use lagged public services so changes made today need time to take effect. */
export function renewPopulation(s: GameState, d: TurnDirectives) {
  let naturalIncrease = 0, graduates = 0;
  for (const g of Object.values(s.governorates)) {
    const local = s.economy?.regions[g.id];
    const health = local?.health ?? g.activeHospitalsPct;
    const rate = .0015 + health / 50_000 - (g.tier === 'REVOLT' ? .003 : 0);
    const change = Math.round(g.population * rate);
    const newlySkilled = local && s.season === 'H2_WINTER' ?
      Math.round(g.population * .001 * local.education / 100 * (d.workforceStrategy === 'RETRAIN' ? 1.2 : 1)) : 0;
    g.population = Math.max(0, g.population + change);
    g.skilledLaborCount += newlySkilled;
    naturalIncrease += change;
    graduates += newlySkilled;
  }
  return { naturalIncrease, graduates };
}
