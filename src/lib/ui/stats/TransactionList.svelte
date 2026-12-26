<script lang="ts">
  import { ACCOUNT_NAMES, CATEGORY_NAMES, type GovernmentTransaction } from '../../engine/ledger';

  let { rows, title }: { rows: GovernmentTransaction[]; title: string } = $props();
  let open = $state(false);
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
</script>

{#if rows.length}
  <details bind:open class="border border-[var(--c-line)] bg-[var(--c-strip)] px-3 text-xs">
    <summary class="cursor-pointer py-3.5 font-bold text-[var(--c-accent)]">
      {title} ({rows.length})
    </summary>
    {#if open}
      <p class="pb-2 leading-relaxed text-[var(--c-muted)]">لكل حساب رصيده المستقل. لا تُجمع قيود الدين والكتلة النقدية مع التدفقات النقدية.</p>
      <ol class="divide-y divide-[var(--c-line)]">
        {#each rows as row (row.id)}
          {@const credit = row.balanceAfter > row.balanceBefore}
          <li class="py-2">
            <div class="flex flex-wrap items-baseline justify-between gap-1">
              <strong>{CATEGORY_NAMES[row.category]}</strong>
              <bdi dir="ltr" class="num font-bold">{credit ? '+' : '−'}{number.format(row.amount)} {row.currency}</bdi>
            </div>
            <div class="mt-1 flex flex-wrap justify-between gap-1 text-[var(--c-muted)]">
              <span>{ACCOUNT_NAMES[row.account]} · الدور {row.turn} · {row.recurring ? 'متكرر' : 'مرة واحدة'}</span>
              <bdi dir="ltr" class="num">{number.format(row.balanceBefore)} → {number.format(row.balanceAfter)}</bdi>
            </div>
          </li>
        {/each}
      </ol>
    {/if}
  </details>
{/if}
