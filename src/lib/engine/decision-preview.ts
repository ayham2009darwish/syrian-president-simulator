import { setLocalOrder } from './local-orders';
import { contracts, contractKey, withContracts, withoutConstructionAction } from './development';
import { BORDER_SWEEP, carryForward, repeatsPoliticalAction } from './directives';
import { advanceCalendar, getDefaultTurnDirectives, simulateTurnTransitions } from './turn-manager';
import { MAX_TURNS } from './constants';
import { checkFailStates } from './fail-states';
import type { GameState, TurnDirectives } from './types';

const lists = {
  terminate: 'terminatedLoanIds', loan: 'signedLoanIds', mortgage: 'executedMortgageIds',
  facility: 'signedFacilityIds', decree: 'activePoliticalActions', repudiate: 'activePoliticalActions',
  proj: 'provincialProjects',
} as const;

/** Reset just the selected review item without changing the live draft. */
export function withoutDecision(d: TurnDirectives, id: string): TurnDirectives {
  const clean = getDefaultTurnDirectives();
  const [prefix,...parts] = id.split('_');
  const key = parts.join('_');
  if (Object.hasOwn(lists,prefix)) {
    const field = lists[prefix as keyof typeof lists];
    return {
      ...d, [field]: d[field].filter(x=>x!==key),
      ...(field === 'activePoliticalActions' && key === BORDER_SWEEP ? { borderSweepRecurring: false } : {}),
    };
  }
  if (prefix === 'oligarch') {
    const decisions = {...d.oligarchDecisions};
    delete decisions[key];
    return {...d,oligarchDecisions:decisions};
  }
  if (prefix === 'demining' || prefix === 'power') return setLocalOrder(d, prefix, key, false);
  if (prefix === 'works') return withoutConstructionAction(d, key);
  if (prefix === 'construction') {
    const orders = contracts(d);
    return withContracts(d, key ? orders.filter(o => contractKey(o) !== key) : orders.slice(1));
  }
  if (id === 'terminateDeal' || id === 'partner') return {...d,terminateDeal:false,partner:undefined};
  return {...d,[id]:clean[id as keyof TurnDirectives]};
}

export function durationLabel(d: TurnDirectives, id: string) {
  if (id === 'wageBumpPercent' && d.wageRecurring) return 'تراكمي · قابل للإيقاف';
  if (id === 'partner') return 'مشروط · راجع مدّة الاتفاق';
  if (id.startsWith('works_')) return 'إجراء لهذا الدور · الفسخ نهائي';
  if (id === 'construction' || id.startsWith('construction_')) return 'عقد نهائي · قيد التنفيذ بعد الاعتماد';
  if (/^(loan_|facility_|mortgage_)/.test(id)) return 'التزام مالي مشروط';
  if (id.startsWith('decree_') && repeatsPoliticalAction(d, id.slice(7))) return 'مستمر · قابل للإلغاء';
  if (id === 'decree_' + BORDER_SWEEP) return 'مرة واحدة · يمكن طلبها مجدداً';
  if (/^(decree_|repudiate_|oligarch_|proj_)/.test(id)) return 'مرة واحدة · نهائي';
  if (/^(demining_|power_)/.test(id) || id === 'terminateDeal' || Object.hasOwn(lists,id.split('_')[0]))
    return 'مرة واحدة';
  const carried = carryForward(d);
  return carried[id as keyof TurnDirectives] === d[id as keyof TurnDirectives] ?
    'مستمر · قابل للتعديل' : 'مرة واحدة';
}

/** Marginal comparison with the same initial conditions. No guessed event
 * decisions. Stop at the first collapse or the end of the campaign. */
export function compareDecision(state: GameState, d: TurnDirectives, id: string) {
  let selected = state, baseline = state, chosen = d, alternative = withoutDecision(d,id);
  const rows = [];
  const regions = new Set<string>(), ministries = new Set<string>();
  for (let i=0; i<3 && selected.turnNumber<=MAX_TURNS; i++) {
    selected = simulateTurnTransitions(selected,chosen);
    baseline = simulateTurnTransitions(baseline,alternative);
    const a=selected.macro, b=baseline.macro;
    for (const [k,g] of Object.entries(selected.governorates)) {
      if (JSON.stringify(g) !== JSON.stringify(baseline.governorates[k])) regions.add(g.nameAr);
    }
    for (const [k,m] of Object.entries(selected.ministries)) {
      if (JSON.stringify(m) !== JSON.stringify(baseline.ministries[k])) ministries.add(m.nameAr);
    }
    const failure = checkFailStates(selected).isFailed || checkFailStates(baseline).isFailed;
    rows.push({turn:selected.turnNumber,treasury:a.treasurySYP-b.treasurySYP,
      reserves:a.reservesUSD-b.reservesUSD, pc:a.politicalCapital-b.politicalCapital,
      power:a.dailyPowerHours-b.dailyPowerHours, trust:a.civicTrust-b.civicTrust,
      risk:a.nationalRRI-b.nationalRRI, jobs:selected.economy!.employmentPct-baseline.economy!.employmentPct,
      gdp:selected.economy!.realGDPUSD-baseline.economy!.realGDPUSD, failure});
    if (failure) break;
    advanceCalendar(selected);
    advanceCalendar(baseline);
    chosen = carryForward(chosen);
    alternative = carryForward(alternative);
  }
  return { rows, regions:[...regions], ministries:[...ministries] };
}
