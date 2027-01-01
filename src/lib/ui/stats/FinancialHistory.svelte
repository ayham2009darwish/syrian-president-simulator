<script lang="ts">
  import { ACCOUNT_NAMES, CATEGORY_NAMES } from '../../engine/ledger';
  import { currentCampaign } from '../../stores/campaign';
  import { gameStore } from '../../stores/game-store';
  import { download, period } from './dashboard';
  import { financialCsv, financialHistory, type FinancialStep } from './financial-history';

  let open = $state(false);
  let failed = $state(false);
  let history = $state.raw<FinancialStep[] | null>(null);
  let turns = $derived([...new Set(history?.map(s => s.turn))].reverse());
  let turn = $state(0);
  let steps = $derived(history?.filter(s => s.turn === turn) ?? []);
  let account = $state('');
  const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const signed = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });

  $effect(() => {
    const campaign = currentCampaign();
    history = null;
    failed = false;
    if (!open || $gameStore !== campaign.game) return;
    const controller = new AbortController();
    financialHistory(campaign, controller.signal).then(result => {
      if (!controller.signal.aborted) {
        history = result;
        turn = result.at(-1)?.turn ?? 0;
        account = '';
      }
    }).catch(() => { if (!controller.signal.aborted) failed = true; });
    return () => controller.abort();
  });
</script>

<details class="financial-history" bind:open>
  <summary>سجل الحركات المالية</summary>
  {#if open}
    {#if failed}
      <p role="alert">تعذّرت مطابقة السجل مع الحفظ. بقيت الحملة كما هي.</p>
    {:else if !history}
      <p role="status">جارٍ مطابقة الحركات مع قرارات الحملة…</p>
    {:else if !history.length}
      <p>يبدأ السجل بأول قرار معتمد بعد نقطة الحفظ المتاحة.</p>
    {:else}
      <div class="filters">
        <label>الدور
          <select bind:value={turn}>
            {#each turns as t}<option value={t}>{t} · {period(t)}</option>{/each}
          </select>
        </label>
        <label>الحساب
          <select bind:value={account}>
            <option value="">كل الحسابات</option>
            {#each Object.entries(ACCOUNT_NAMES) as [key, name]}
              <option value={key}>{name}</option>
            {/each}
          </select>
        </label>
      </div>
      {#each steps as step (step.index)}
        {@const rows = step.entries.filter(r => !account || r.account === account)}
        <section>
          <h4>{step.title}</h4>
          <div class="pair"><span>الخزينة · ل.س</span><bdi dir="ltr">{decimal.format(step.beforeSYP)} → {decimal.format(step.afterSYP)}</bdi></div>
          <div class="pair"><span>الاحتياطي · دولار</span><bdi dir="ltr">{decimal.format(step.beforeUSD)} → {decimal.format(step.afterUSD)}</bdi></div>
          {#if step.wage}
            <p>الأجر الشهري <bdi dir="ltr">{decimal.format(step.wage.nominal)}</bdi> ل.س،
              ما يعادل <bdi dir="ltr">{decimal.format(step.wage.real)}</bdi> ل.س بأسعار بداية الحملة.
              {#if step.wage.increase > 0}
                زيادة <bdi dir="ltr">{step.wage.increase}%</bdi> {step.wage.recurring ? 'متكررة' : 'لمرة واحدة'}.
              {/if}
            </p>
          {/if}
          {#if rows.length}
            <details class="lines">
              <summary>تفاصيل القيود · {rows.length}</summary>
              {#each rows as row (row.id)}
                <div class="receipt">
                  <div class="pair">
                    <strong>{CATEGORY_NAMES[row.category]}</strong>
                    <bdi dir="ltr">{signed.format(row.balanceAfter - row.balanceBefore)} {row.currency}</bdi>
                  </div>
                  <span>{ACCOUNT_NAMES[row.account]} · {row.recurring ? 'متكرر' : 'مرة واحدة'}</span>
                  <div><bdi dir="ltr">{decimal.format(row.balanceBefore)} → {decimal.format(row.balanceAfter)}</bdi></div>
                </div>
              {/each}
            </details>
          {:else}
            <p>{account ? 'لا حركة في الحساب المختار.' : 'لا أثر مالي مباشر.'}</p>
          {/if}
        </section>
      {/each}
      <button type="button" class="kit-btn sec"
        onclick={() => history && download('syria-transactions.csv', financialCsv(history))}>
        تصدير كل الحركات CSV
      </button>
      <p>يشمل التصدير جميع الحسابات منذ بداية السجل المتاح في الدور {turns.at(-1)}. لا يشمل تغييرات المسوّدة.</p>
    {/if}
  {/if}
</details>

<style>
  .financial-history { border:1px solid var(--c-line); background:var(--c-panel);
    padding-inline:12px; color:var(--c-text-2); font-size:13px; line-height:1.55; }
  summary { min-height:44px; padding-block:11px; font-weight:700; color:var(--c-accent); cursor:pointer; }
  .filters { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr)); gap:8px; }
  select, button { margin-top:4px; min-height:44px; width:100%; }
  select { background:var(--c-strip); border:1px solid var(--c-line); padding-inline:6px; color:var(--c-text); }
  p { margin-block:6px 10px; }
  h4, strong { color:var(--c-text); }
  section, .receipt { border-top:1px solid var(--c-line); margin-top:8px; padding-block:8px; }
  .pair { display:flex; flex-wrap:wrap; justify-content:space-between; gap:3px 8px; margin-block:4px; }
  bdi { color:var(--c-text); font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
</style>
