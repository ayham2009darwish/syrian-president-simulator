import type { GameState, GovernorateNode } from '../../engine/types';
import type { Region } from '../../engine/economy';
import { SEVERITY_FILLS, type SeverityLevel } from './map-modes';

// Approximate administrative areas in km² for this scenario. The map drawing
// is stylized, so calculating areas from its SVG paths would distort density.
const area: Record<string, number> = {
  aleppo: 18482, idlib: 6097, latakia: 2297, tartus: 1892, hama: 8883, homs: 42223,
  rif_dimashq: 18032, damascus: 105, quneitra: 1861, daraa: 3730, as_suwayda: 5550,
  raqqa: 19616, hasakeh: 23334, deir_ez_zor: 33060,
};
type Measure = (g: GovernorateNode, s: GameState) => number | undefined;
type Scale = [number,number,number];
const percent: Scale = [25,50,75];

function layer(id: string, labelAr: string, unit: string, stops: Scale, read: Measure, invert = false) {
  function level(value: number) {
    const index = stops.filter(stop => value >= stop).length;
    return (invert ? index : 3-index) as SeverityLevel;
  }
  const labels = ['<'+stops[0], stops[0]+'–<'+stops[1], stops[1]+'–<'+stops[2], '≥'+stops[2]];
  return { id, labelAr, unit, read, level,
    legend: labels.map((label,i)=>({label, color: SEVERITY_FILLS[invert ? i : 3-i]})) };
}
function region(field: keyof Region, divisor = 1): Measure {
  return (g,s) => {
    const value = s.economy?.regions[g.id]?.[field];
    return value == null ? undefined : value / divisor;
  };
}

export const regionalLayers = [
  layer('recovery','التعافي الخدمي','%',percent, g => g.reconstructionScore * 100),
  layer('people','السكان','ألف نسمة',[500,1000,2000], g=>g.population/1000),
  layer('density','الكثافة التقديرية','نسمة/كم²',[50,150,300], g=>g.population/area[g.id]),
  layer('migration','النازحون المقيمون','ألف نسمة',[20,100,250], g=>(g.idpPopulation ?? 0)/1000,true),
  layer('building','مشاريع قيد الإنشاء','مشروع',[1,2,3],(g,s)=>s.industry?.assets.filter(a=>a.province===g.id && a.progress<a.duration).length ?? 0),
  layer('gas','توليد المحطات الجديدة','ميغاواط',[1,60,120],(g,s)=>s.industry?.assets.reduce((n,a)=>
    n+(a.province===g.id && a.sector==='power' ? 12*a.output : 0),0) ?? 0),
  layer('health','الرعاية الصحية','%',percent,(g,s)=>s.economy?.regions[g.id]?.health ?? g.activeHospitalsPct),
  layer('gdp','الناتج المحلي','مليون دولار',[500,1000,2500],region('gdpUSD',1e6)),
  layer('industry','الإنتاج الصناعي','مليون دولار',[50,150,500],region('industryUSD',1e6)),
  layer('farm','الإنتاج الزراعي','مليون دولار',[50,150,500],region('agricultureUSD',1e6)),
  layer('jobs','التوظيف','%',[50,70,90],region('employmentPct')),
  layer('poverty','الفقر','%',percent,region('poverty'),true),
  layer('education','التعليم','%',percent,region('education')),
  layer('water','المياه','%',percent,region('water')),
  layer('homes','المساكن','ألف مسكن',[50,150,300],region('housing',1000)),
  layer('roads','الربط الطرقي','%',percent,region('roads')),
  layer('pollution','الضرر البيئي','%',percent,(g,s)=>s.economy?.regions[g.id] ? 100-s.economy.regions[g.id].environment : undefined,true),
  layer('satisfaction','الرضا العام','%',percent,region('satisfaction')),
];
export function layerLabel(item: typeof regionalLayers[number], game: GameState) {
  return item.id === 'health' && !game.economy ? 'المشافي العاملة' : item.labelAr;
}

export function regionalMap(id: string, game: GameState) {
  const item = regionalLayers.find(l=>l.id===id);
  if (!item) return;
  const values = Object.values(game.governorates).map(g=>{
    const value = item.read(g,game);
    const level = value === undefined ? 0 : item.level(Math.round(value));
    const badge = {value:value === undefined ? '—' : String(Math.round(value)), suffix:value !== undefined && item.unit==='%'?'%':''};
    const severity = {level,fill:value === undefined ? 'var(--c-panel)' : SEVERITY_FILLS[level],
      tone:'var(--c-text)',isCrisis:false};
    return [g.id,{badge,severity}] as const;
  });
  const ready = values.some(([,v])=>v.badge.value !== '—');
  const legend = ready ? item.legend : [{label:'يتاح بعد إقفال أول دور', color:'var(--c-panel)'}];
  return { ...item, labelAr: layerLabel(item, game), legend, byId:Object.fromEntries(values) };
}
