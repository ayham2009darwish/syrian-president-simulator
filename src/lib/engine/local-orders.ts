import type { TurnDirectives } from './types';

export type LocalOrder = 'power' | 'demining';

// The original slot stays readable by legacy saves. Allocation order never depends on click order.
export function localIds(d: TurnDirectives, kind: LocalOrder): string[] {
  const ids = kind === 'power'
    ? [d.powerBoostGovId, ...(d.additionalPowerGovIds ?? [])]
    : [d.deminingPriorityId, ...(d.additionalDeminingGovIds ?? [])];
  return [...new Set(ids.filter((id): id is string => !!id))].sort();
}

export function withLocalIds(d: TurnDirectives, kind: LocalOrder, ids: string[]): TurnDirectives {
  const [first = null, ...rest] = [...new Set(ids)].sort();
  return kind === 'power'
    ? { ...d, powerBoostGovId: first, additionalPowerGovIds: rest.length ? rest : undefined }
    : { ...d, deminingPriorityId: first, additionalDeminingGovIds: rest.length ? rest : undefined };
}

export function setLocalOrder(d: TurnDirectives, kind: LocalOrder, id: string, selected: boolean) {
  const ids = localIds(d, kind).filter(key => key !== id);
  if (selected) ids.push(id);
  return withLocalIds(d, kind, ids);
}
