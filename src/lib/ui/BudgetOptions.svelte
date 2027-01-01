<script lang="ts">
  import { tick } from 'svelte';
  import { gameStore } from '../stores/game-store';
  import { draftStore, previewStore } from '../stores/draft-store';
  import { budgetOptions, type BudgetOption } from './flow/budget-options';
  import type { GameState, TurnDirectives } from '../engine/types';

  let expanded = $state(false);
  let title = $state<HTMLElement>();
  let undo = $state<HTMLButtonElement>();
  let last = $state.raw<{ game: GameState; before: TurnDirectives; option: BudgetOption } | null>(null);
  let active = $derived(last && last.game === $gameStore &&
    $draftStore[last.option.field] === last.option.draft[last.option.field] ? last : null);
  let closing = $derived($previewStore.summary.treasurySYP.projected);
  let offers = $derived(expanded && !active ? budgetOptions($gameStore, $draftStore, $previewStore) : []);
  const points = new Intl.NumberFormat('en-US', { signDisplay: 'exceptZero', maximumFractionDigits: 2 });
  const cash = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  function amount(n: number) {
    if (Math.abs(n) < 1e5) return cash.format(n) + ' ل.س';
    if (Math.abs(n) < 1e9) return cash.format(n / 1e6) + ' مليون ل.س';
    return cash.format(n / 1e9) + ' مليار ل.س';
  }
  async function apply(option: BudgetOption) {
    last = { game: $gameStore, before: $draftStore, option };
    draftStore.setField(option.field, option.draft[option.field]);
    expanded = false;
    await tick();
    undo?.focus();
  }
  async function revert() {
    if (!active) return;
    const field = active.option.field;
    draftStore.setField(field, active.before[field]);
    last = null;
    await tick();
    title?.focus();
  }
</script>

{#if active}
  <div class="trial" role="status">
    <strong>تعديل المسوّدة</strong> · {active.option.label}
    <p>رصيد الإقفال الآن <bdi>{amount(closing)}</bdi></p>
    <button class="kit-btn sec" type="button" bind:this={undo} onclick={revert}>تراجع عن التعديل</button>
    <button class="kit-btn sec" type="button" onclick={() => last = null}>احتفظ بالتعديل في المسوّدة</button>
  </div>
{:else if closing < 0 && !$gameStore.isGameOver && !$gameStore.activeEvents.length}
  <details class="budget-options" bind:open={expanded}>
    <summary bind:this={title}>قارن طرق تخفيف العجز</summary>
    {#if expanded}
      <p>كل بديل يغيّر بنداً واحداً. يستمرّ بعد اعتماد الدور حتى تعدّله. تغطية العجز الآن لا تضمن توازن الدور التالي.</p>
      {#each offers as option (option.field)}
        <article>
          <strong>{option.label}</strong>
          <p>رصيد الإقفال <bdi class:negative={option.closing < 0}>{amount(option.closing)}</bdi>
            {#if option.closing < 0} · تغطية جزئية{/if}
          </p>
          {#if option.field === 'foodSubsidyLevel'}
            <p>تغيّر الاحتقان الوطني <bdi dir="ltr">{points.format(option.unrestDelta)}</bdi> نقطة</p>
          {:else}
            <p>تغيّر ثقة المستثمرين <bdi dir="ltr">{points.format(option.investorDelta)}</bdi> نقطة</p>
          {/if}
          <button type="button" class="kit-btn sec" aria-label={'جرّب في المسوّدة · ' + option.label}
            onclick={() => apply(option)}>جرّب هذا البديل</button>
        </article>
      {:else}
        <p>استُنفدت بدائل الاتصالات والدخل ودعم الغذاء. راجع كلفة المشاريع الجديدة أو بنود الإنفاق الأخرى.</p>
      {/each}
    {/if}
  </details>
{/if}

<style>
  details, .trial { border:1px solid var(--c-line); background:var(--c-panel); padding-inline:12px;
    font-size:13px; line-height:1.55; color:var(--c-text-2); overflow-wrap:anywhere; }
  summary { color:var(--c-accent); padding-block:11px; cursor:pointer; font-weight:700; min-height:44px; }
  article, .trial { padding-block:10px; }
  article { border-top:1px solid var(--c-line); }
  strong { color:var(--c-text); font-size:14px; }
  p { margin-block:3px 6px; }
  bdi { color:var(--c-text); font-weight:700; font-variant-numeric:tabular-nums; }
  bdi.negative { color:var(--c-neg); }
  button { width:100%; min-height:44px; margin-top:5px; }
</style>
