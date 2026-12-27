<script lang="ts">
  import type { Observation } from '../../engine/economy';
  import { changeText, metrics, national, period, plot, valueText, yearAgo, type Metric } from './dashboard';

  let { rows, notes }: { rows: Observation[]; notes: string[][] } = $props();
  let metric = $state<Metric>('gdp');
  let chosen = $state<number | null>(null);
  let hover = $state<number | null>(null);
  let comparison = $state(-1);
  let width = $state(300);
  const height = 134;

  let current = $derived(Math.min(hover ?? chosen ?? rows.length - 1, rows.length - 1));
  let row = $derived(rows[current]);
  let value = $derived(row[metric]);
  let base = $derived(comparison < 0 ? rows[current - 1] : rows[comparison]);
  let annual = $derived(yearAgo(rows, row.turn));
  let graph = $derived(plot(rows.map(r => r[metric]), width, height));
  let point = $derived(graph.points[current]);
  let dateTicks = $derived(rows.map((_, i) => i).filter(i =>
    i === rows.length - 1 || (i % Math.ceil(rows.length / 5) === 0 && rows.length - i > Math.max(1, rows.length / 8))
  ));

  function inspect(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const rect = (e.currentTarget as HTMLInputElement).getBoundingClientRect();
    hover = Math.round((rows.length - 1) * Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
  }
</script>

<section class="chart">
  <div class="selects">
    <select aria-label="المؤشر الوطني" bind:value={metric}>
      {#each metrics as key}
        <option value={key}>{national[key][0]}</option>
      {/each}
    </select>
    <select aria-label="الدور المعروض" value={current} onchange={e => chosen = +e.currentTarget.value}>
      {#each rows as r, i}
        <option value={i}>الدور {r.turn} · {period(r.turn)}</option>
      {/each}
    </select>
  </div>

  <div class="reading" aria-live="polite">
    <strong dir="ltr">{valueText(value)}</strong>
    <span>{national[metric][1]}</span>
    {#if rows.length > 1}
      <small>الدور {row.turn} من {rows.at(-1)?.turn}</small>
    {/if}
  </div>
  {#if rows.length > 1}
    <div class="plot" dir="ltr" bind:clientWidth={width}
      style:margin-left={Math.max(66, ...graph.ticks.map(t => 13 + 7 * t.text.length)) + 'px'}>
      <svg width="100%" height={height + 28} aria-hidden="true">
        <defs>
          <linearGradient id="history-fill" x1="0" x2="0" y1="0" y2="1">
            <stop stop-color="var(--c-pos)" stop-opacity=".33" />
            <stop offset="100%" stop-color="var(--c-pos)" stop-opacity=".02" />
          </linearGradient>
        </defs>
        {#each graph.ticks as tick}
          <path d="M0 {tick.y} H{width}" stroke="var(--c-line)" stroke-dasharray="3 3" />
          <text x="-9" y={tick.y + 4} text-anchor="end">{tick.text}</text>
        {/each}
        {#if graph.zero !== null}
          <path d="M0 {graph.zero} H{width}" stroke="var(--c-line-strong)" />
        {/if}
        <polygon points="0,{height} {graph.line} {width},{height}" fill="url(#history-fill)" />
        <polyline points={graph.line} fill="none" stroke="var(--c-pos)" stroke-width="2.75" stroke-linejoin="round" />
        {#each graph.points as p, i}
          {#if notes[i]?.length}
            <circle cx={p.x} cy={p.y} r="2.6" fill="var(--c-panel)" stroke="var(--c-pos)" stroke-width="1.5" />
          {/if}
        {/each}
        {#if base}
          {@const marker = graph.points[rows.indexOf(base)]}
          <path d="M{marker.x} 0 V{height}" stroke="var(--c-muted)" stroke-dasharray="3 4" />
          <rect x={marker.x-3} y={marker.y-3} width="6" height="6" fill="var(--c-text)" />
        {/if}
        <path d="M{point.x} 0 V{height}" stroke="var(--c-accent)" />
        <circle cx={point.x} cy={point.y} r="8" fill="var(--c-accent)" opacity=".21" />
        <circle cx={point.x} cy={point.y} r="4.5" fill="var(--c-accent)" stroke="var(--c-panel)" stroke-width="2" />
        {#each dateTicks as i}
          <text x={graph.points[i].x} y={height + 19} text-anchor="middle">{rows[i].turn}</text>
        {/each}
      </svg>
      <input dir="ltr" type="range" min="0" max={rows.length - 1} step="1" value={current}
        aria-label="استكشاف الأدوار" aria-valuetext="الدور {row.turn} · {period(row.turn)} · {valueText(value)} {national[metric][1]}"
        onpointermove={inspect} onpointerleave={() => hover = null}
        onpointerdown={() => { if (hover !== null) chosen = hover; hover = null; }}
        oninput={e => { hover = null; chosen = +e.currentTarget.value; }} />
    </div>
    <div class="compare">
      <label>
        <span>■ مقارنة مع</span>
        <select aria-label="الدور المرجعي" bind:value={comparison}>
          <option value={-1}>الدور السابق</option>
          {#each rows as r, i}
            <option value={i}>{r.turn} · {period(r.turn)}</option>
          {/each}
        </select>
      </label>
      <div>
        <span>التغيّر النسبي</span>
        <bdi dir="ltr">{changeText(value, base?.[metric])}</bdi>
        <small dir="ltr">{base ? valueText(base[metric], true) : '—'}</small>
      </div>
      <div title={annual ? period(annual.turn) : 'لا يتوفر سجل للموسم نفسه قبل عام'}>
        <span>التغيّر السنوي</span>
        <bdi dir="ltr">{changeText(value, annual?.[metric])}</bdi>
        <small dir="ltr">{annual ? valueText(annual[metric], true) : '—'}</small>
      </div>
    </div>
    {#if !base?.[metric] || !annual?.[metric]}
      <p class="hint">— لا تتوفر قراءة للمقارنة أو أن قيمتها صفر.</p>
    {/if}
  {:else}
    <p class="hint">هذه أول قراءة مسجّلة. يظهر مسار المؤشر بعد نهاية دور آخر.</p>
  {/if}
  <aside>
    <h4>قرارات الدور {row.turn} <span>· {period(row.turn)}</span></h4>
    <p>{notes[current]?.join('، ') || 'لا توجد قرارات مسجّلة.'}</p>
    <small>التوجيهات المطلوبة وتسويات الأزمات. قد تتأثر النتيجة بعوامل أخرى.</small>
  </aside>
</section>

<style>
  .chart { background:var(--c-panel); border:1px solid var(--c-line); font-size:13px; }
  .selects { display:grid; grid-template-columns: 1.15fr 1fr; gap:1px; background:var(--c-line); }
  select { min-width:0; width:100%; min-height:44px; padding-inline:7px; color:var(--c-text); background:var(--c-chip-bg); cursor:pointer; font-weight:600; }
  select:focus-visible { outline:2px solid var(--c-accent); outline-offset:-2px; }
  .reading { padding:12px; display:flex; align-items:baseline; gap:7px; color:var(--c-text-2); flex-wrap:wrap; }
  .reading small { margin-inline-start:auto; }
  strong { font-variant-numeric:tabular-nums; color:var(--c-text); font-size:clamp(20px,7cqi,27px); line-height:1.3; overflow-wrap:anywhere; }
  .plot { position:relative; margin:4px 17px 5px 66px; }
  svg { overflow:visible; display:block; }
  text { font-size:11.5px; fill:var(--c-text-2); }
  input { position:absolute; inset:0; width:100%; height:100%; opacity:0; cursor:crosshair; touch-action:pan-y; }
  .plot:focus-within { outline:2px solid var(--c-accent); outline-offset:3px; }
  .compare { display:grid; grid-template-columns:1.4fr 1fr 1fr; border-block:1px solid var(--c-line); background:var(--c-strip); }
  .compare > * { min-width:0; display:grid; gap:4px; padding:8px; align-items:center; }
  .compare > div { text-align:center; border-inline-start:1px solid var(--c-line); }
  .compare select { font-size:12px; }
  span, .hint, small { color:var(--c-muted); font-weight:400; font-size:12px; }
  bdi { color:var(--c-text); font-size:16px; font-weight:700; overflow-wrap:anywhere; }
  .hint { margin:6px 12px; }
  aside { padding:10px 12px; background:var(--c-strip); border-inline-start:3px solid var(--c-accent); }
  h4 { color:var(--c-accent); font-weight:700; }
  aside p { color:var(--c-text); line-height:1.7; margin-block:3px; }
  @container (max-width:355px) {
    .selects select { font-size:12px; padding-inline:2px; }
    .compare > * { padding:6px 4px; }
    bdi { font-size:14px; }
  }
</style>
