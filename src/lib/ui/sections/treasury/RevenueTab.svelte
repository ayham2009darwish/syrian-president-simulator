<script lang="ts">
  import AdditionalTaxes from './AdditionalTaxes.svelte';
  import { flip } from 'svelte/animate';
  import { draftStore, projectedAuditStore, projectedTurnStore, projectedTransactionsStore } from '../../../stores/draft-store';
  import { uiStore } from '../../../stores/ui-store';
  import FxChip from '../../kit/FxChip.svelte';
  import GroupDivider from '../../kit/GroupDivider.svelte';
  import Lever from '../../kit/Lever.svelte';
  import { buildFilteredDisplayRows, flipDuration } from '../../kit/reorder';
  import { isSectionOptionRelated } from '../../shell/section-nav';

  type RevenueKey =
    | 'corporateTaxRate'
    | 'telecomExciseRate'
    | 'nassibTransitFeeUSD'
    | 'remittanceCaptureSpread';

  const REVENUE_KEYS: readonly RevenueKey[] = [
    'corporateTaxRate',
    'telecomExciseRate',
    'nassibTransitFeeUSD',
    'remittanceCaptureSpread',
  ];

  let selectedStat = $derived($uiStore.selectedStatForOptions);
  let openExplainers = $state<Record<string, boolean>>({});

  function toggleExplainer(key: string): void {
    openExplainers[key] = !openExplainers[key];
  }

  let displayRows = $derived(
    buildFilteredDisplayRows(
      REVENUE_KEYS,
      selectedStat,
      (k) => k,
      (k) => isSectionOptionRelated(selectedStat, k),
      () => 0
    )
  );

  function receipts(category: 'corporate' | 'telecom' | 'transit' | 'remittances') {
    return $projectedTransactionsStore.find(t => t.category === category)?.amount ?? 0;
  }
  let complianceRate = $derived($projectedAuditStore.compliance?.applied ?? $projectedTurnStore.taxCompliancePct.projected / 100);
  let corporateTaxB = $derived(receipts('corporate') / 1e9);
  let telecomExciseB = $derived(receipts('telecom') / 1e9);
  let transitRevenueM = $derived(receipts('transit') / 1e6);
  let remittanceCapturedM = $derived(receipts('remittances') / 1e6);
</script>

<div class="flex flex-col gap-2" role="tabpanel" aria-label="الإيرادات">
  <details class="border border-[var(--c-line)] bg-[var(--c-panel)] px-3 text-sm">
    <summary class="min-h-11 cursor-pointer py-3 font-bold text-[var(--c-accent)]">الضرائب الإضافية والإعفاءات · الامتثال {Math.round(complianceRate * 100)}%</summary>
    <AdditionalTaxes />
  </details>
  {#each displayRows as row (row.key)}
    <div animate:flip={{ duration: flipDuration() }}>
      {#if row.kind === 'divider'}
        <GroupDivider label="غير مرتبط بهذا المؤشر" count={row.count} />
      {:else if row.item === 'corporateTaxRate'}
        <!-- Corporate Tax Rate -->
        <Lever
          title="ضريبة أرباح الشركات والمنشآت"
          display={`${$draftStore.corporateTaxRate}%`}
          value={$draftStore.corporateTaxRate}
          min={10}
          max={35}
          step={1}
          default={22}
          ariaLabel="ضريبة أرباح الشركات"
          minLabel="10%"
          maxLabel="35%"
          onchange={(value) => draftStore.setField('corporateTaxRate', value)}
          explainerOpen={openExplainers.corp ?? false}
          onToggleExplainer={() => toggleExplainer('corp')}
          dimmed={Boolean(selectedStat) && !row.related}
        >
          {#snippet chips()}
            <FxChip text={`+${corporateTaxB.toFixed(2)} مليار ل.س للخزينة`} tone="good" />
            <FxChip text={`امتثال ${Math.round(complianceRate * 100)}%`} />
            <FxChip
              text={$draftStore.corporateTaxRate > 25 ? 'يقلص الاستثمار' : 'يشجع الامتثال'}
              tone={$draftStore.corporateTaxRate > 25 ? 'bad' : 'good'}
            />
          {/snippet}
          {#snippet explainer()}
            تُحصّل الضريبة بالليرة السورية. رفعها يزيد إيرادات الخزينة وقد يضعف الاستثمار ويزيد التهرّب.
          {/snippet}
        </Lever>
      {:else if row.item === 'telecomExciseRate'}
        <!-- Telecom Excise Tax -->
        <Lever
          title="رسم الإنفاق الاستهلاكي على الاتصالات"
          display={`${$draftStore.telecomExciseRate}%`}
          value={$draftStore.telecomExciseRate}
          min={5}
          max={30}
          step={1}
          default={15}
          ariaLabel="رسم الاتصالات"
          minLabel="5%"
          maxLabel="30%"
          onchange={(value) => draftStore.setField('telecomExciseRate', value)}
          explainerOpen={openExplainers.telecom ?? false}
          onToggleExplainer={() => toggleExplainer('telecom')}
          dimmed={Boolean(selectedStat) && !row.related}
        >
          {#snippet chips()}
            <FxChip text={`+${telecomExciseB.toFixed(2)} مليار ل.س للخزينة`} tone="good" />
            <FxChip
              text={$draftStore.telecomExciseRate > 20 ? 'ضغط معيشي متصاعد' : 'عبء معتدل'}
              tone={$draftStore.telecomExciseRate > 20 ? 'bad' : 'good'}
            />
          {/snippet}
          {#snippet explainer()}
            يدخل رسم الاتصالات إلى الخزينة بالليرة السورية. رفعه يزيد العبء على المستهلكين.
          {/snippet}
        </Lever>
      {:else if row.item === 'nassibTransitFeeUSD'}
        <!-- Nassib truck transit fee -->
        <Lever
          title="رسم عبور الشاحنة في معبر نصيب"
          display={`$${$draftStore.nassibTransitFeeUSD}`}
          value={$draftStore.nassibTransitFeeUSD}
          min={200}
          max={800}
          step={50}
          default={450}
          ariaLabel="رسوم الترانزيت"
          minLabel="$200"
          maxLabel="$800"
          onchange={(value) => draftStore.setField('nassibTransitFeeUSD', value)}
          explainerOpen={openExplainers.transit ?? false}
          onToggleExplainer={() => toggleExplainer('transit')}
          dimmed={Boolean(selectedStat) && !row.related}
        >
          {#snippet chips()}
            <FxChip text={`+$${transitRevenueM.toFixed(2)}M للاحتياطي`} tone="good" />
            <FxChip
              text={transitRevenueM > 0 ? 'إيراد معبر نصيب' : 'لا إيراد متوقع'}
              tone={transitRevenueM > 0 ? 'good' : 'neutral'}
            />
          {/snippet}
          {#snippet explainer()}
            تدفع كل شاحنة أجنبية <bdi dir="ltr">${$draftStore.nassibTransitFeeUSD}</bdi>. تُضاف حصيلة الرسوم بالدولار إلى الاحتياطي.
          {/snippet}
        </Lever>
      {:else if row.item === 'remittanceCaptureSpread'}
        <!-- Remittance Capture Spread -->
        <Lever
          title="نسبة الاقتطاع من الحوالات الخارجية"
          display={`${$draftStore.remittanceCaptureSpread}%`}
          value={$draftStore.remittanceCaptureSpread}
          min={5}
          max={25}
          step={1}
          default={10}
          ariaLabel="هامش اقتطاع الحوالات"
          minLabel="5%"
          maxLabel="25%"
          onchange={(value) => draftStore.setField('remittanceCaptureSpread', value)}
          explainerOpen={openExplainers.remit ?? false}
          onToggleExplainer={() => toggleExplainer('remit')}
          dimmed={Boolean(selectedStat) && !row.related}
        >
          {#snippet chips()}
            <FxChip
              text={`+$${remittanceCapturedM}M للاحتياطي`}
              tone={$draftStore.remittanceCaptureSpread > 15 ? 'bad' : 'good'}
            />
            <FxChip
              text={$draftStore.remittanceCaptureSpread > 15
                ? 'اقتطاع طارئ يخفض الثقة'
                : $draftStore.remittanceCaptureSpread <= 7
                  ? 'ثقة شعبية +2'
                  : 'اقتطاع اعتيادي'}
              tone={$draftStore.remittanceCaptureSpread > 15
                ? 'bad'
                : $draftStore.remittanceCaptureSpread <= 7
                  ? 'good'
                  : 'neutral'}
            />
          {/snippet}
          {#snippet explainer()}
            {#if $draftStore.remittanceCaptureSpread > 15}
              يرفع الاقتطاع الطارئ الاحتياطي، لكنه يخفض الثقة ويرفع سعر الدولار في السوق الموازية.
            {:else}
              يُضاف المبلغ المقتطع إلى احتياطي الدولار. تحصل على نقطتَي ثقة إذا لم تتجاوز النسبة <bdi dir="ltr">7%</bdi>.
            {/if}
          {/snippet}
        </Lever>
      {/if}
    </div>
  {/each}
</div>
