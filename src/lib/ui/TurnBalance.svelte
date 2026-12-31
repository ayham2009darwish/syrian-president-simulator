<script lang="ts">
  import { MAX_TURNS } from '../engine/constants';
  import { CATEGORY_NAMES } from '../engine/ledger';
  import { treasuryStatement } from '../engine/treasury';
  import { OPENING_RECOVERY } from '../engine/governance';
  import { gameStore } from '../stores/game-store';
  import { budgetStore, previewStore } from '../stores/draft-store';
  import { politicalMargin } from '../stores/political-margin';
  import { formatBillionSYP } from './flow/review-items';

  const trends = {
    funded: 'رصيد مغطّى', recovered: 'تغطية العجز', new: 'دخول في العجز',
    growing: 'اتّساع العجز', shrinking: 'تقلّص العجز', unchanged: 'عجز ثابت'
  };
  let bill = $derived(treasuryStatement($gameStore.macro.treasurySYP, $previewStore.audit, $previewStore.transactions));
  let pressure = $derived($previewStore.transactions
    .filter(row => row.source === 'treasurySYP').sort((a,b) => b.amount - a.amount).slice(0, 2));
  let loans = $derived($previewStore.transactions.filter(row => row.account === 'reservesUSD' && row.category === 'loan')
    .reduce((sum, r) => sum + r.balanceAfter - r.balanceBefore, 0));
  let cover = $derived($previewStore.seventhTurn);
  let recovery = $derived($previewStore.audit.politicalRecoveryPC ?? 0);
  let remaining = $derived($budgetStore.remainingPC);
  let warn = $derived(remaining < $politicalMargin && remaining >= 0);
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

{#if cover && !$budgetStore.overBudget}
  <section class:warning={!cover.available} aria-label="استحقاق الدور السابع">
    <strong>استحقاق الدور السابع · {cover.available ? 'تغطية متاحة' : 'الموارد غير كافية'}</strong>
    <p>يتطلّب أقلّ الخيارات كلفة {cover.requiredPC} نقطة و{decimal.format(cover.requiredSYP / 1e9)} مليار ل.س.
      {#if cover.neededUSD > 0}
        تغطية النقص من الاحتياطي تحتاج إلى <bdi>{usd(cover.neededUSD)}</bdi> بسعر الصرف المتوقّع.
      {/if}
    </p>
    {#if !cover.available}
      <p>ينقصك {cover.missingPC > 0 ? decimal.format(cover.missingPC) + ' نقطة' : ''}
        {cover.missingPC > 0 && cover.missingUSD > 0 ? 'و' : ''}{#if cover.missingUSD > 0}<bdi>{usd(cover.missingUSD)}</bdi>{/if}.
        أجّل بنداً أو اعتمد وساطة مؤقتة في الدور التالي مقابل تراجع الثقة وزيادة الاحتقان.</p>
    {/if}
  </section>
{/if}

<details>
  <summary>حساب الخزينة · {trends[bill.trend]}</summary>
  <p>المبالغ بمليار ليرة سورية قبل أزمات الدور التالي.</p>
  <dl>
    {@render line('رصيد البداية', bill.opening)}
    {@render line('إيرادات محصّلة', bill.revenue)}
    {@render line('تشغيل قبل الفائدة', -bill.operations)}
    {@render line('صافي التشغيل قبل الفائدة', bill.primary, true)}
    {@render line('فائدة العجز السابق', -bill.interest)}
    {@render line('استثمار ومشتريات', -bill.investment)}
    {@render line('الرصيد دون إصدار نقدي', bill.closing - bill.printing, true)}
    {@render line('إصدار نقدي', bill.printing)}
    {@render line('رصيد الإقفال', bill.closing, true)}
  </dl>
  {#if bill.once > 0}<p>تتضمن الإيرادات <bdi dir="ltr">{formatBillionSYP(bill.once)}</bdi> مليار ليرة لمرة واحدة.</p>{/if}
  {#if pressure.length}
    <strong>أكبر بنود الإنفاق</strong>
    <dl>{#each pressure as row}{@render line(CATEGORY_NAMES[row.category], row.amount)}{/each}</dl>
  {/if}
  {#if $gameStore.turnNumber < MAX_TURNS && bill.nextInterest > 0}
    <p>إذا بقي العجز كما هو، تبلغ الفائدة في الدور التالي <bdi dir="ltr">{formatBillionSYP(bill.nextInterest)}</bdi> مليار ليرة.</p>
  {/if}
  <p>تغيّر الاحتياطي دون حصيلة القروض الجديدة <bdi>{usd($previewStore.summary.reservesUSD.delta - loans)}</bdi>.
    القروض بالدولار تزيد الاحتياطي. مزاد الدولار يسحب الليرات من السوق ولا يضيفها إلى الخزينة.</p>
</details>

<details>
  <summary class:warning={warn}>الرصيد السياسي · {warn ? 'دون الهامش' : decimal.format(remaining) + ' بعد الحجز'}
    {#if recovery > 0} · استرداد <bdi dir="ltr">+{recovery}</bdi> عند الإقفال{/if}
  </summary>
  <label>هامش التنبيه
    <select bind:value={$politicalMargin}>
      <option value={0}>بلا تنبيه</option>
      <option value={20}>20 نقطة</option>
      <option value={30}>30 نقطة</option>
    </select>
  </label>
  <p>المتبقّي بعد حجز القرارات <bdi dir="ltr">{decimal.format(remaining)}</bdi> نقطة. الهامش للتنبيه فقط ولا يخصم أي نقاط.</p>
  {#if warn}<p>لبلوغ الهامش، أجّل إنفاق <bdi dir="ltr">{decimal.format($politicalMargin - remaining)}</bdi> نقطة أو أضف قراراً يكسبك رصيداً.</p>{/if}
  {#if $gameStore.turnNumber <= OPENING_RECOVERY.lastTurn}
    <p>في أول ستة أدوار تسترد حتى {OPENING_RECOVERY.step} نقاط عند الإقفال إذا بقي أقل من {OPENING_RECOVERY.ceiling} نقطة، حتى حدّ {OPENING_RECOVERY.ceiling}. تُضاف بعد تنفيذ القرارات ولا تموّلها مسبقاً.</p>
  {/if}
</details>

<style>
  details, section { background:var(--c-strip); border:1px solid var(--c-line); padding-inline:12px; font-size:13px; line-height:1.6; color:var(--c-text-2); }
  section { border-inline-start:3px solid var(--c-pos); padding-block-start:9px; }
  section.warning { border-inline-start-color:var(--c-accent); }
  summary { min-height:44px; cursor:pointer; padding-block:11px; font-weight:700; color:var(--c-text); }
  .warning, strong { color:var(--c-accent); }
  p { margin-bottom:9px; }
  dl { margin-bottom:10px; }
  dl div, label { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:4px; padding-block:4px; }
  dd { font-weight:700; color:var(--c-text); }
  .subtotal { border-top:1px solid var(--c-line); font-weight:700; }
  .negative { color:var(--c-neg); }
  select { min-height:44px; background:var(--c-panel); padding-inline:10px; color:var(--c-text); border:1px solid var(--c-line); }
</style>
