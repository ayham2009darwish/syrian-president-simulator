<script lang="ts">
  import { tick } from 'svelte';
  import { CATEGORY_NAMES } from '../engine/ledger';
  import { budgetStore, previewStore } from '../stores/draft-store';
  import {
    draftComparison, comparisonRows, largestCashChanges, services, type Service,
  } from '../stores/draft-comparison';

  let summary: HTMLElement;
  let service = $state<Service | ''>('');
  let message = $state('');
  const figure = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

  function format(value: number, signed = false) {
    if (value === 0) return '0';
    const sign = value < 0 ? '−' : signed ? '+' : '';
    return sign + (Math.abs(value) < .01 ? '<0.01' : figure.format(Math.abs(value)));
  }

  let rows = $derived($draftComparison
    ? comparisonRows($draftComparison.forecast, $previewStore, service) : []);
  let changes = $derived($draftComparison && !$budgetStore.overBudget
    ? largestCashChanges($draftComparison.forecast.transactions,
        $previewStore.transactions, $draftComparison.opening.macro.parallelRateSYP) : []);

  async function togglePin() {
    message = '';
    if ($draftComparison) {
      draftComparison.clear();
    } else if (!draftComparison.save()) {
      message = 'تعذّر تثبيت المسودة. راجع الموازنة وحالة الحفظ.';
    }
    await tick();
    summary.focus();
  }
</script>

<details open={!!$draftComparison} class="border border-[var(--c-line)] bg-[var(--c-strip)] px-3 text-[13px] leading-relaxed text-[var(--c-text-2)]">
  <summary bind:this={summary} class="min-h-11 cursor-pointer py-3 font-bold text-[var(--c-accent)]">
    مقارنة مسودتين{$draftComparison ? ' · المرجع مثبّت' : ''}
  </summary>
  {#if !$draftComparison}
    <p>ثبّت قراراتك الحالية، ثم اضغط «عودة» وعدّل خياراتك. افتح المراجعة مجدداً لترى الفرق قبل إنهاء الدور.</p>
    <p class="mt-1 text-[var(--c-muted)]">يبقى المرجع لهذا الدور حتى تغيّر حالة اللعبة أو تعيد تحميل الصفحة.</p>
    <button class="kit-btn sec mt-2 w-full" type="button" disabled={$budgetStore.overBudget} onclick={togglePin}>تثبيت المسودة للمقارنة</button>
    {#if $budgetStore.overBudget}<p>عالج تجاوز الموازنة قبل التثبيت.</p>{/if}
  {:else}
    {#if $budgetStore.overBudget}
      <p class="text-[var(--c-neg)]">المسودة الحالية تتجاوز الموازنة. استعد المثبّتة أو راجع التكاليف لإظهار الفرق.</p>
    {:else}
      <p>القيم المتوقعة عند الإقفال. الفرق هو أثر اختيار الحالية بدلاً من المثبّتة.</p>
      <label class="my-2 block">
        <span class="font-bold">خدمة للمتابعة فقط</span>
        <select class="mt-1 min-h-11 w-full border border-[var(--c-line-strong)] bg-[var(--c-panel)] px-2 text-[var(--c-text)]" bind:value={service}>
          <option value="">من دون متابعة</option>
          {#each Object.entries(services) as [key, label]}
            <option value={key}>{label}</option>
          {/each}
        </select>
      </label>
      <table class="w-full table-fixed border-collapse text-center">
        <thead><tr><th scope="col">المثبّتة</th><th scope="col">الحالية</th><th scope="col">الفرق</th></tr></thead>
        {#each rows as row}
          <tbody>
            <tr><th scope="rowgroup" colspan="3" class="border-t border-[var(--c-line)] pt-1.5 text-start font-normal text-[var(--c-muted)]">{row.label}</th></tr>
            <tr>
              {#if row.values}
                {#each row.values as value, index}
                  <td class="num pb-1.5 font-bold [overflow-wrap:anywhere]" class:gain={index === 2 && value > 0} class:loss={index === 2 && value < 0}>
                    <bdi dir="ltr">{format(value, index === 2)}</bdi>
                  </td>
                {/each}
              {:else}
                <td colspan="3" class="pb-1.5">غير محسوب</td>
              {/if}
            </tr>
          </tbody>
        {/each}
      </table>
      {#if changes.length}
        <p class="mt-1 font-bold">أبرز الفروق المالية</p>
        {#each changes as change}
          <div class="flex flex-wrap justify-between gap-x-2">
            <span>{CATEGORY_NAMES[change.category]}</span>
            <bdi dir="ltr" class="num font-bold" class:gain={change.delta > 0} class:loss={change.delta < 0}>
              {format(change.delta, true)} {change.currency}
            </bdi>
          </div>
        {/each}
        <p class="text-xs text-[var(--c-muted)]">للترتيب فقط نستخدم سعر الصرف الموازي عند بداية المقارنة.</p>
      {:else}
        <p>لا فرق في بنود الخزينة والاحتياطي.</p>
      {/if}
    {/if}
    <div class="mt-2 flex flex-wrap gap-2">
      <button type="button" class="kit-btn sec grow" onclick={() => {
        message = draftComparison.restore()
          ? 'استُعيدت المسودة المثبّتة للتعديل. لم يُنهَ الدور.'
          : 'تعذّرت الاستعادة. راجع حالة الحفظ.';
      }}>استعادة المثبّتة</button>
      <button type="button" class="kit-btn sec grow" onclick={togglePin}>إلغاء التثبيت</button>
    </div>
    <p class="mt-1 text-[var(--c-muted)]">الاستعادة تستبدل التعديلات الحالية. تُنفّذ مسودة واحدة عند التأكيد.</p>
  {/if}
  <p class="pb-2" role="status">{message}</p>
</details>

<style>
  button { min-height: 44px; }
  :is(summary, select, button):focus-visible { outline: 2px solid var(--c-accent); outline-offset: 2px; }
  .gain { color: var(--c-pos); }
  .loss { color: var(--c-neg); }
</style>
