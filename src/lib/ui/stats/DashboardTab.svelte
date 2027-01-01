<script lang="ts">
  import { gameStore } from '../../stores/game-store';
  import { economyPreview } from '../../stores/draft-store';
  import { currentCampaign } from '../../stores/campaign';
  import RegionComparison from './RegionComparison.svelte';
  import LedgerBlock from './LedgerBlock.svelte';
  import FinancialHistory from './FinancialHistory.svelte';
  import HistoryChart from './HistoryChart.svelte';
  import { annotations } from './annotations';
  import { download, historyCsv, period, valueText } from './dashboard';

  let rows = $derived($gameStore.statistics ?? []);
  let notes = $derived(rows.map(row => annotations(row, currentCampaign())));
  let economy = $derived($gameStore.economy ?? $economyPreview);
  let turn = $derived(rows.at(-1)?.turn ?? $gameStore.turnNumber);
  let forecast = $derived(!$gameStore.economy);

  function item(label: string, value: number, suffix = '%') {
    return { label, value: valueText(value), suffix };
  }
</script>

<div class="dashboard">
  <header>
    <h3>لوحة الرئاسة</h3>
    {#if rows.length}
      <button type="button" class="kit-btn sec" aria-label="تصدير سجل المؤشرات والقرارات CSV"
        onclick={() => download('syria-history.csv', historyCsv(rows, notes))}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path d="M8 1v9m-4-4 4 4 4-4M2 10v4h12v-4" />
        </svg>
        تصدير CSV
      </button>
    {/if}
  </header>
  <FinancialHistory />
  {#if rows.length}
    <HistoryChart {rows} {notes} />
  {:else}
    <p>يبدأ سجل المؤشرات عند إنهاء أول دور. تظهر المقارنة السنوية بعد ثلاثة أدوار مسجّلة.</p>
  {/if}

  <h4 class:forecast>{forecast ? 'توقّعات المسوّدة' : 'آخر حصيلة'} · الدور {turn} · {period(turn)}</h4>
  {#if economy}
    <div class="overview">
      {#each [
        ['الناتج الحقيقي السنوي', valueText(economy.realGDPUSD, true) + ' $'],
        ['النمو الحقيقي', valueText(economy.growthPct) + '%'],
        ['التضخم السنوي', valueText(economy.inflationPct) + '%'],
        ['الدين إلى الناتج', valueText(economy.debtRatioPct) + '%']
      ] as entry}
        <div><span>{entry[0]}</span><bdi dir="ltr">{entry[1]}</bdi></div>
      {/each}
    </div>
    <RegionComparison regions={economy.regions} {turn} {forecast} />
    <LedgerBlock title="المصارف والائتمان" rows={[
      item('الودائع', economy.depositsUSD, '$'), item('القروض القائمة', economy.loansUSD, '$'),
      item('القروض المتعثرة', economy.badLoanPct), item('سعر الفائدة', economy.interestPct),
      item('تغطية الواردات الأساسية', economy.coverageMonths, 'شهر'),
      item('ثقة المستثمرين', economy.confidence, 'نقطة')
    ]} />
    <LedgerBlock title="الناتج السنوي ومكوّنات هذا الدور" rows={[
      item('الناتج الاسمي السنوي', economy.nominalGDPUSD, '$'),
      item('نصيب الفرد الحقيقي', economy.perCapitaUSD, '$'),
      item('الاستهلاك', economy.consumptionUSD, '$'), item('الاستثمار', economy.investmentUSD, '$'),
      item('الإنفاق الحكومي', economy.governmentUSD, '$'), item('الصادرات', economy.exportsUSD, '$'),
      item('الواردات', economy.importsUSD, '$'), item('صافي الصادرات', economy.exportsUSD - economy.importsUSD, '$'),
      item('الإنتاج الصناعي', economy.industryUSD, '$'), item('الإنتاج الزراعي', economy.agricultureUSD, '$'),
      item('رأس المال', economy.capitalUSD, '$'), item('الاستثمار الأجنبي', economy.foreignInvestmentUSD, '$'),
      item('تضخم أسعار المنتجين', economy.producerInflationPct)
    ]} />
    <LedgerBlock title="سوق العمل والخدمات" rows={[
      item('البطالة', 100 - economy.employmentPct), item('تغطية الراتب للسلّة الشهرية بعد التضخم', economy.purchasingPower),
      item('تنوّع الإنتاج', economy.diversification, 'نقطة'),
      item('الزيادة الطبيعية', economy.naturalIncrease, 'نسمة'), item('خريجون جدد', economy.graduates, 'شخص'),
      item('المشاركة في سوق العمل', economy.participationPct), item('التوظيف', economy.employmentPct),
      item('الاقتصاد غير الرسمي', economy.informalPct), item('الفقر', economy.povertyPct),
      item('التعليم', economy.educationPct), item('الصحة', economy.healthPct),
      item('البيئة', economy.environmentPct), item('السكان', economy.population, 'نسمة'),
      item('المتبقّون من العائدين المحتملين', economy.availableReturns, 'شخص')
    ]} />
  {:else}
    <p>لا تتوفر بيانات اقتصادية لهذا الدور.</p>
  {/if}
</div>

<style>
  .dashboard { container-type:inline-size; display:grid; grid-template-columns:minmax(0,1fr); gap:9px; color:var(--c-text); }
  header { display:flex; align-items:center; justify-content:space-between; }
  h3 { font:700 21px/1.5 var(--font-display); }
  h4 { font-size:14px; font-weight:700; color:var(--c-pos); margin-top:3px; }
  .forecast { color:var(--c-accent); }
  p { color:var(--c-text-2); font-size:13px; line-height:1.75; }
  .overview { display:grid; grid-template-columns:repeat(2,1fr); gap:1px; background:var(--c-line); border:1px solid var(--c-line); }
  .overview > div { background:var(--c-panel); display:grid; padding:9px 12px; gap:3px; }
  .overview span { font-size:12px; color:var(--c-text-2); }
  bdi { font-size:20px; font-weight:700; justify-self:start; }
</style>
