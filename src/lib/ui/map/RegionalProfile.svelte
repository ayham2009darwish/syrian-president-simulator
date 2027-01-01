<script lang="ts">
  import { specializations } from '../../engine/demography';
  import { builders, sectors, type Contract, type Sector } from '../../engine/development';
  import type { GovernorateNode } from '../../engine/types';
  import { draftStore } from '../../stores/draft-store';
  import { gameStore } from '../../stores/game-store';
  import { locateOption, sectionNav } from '../shell/section-nav';
  import { formatMeasure, localPriorities, localProjects, profileMeasures, profilePages } from './regional-profile';

  let { node }: { node: GovernorateNode } = $props();
  let page = $state<keyof typeof profilePages>('projects');
  const pages = Object.keys(profilePages) as (keyof typeof profilePages)[];
  const priorities = $derived(localPriorities($gameStore, node));
  const projects = $derived(localProjects($gameStore, node, $draftStore));
  const measures = $derived(page === 'projects' ? [] : profileMeasures($gameStore, node, page));
  let choice = $state<Sector>('cement');
  const sector = $derived(projects.available.includes(choice) ? choice : projects.available[0]);

  function viewBid(order: Contract) {
    sectionNav.suggestContract(order);
    locateOption('construction');
  }
</script>

<details class="profile">
  <summary>
    التنمية في {node.nameAr}
    {#if priorities.length}
      <span class="gaps">الأولوية · {priorities.map(item => item.label).join(' · ')}</span>
    {:else}
      <span> · {specializations[node.id]?.[0]}</span>
    {/if}
  </summary>
  {#if priorities.length}
    <section aria-label="أولويات الخدمات">
      <h4>أبرز فجوات الخدمات</h4>
      {#each priorities as item}
        <p><strong>{item.label} <bdi>{formatMeasure(item)}</bdi></strong> · {item.advice}</p>
      {/each}
    </section>
  {/if}
  <div role="group" aria-label="أقسام ملف المحافظة" class="pages">
    {#each pages as id}
      <button type="button" aria-pressed={page === id} onclick={() => page = id}>{profilePages[id]}</button>
    {/each}
  </div>
  {#if page === 'projects'}
    <section aria-label="مشاريع المحافظة">
      <p>تخصص المحافظة في بداية المحاكاة · {specializations[node.id]?.[0]}</p>
      <h4>المشروع الاستراتيجي · {projects.strategicStatus}</h4>
      <p>{node.strategicProject.titleAr}</p>
      {#if projects.queued.length || projects.local.length}
        <h4>طلبات هذا الدور</h4>
        {#each projects.local as name}
          <p>{name}</p>
        {/each}
        {#each projects.queued as order}
          <div class="row">
            <p>{sectors[order.sector].name} · {builders[order.builder].name}</p>
            <button type="button" aria-label={'مراجعة عقد ' + sectors[order.sector].name}
              onclick={() => viewBid(order)}>مراجعة</button>
          </div>
        {/each}
      {/if}

      <h4>قيد الإنشاء · {projects.building.length}</h4>
      {#each projects.building as asset}
        <div class="row">
          <p>{sectors[asset.sector].name} · {builders[asset.builder].name}</p>
          <strong><bdi dir="ltr">{asset.progress}/{asset.duration}</bdi> دور</strong>
        </div>
      {/each}
      <h4>منشآت مكتملة · {projects.completed.length}</h4>
      {#each projects.completed as asset}
        <div class="row">
          <p>{asset.id === 'muslimiyah' ? 'إسمنت المسلمية' : sectors[asset.sector].name}</p>
          <strong>الحالة <bdi dir="ltr">{Math.round(asset.condition * 100)}%</bdi></strong>
        </div>
      {/each}
      {#if sector}
        <h4>خيارات التعاقد في {node.nameAr}</h4>
        <div class="picker">
          <select aria-label="منشأة جديدة في المحافظة" value={sector}
            onchange={event => choice = event.currentTarget.value as Sector}>
            {#each projects.available as key}
              <option value={key}>{sectors[key].name}</option>
            {/each}
          </select>
          <button type="button" onclick={() => viewBid({ province: node.id, sector, builder: 'local' })}>معاينة العقد</button>
        </div>
        <p>قارن العروض قبل إضافة الطلب إلى المسودة.</p>
      {/if}
    </section>
  {:else}
    <dl aria-label={profilePages[page]}>
      {#each measures as measure}
        <div class="row">
          <dt>{measure.label}</dt>
          <dd><bdi>{formatMeasure(measure)}</bdi></dd>
        </div>
      {/each}
    </dl>
    {#if measures.some(measure => measure.value == null)}
      <p class="note">تظهر القيم الناقصة بعد إقفال الدور الأول.</p>
    {/if}
  {/if}
</details>

<style>
  .profile {
    margin-top: .5rem;
    color: var(--c-text-2);
    background: var(--c-panel);
    border: 1px solid var(--c-line);
    font-size: 13px;
    line-height: 1.65;
    overflow-wrap: anywhere;
  }
  :is(summary, select, button) { scroll-margin-block-start: 4.25rem; }
  summary { min-height: 44px; padding: .7rem .75rem; cursor: pointer; color: var(--c-text); font-weight: bold; }
  .gaps { display: block; color: var(--c-accent); font-size: 12px; }
  summary span { color: var(--c-text-2); font-weight: normal; }
  section, dl { padding: .6rem .75rem; }
  section:first-of-type { border-top: 1px solid var(--c-line); }
  strong, dd { color: var(--c-text); font-weight: bold; font-variant-numeric: tabular-nums; }
  h4 { font-weight: bold; margin-bottom: .15rem; color: var(--c-accent); }
  h4:not(:first-child) { margin-top: .65rem; }
  .pages { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(4rem,100%),1fr)); gap: 1px; background: var(--c-line); }
  .row, .picker { display: flex; align-items: center; justify-content: space-between; gap: .3rem .6rem; padding: .4rem 0; flex-wrap: wrap; }
  .row + .row { border-top: 1px solid var(--c-line); }
  .row > :first-child { flex: 1 1 48%; }
  button, select {
    min-height: 44px;
    max-width: 100%;
    padding: .3rem .55rem;
    font-weight: bold;
    color: var(--c-text);
    background: var(--c-strip);
    border: 1px solid var(--c-line);
    cursor: pointer;
  }
  .pages button { padding-inline: .15rem; }
  button[aria-pressed=true] { color: var(--c-ink); background: var(--c-accent); }
  :is(button, select, summary):focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
  select { min-width: 0; flex: 1 1 8rem; }
  .note { padding: 0 .75rem .65rem; }
</style>
