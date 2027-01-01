<script lang="ts">
  import { MAX_TURNS } from '../engine/constants';
  import { CATEGORY_NAMES } from '../engine/ledger';
  import { treasuryStatement } from '../engine/treasury';
  import { gameStore } from '../stores/game-store';
  import { previewStore } from '../stores/draft-store';
  import { formatBillionSYP } from './flow/review-items';

  const trends = {
    funded: 'رصيد مغطّى', recovered: 'تغطية العجز', new: 'دخول في العجز',
    growing: 'اتّساع العجز', shrinking: 'تقلّص العجز', unchanged: 'عجز ثابت'
  };
  let bill = $derived(treasuryStatement($gameStore.macro.treasurySYP, $previewStore.audit, $previewStore.transactions));
  let expenses = $derived($previewStore.audit.expendedSYP);
  let entries = $derived($previewStore.transactions
    .filter(row => row.account === 'treasurySYP' && row.category !== 'printing')
    .sort((a, b) => b.amount - a.amount));
  let sources = $derived(entries.filter(row => row.destination === 'treasurySYP').slice(0, 2));
  let pressure = $derived(entries.filter(row => row.source === 'treasurySYP').slice(0, 2));
  let loans = $derived($previewStore.transactions.filter(row => row.account === 'reservesUSD' && row.category === 'loan')
    .reduce((sum, r) => sum + r.balanceAfter - r.balanceBefore, 0));
  const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  function usd(value: number) {
    return value !== 0 && Math.abs(value) < 10000 ? decimal.format(value) + ' دولار' :
      decimal.format(value / 1e6) + ' مليون دولار';
  }
</script>

{#snippet line(label: string, value: number, subtotal = false)}
  <div class:subtotal>
    <dt>{label}</dt>
    <dd><bdi dir="ltr" class="num" class:negative={value < 0}>{formatBillionSYP(value)}</bdi></dd>
  </div>
{/snippet}

<details class="treasury-breakdown">
  <summary>
    <span class="heading">
      <span>حساب الخزينة · {trends[bill.trend]}</span>
      <span class="unit">مليار ل.س</span>
      <span class="toggle" aria-hidden="true"></span>
    </span>
    <span class="totals">
      <span>الإيرادات <bdi dir="ltr" class="num">{formatBillionSYP(bill.revenue)}</bdi></span>
      <span>النفقات <bdi dir="ltr" class="num">{formatBillionSYP(expenses)}</bdi></span>
      {#if bill.printing > 0}
        <span>إصدار نقدي <bdi dir="ltr" class="num">{formatBillionSYP(bill.printing)}</bdi></span>
      {/if}
      <span>صافي الدور <bdi dir="ltr" class="num" class:negative={bill.change < 0} class:positive={bill.change > 0}>{bill.change > 0 ? '+' : ''}{formatBillionSYP(bill.change)}</bdi></span>
    </span>
  </summary>
  <p>يُضاف صافي الدور إلى رصيد البداية. تُدفع الرواتب ونفقات الوزارات والدعم حتى لو لم تعدّل أي قرار.</p>
  <dl>
    {@render line('رصيد البداية', bill.opening)}
    {@render line('إيرادات محصّلة', bill.revenue)}
    {@render line('تشغيل قبل الفائدة', -bill.operations)}
    {@render line('صافي التشغيل قبل الفائدة', bill.primary, true)}
    {@render line('فائدة العجز السابق', -bill.interest)}
    {@render line('استثمار ومشتريات', -bill.investment)}
    {@render line('الرصيد دون إصدار نقدي', bill.closing - bill.printing, true)}
    {@render line('إصدار نقدي', bill.printing)}
    {@render line('رصيد الإقفال قبل الأزمات', bill.closing, true)}
  </dl>
  {#if bill.once > 0}<p>تتضمن الإيرادات <bdi dir="ltr">{formatBillionSYP(bill.once)}</bdi> مليار ليرة لمرة واحدة.</p>{/if}
  {#if sources.length}
    <strong>أكبر مصادر الإيرادات</strong>
    <dl>{#each sources as row}{@render line(CATEGORY_NAMES[row.category], row.amount)}{/each}</dl>
  {/if}
  {#if pressure.length}
    <strong>أكبر بنود الإنفاق</strong>
    <dl>{#each pressure as row}{@render line(CATEGORY_NAMES[row.category], row.amount)}{/each}</dl>
  {/if}
  {#if $gameStore.turnNumber < MAX_TURNS && bill.nextInterest > 0}
    <p>إذا بقي العجز كما هو، تبلغ الفائدة في الدور التالي <bdi dir="ltr">{formatBillionSYP(bill.nextInterest)}</bdi> مليار ليرة.</p>
  {/if}
  <p>تغيّر الاحتياطي دون حصيلة القروض الجديدة <bdi>{usd($previewStore.summary.reservesUSD.delta - loans)}</bdi>.
    زيادة الاحتياطي بالدولار لا تسدّ عجز الخزينة بالليرة تلقائياً. مزاد الدولار يسحب الليرات من السوق ولا يضيفها إلى الخزينة.</p>
</details>

<style>
  details { background:var(--c-strip); border:1px solid var(--c-line); padding-inline:10px; font-size:13px; line-height:1.55; color:var(--c-text-2); }
  summary { list-style:none; cursor:pointer; padding-block:8px; }
  summary::-webkit-details-marker { display:none; }
  summary:focus-visible { outline:2px solid var(--c-accent); outline-offset:2px; }
  .heading { display:flex; align-items:center; gap:6px; font-weight:700; color:var(--c-text); }
  .unit { margin-inline-start:auto; font-size:12px; font-weight:500; color:var(--c-muted); white-space:nowrap; }
  .toggle::before { content:'+'; color:var(--c-accent); }
  details[open] .toggle::before { content:'−'; }
  .totals { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,5rem),1fr)); gap:5px; margin-block-start:5px; font-size:12px; }
  .totals span { display:flex; flex-wrap:wrap; justify-content:space-between; gap:0 6px; align-items:baseline; }
  .totals span + span { padding-inline-start:6px; border-inline-start:1px solid var(--c-line); }
  .totals bdi { font-size:14px; font-weight:700; color:var(--c-text); }
  strong { color:var(--c-accent); }
  p, dl { margin-bottom:9px; }
  dl div { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:4px; padding-block:4px; }
  dd { font-weight:700; color:var(--c-text); }
  .subtotal { border-top:1px solid var(--c-line); font-weight:700; }
  bdi.negative { color:var(--c-neg); }
  bdi.positive { color:var(--c-pos); }
</style>
