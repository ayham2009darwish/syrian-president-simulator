import { contractKey, quoteConstructionActions, quoteContracts, sectors } from './development';
import { LOCAL_GRID } from './energy';
import { localIds } from './local-orders';
import { quoteDemining } from './spatial';
import type { GameState, TurnDirectives } from './types';

interface Item {
  id: string;
  province: string;
  title: string;
  turns: number;
  usd: number;
  syp: number;
  pc: number;
  grant: number;
}

/** Gross invoices and restricted financing. A draft charge is not a posted transaction. */
export function provincialOrders(game: GameState, draft: TurnDirectives) {
  const rows: Item[] = [];
  let available = game.macro.grantBucketUSD ?? 0;
  for (const id of new Set(draft.provincialProjects)) {
    const gov = Object.values(game.governorates).find(g => g.strategicProject.id === id);
    if (!gov || gov.strategicProject.isExecuted) continue;
    const project = gov.strategicProject;
    const grant = Math.min(available, project.costUSD);
    available -= grant;
    rows.push({ id: 'proj_' + id, province: gov.id, title: project.titleAr, turns: 1,
      usd: project.costUSD, syp: project.costSYP, pc: project.costPoliticalCapital, grant });
  }
  for (const kind of ['power', 'demining'] as const) {
    for (const province of localIds(draft, kind)) {
      if (!Object.hasOwn(game.governorates, province)) continue;
      const q = kind === 'power' ? LOCAL_GRID : quoteDemining(game.governorates[province], draft.provincialProjects);
      rows.push({ id: kind + '_' + province, province, turns: 1, usd: q.costUSD, syp: q.costSYP, pc: 0, grant: 0,
        title: kind === 'power' ? 'شبكة الكهرباء المحلية' : q.costUSD ? 'إزالة الألغام' : 'يغطي المشروع كامل التلوث' });
    }
  }
  return { rows, available };
}

export function projectPortfolio(game: GameState, draft: TurnDirectives) {
  const { rows } = provincialOrders(game, draft);
  for (const q of quoteContracts(game, draft)?.items ?? []) {
    rows.push({ id: 'construction_' + contractKey(q.order), province: q.order.province, turns: q.duration,
      title: sectors[q.order.sector].name, usd: q.costUSD, syp: q.costSYP, grant: 0, pc: 0 });
  }
  for (const op of quoteConstructionActions(game, draft)?.items ?? []) {
    const asset = game.industry?.assets.find(a => a.id === op.id);
    if (asset) rows.push({ id: 'works_' + op.id, province: asset.province, title: op.title,
      turns: 1, usd: op.costUSD, syp: 0, grant: 0, pc: 0 });
  }
  const total = rows.reduce((t, i) => ({ usd: t.usd + i.usd - i.grant, grant: t.grant + i.grant,
    syp: t.syp + i.syp, pc: t.pc + i.pc }), { usd: 0, grant: 0, syp: 0, pc: 0 });
  return { rows, total };
}
