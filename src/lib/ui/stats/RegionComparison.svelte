<script lang="ts">
  import type { Region } from '../../engine/economy';
  import { gameStore } from '../../stores/game-store';
  import { download, provincial, regionalCsv, regionalData, regionMetrics, valueText } from './dashboard';

  let { regions, turn, forecast }: { regions: Record<string, Region>; turn: number; forecast: boolean } = $props();
  let metric = $state<keyof Region>('gdpUSD');
  let data = $derived(regionalData(regions, $gameStore.governorates, metric));
  let max = $derived(Math.max(1, ...data.map(d => d.region[metric])));
</script>

<details>
  <summary>مقارنة اقتصاد المحافظات · الدور {turn}</summary>
  <div class="controls">
    <select aria-label="مؤشر المحافظات" bind:value={metric}>
      {#each regionMetrics as key}
        <option value={key}>{provincial[key].join(' · ')}</option>
      {/each}
    </select>
    <button class="kit-btn sec" type="button" aria-label="تصدير بيانات المحافظات CSV"
      onclick={() => download('syria-regions-' + turn + '.csv', regionalCsv(data, turn, forecast))}>
      تصدير CSV
    </button>
  </div>
  <ol aria-label={provincial[metric].join(' · ')}>
    {#each data as { id, name, region } (id)}
      <li>
        <span>{name}</span>
        <div aria-hidden="true"><div style:width={100 * region[metric] / max + '%'}></div></div>
        <bdi dir="ltr">{valueText(region[metric])}</bdi>
      </li>
    {/each}
  </ol>
</details>

<style>
  details { border:1px solid var(--c-line); background:var(--c-panel); font-size:13px; }
  summary { background:var(--c-chip-bg); cursor:pointer; padding:11px 12px; min-height:44px; font-weight:700; }
  summary::marker { color:var(--c-accent); }
  .controls { display:flex; gap:6px; padding:8px; }
  select { min-width:0; flex:1; padding-inline:6px; min-height:44px; cursor:pointer; background:var(--c-chip-bg); }
  ol { display:grid; grid-template-columns:auto 1fr auto; }
  li { display:grid; grid-column:1 / -1; grid-template-columns:subgrid; gap:10px; align-items:center;
    padding:6px 10px; border-top:1px solid var(--c-line); }
  li > div { background:var(--c-line); }
  li > div > div { height:6px; background:var(--c-pos); }
  bdi { text-align:right; font-weight:700; font-variant-numeric:tabular-nums; }
  @container (max-width:355px) {
    li { font-size:12px; padding-inline:6px; gap:5px; }
    select { font-size:12px; }
  }
</style>
