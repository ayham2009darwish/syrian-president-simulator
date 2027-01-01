<script lang="ts">
  import { gameStore } from '../../stores/game-store';
  import { previewStore } from '../../stores/draft-store';
  import { locateOption } from '../shell/section-nav';
  import { sectorLines, sectorNames, trend, type SectorId } from './sectors';

  const key = 'phoenix.report.pins';
  function loadPins(): SectorId[] {
    try {
      const value = JSON.parse(localStorage.getItem(key) ?? '[]');
      return Array.isArray(value) ? Object.keys(sectorNames).filter(id => value.includes(id)) as SectorId[] : [];
    } catch { return []; }
  }
  let pins = $state(loadPins());
  let selected = $state<SectorId | null>(null);
  const tones = { better: 'تحسّن', worse: 'تراجع', flat: 'ثابت', first: 'أول تقدير' };
  let sectors = $derived(sectorLines($gameStore, $previewStore)
    .sort((a,b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id))));

  function pin(id: SectorId) {
    pins = pins.includes(id) ? pins.filter(p => p !== id) : [...pins, id];
    try { localStorage.setItem(key, JSON.stringify(pins)); } catch { /* In-memory preferences still work. */ }
  }
</script>

<section class="brief" aria-label="موجز القطاعات">
  <p>المتوقّع بعد الدور مقارنةً بالوضع الحالي</p>
  {#each sectors as row (row.id)}
    {@const state = trend(row)}
    {@const picked = selected === row.id}
    <article class:chosen={picked}>
      <button class="heading" type="button" aria-expanded={picked}
        onclick={() => selected = picked ? null : row.id}>
        <span class="label">
          <strong>{#if pins.includes(row.id)}<span aria-label="مثبّت">★</span> {/if}{sectorNames[row.id]}</strong>
          <small>{row.metric}</small>
        </span>
        <span class="reading">
          <bdi dir="ltr">{row.projected == null ? '—' : row.format(row.projected)}</bdi>
          <small class={state}>{tones[state]}</small>
        </span>
        <span aria-hidden="true" class="arrow">{picked ? '−' : '+'}</span>
      </button>
      {#if picked}
        <div class="detail">
          <p>الحالي · {#if row.current != null}<bdi dir="ltr">{row.format(row.current)}</bdi>{:else}تتوفر القراءة بعد أول دور{/if}</p>
          <p>{row.caption}</p>
          <p class="method">{row.detail}</p>
          <div class="actions">
            <button type="button" class="kit-btn sec" onclick={() => locateOption(row.option)}>{row.link}</button>
            <button type="button" aria-pressed={pins.includes(row.id)} onclick={() => pin(row.id)}>
              {pins.includes(row.id) ? 'إلغاء التثبيت' : 'تثبيت في الأعلى'}
            </button>
          </div>
        </div>
      {/if}
    </article>
  {/each}
</section>

<style>
  .brief { font-size:14px; line-height:1.55; }
  .brief > p, small, .method { color:var(--c-muted); font-size:12px; }
  .brief > p { padding-block:2px 8px; }
  article { background:var(--c-panel); border:1px solid var(--c-line); }
  article + article { margin-top:5px; }
  article.chosen { border-color:var(--c-accent); }
  button { min-height:44px; cursor:pointer; }
  button:focus-visible { outline:2px solid var(--c-accent); outline-offset:-2px; }
  .heading { width:100%; display:grid; grid-template-columns:1fr auto 16px; align-items:center; gap:10px; text-align:start; padding:8px 12px; }
  .label,.reading { display:grid; min-width:0; }
  .reading { text-align:end; }
  .reading bdi { font-size:16px; font-weight:700; font-variant-numeric:tabular-nums; }
  .arrow, .actions button[aria-pressed], strong span { color:var(--c-accent); }
  .arrow { font-size:18px; text-align:center; }
  .better { color:var(--c-pos); }
  .worse { color:var(--c-neg); }
  .detail { background:var(--c-strip); padding:10px 12px; border-top:1px solid var(--c-line); }
  .detail p + p { margin-top:4px; }
  .actions { display:flex; flex-wrap:wrap; gap:4px 12px; align-items:center; margin-top:10px; }
  .actions button { font-size:13px; padding-inline:8px; }
</style>
