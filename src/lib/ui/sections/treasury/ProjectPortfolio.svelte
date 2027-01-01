<script lang="ts">
  import { projectPortfolio } from '../../../engine/project-portfolio';
  import { sectors } from '../../../engine/development';
  import { gameStore } from '../../../stores/game-store';
  import { draftStore, budgetStore } from '../../../stores/draft-store';
  import { uiStore } from '../../../stores/ui-store';
  import { openSection, sectionNav } from '../../shell/section-nav';
  import { usd, number } from './development-view';

  let open = $state(false);
  let portfolio = $derived(projectPortfolio($gameStore, $draftStore));
  let active = $derived($gameStore.industry?.assets.filter(a => a.progress < a.duration) ?? []);
  const syp = (amount: number) => amount < 1e9 && amount > 0
    ? number(amount / 1e6) + ' مليون ل.س' : number(amount / 1e9) + ' مليار ل.س';

  function visit(id: string) {
    open = false;
    uiStore.selectGovernorate(id);
    openSection('provincial');
  }
</script>

{#if portfolio.rows.length || active.length}
  <details class="portfolio" bind:open>
    <summary>مشاريع المحافظات · {portfolio.rows.length} في المسودة · {active.length} قيد البناء</summary>
    {#if open}
      {#if portfolio.rows.length}
        {@const total = portfolio.total}
        <header>
          <strong>التمويل المطلوب للمشاريع</strong>
          <span><bdi dir="ltr">{usd(total.usd)}</bdi> من الاحتياطي · {syp(total.syp)} · {total.pc} رصيد سياسي</span>
          {#if total.grant}<span>وتغطي المنح <bdi dir="ltr">{usd(total.grant)}</bdi> من الفواتير.</span>{/if}
          {#if $budgetStore.overBudget}
            <p class="warning">المسودة تتجاوز المتاح. احذف طلباً أو راجع بقية قرارات الدور.</p>
          {:else if $draftStore.construction && !$budgetStore.constructionFunded}
            <p class="warning">لن تبدأ العقود الجديدة بسبب نقص السيولة عند التوقيع.</p>
          {/if}
        </header>
        {#each portfolio.rows as row (row.id)}
          {@const name = $gameStore.governorates[row.province].nameAr}
          <article>
            <div>
              <button class="visit" type="button" onclick={() => visit(row.province)}>
                {row.id.startsWith('works_') ? '' : name + ' · '}{row.title}
              </button>
              <p><bdi dir="ltr">{usd(row.usd)}</bdi> · {syp(row.syp)}
                {#if row.pc} · {row.pc} رصيد{/if}
                {#if row.turns > 1} · {row.turns * 6} شهراً على الأقل{:else} · هذا الدور{/if}
              </p>
              {#if row.grant}<p>منها <bdi dir="ltr">{usd(row.grant)}</bdi> من المنحة</p>{/if}
            </div>
            <button type="button" class="kit-btn sec" aria-label={'حذف طلب ' + row.title + ' في ' + name}
              onclick={() => draftStore.removeOrder(row.id)}>حذف</button>
          </article>
        {/each}
      {/if}
      {#if active.length}
        <strong>عقود سابقة</strong>
        {#each active as a (a.id)}
          <article>
            <div>
              {$gameStore.governorates[a.province].nameAr} · {sectors[a.sector].name}
              <p>منجز <bdi dir="ltr">{number(a.progress * 100 / a.duration)}%</bdi> · أدوار التأخير {a.delays}</p>
            </div>
            <button type="button" class="kit-btn sec" onclick={() => { open = false; sectionNav.setDevelopmentPage('operations'); }}>إدارة</button>
          </article>
        {/each}
      {/if}
    {/if}
  </details>
{/if}

<style>
  .portfolio { background:var(--c-strip); border:1px solid var(--c-line); padding-inline:12px; font-size:14px; line-height:1.55; overflow-wrap:anywhere; }
  summary { color:var(--c-accent); padding-block:12px; cursor:pointer; font-weight:700; }
  header { display:grid; gap:4px; padding-block:4px 12px; }
  article { display:flex; gap:10px; align-items:center; justify-content:space-between; border-top:1px solid var(--c-line); padding-block:8px; }
  article div { min-width:0; }
  .visit { color:var(--c-text); text-align:start; font-weight:700; }
  button { min-height:44px; cursor:pointer; }
  .kit-btn { flex-shrink:0; padding-inline:12px; }
  p { color:var(--c-muted); font-size:13px; }
  .warning { color:var(--c-neg); }
</style>
