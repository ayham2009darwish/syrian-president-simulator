<script lang="ts">
  import { TRADE_CUSTOMS_MAX, allowances, taxDefaults, taxLabels, type TaxPolicy } from '../../../engine/policy';
  import { previewTurn } from '../../../engine/turn-manager';
  import { draftStore, previewStore } from '../../../stores/draft-store';
  import { gameStore } from '../../../stores/game-store';
  import { number, setTaxes, taxKeys } from './development-view';

  const presets = [
    { personal: 4, consumption: 3, customs: 0, property: 0 },
    { personal: 6, consumption: 5, customs: 4, property: 3 },
  ];
  let taxes = $derived($draftStore.taxes ?? taxDefaults);
  let economy = $derived($previewStore.economy);
  let proceeds = $derived($previewStore.transactions.find(row => row.category === 'taxes')?.amount ?? 0);
  let compliance = $derived($previewStore.audit.compliance);
  let showExamples = $state(false);
  let prior = $state<TaxPolicy | null>(null);
  const points = new Intl.NumberFormat('en-US', { signDisplay: 'exceptZero', maximumFractionDigits: 1 });
  // Only run alternatives while explicitly comparing. Keep exemptions and
  // every other choice, including the two principal tax rates, unchanged.
  let examples = $derived(showExamples ? presets.map(rates => {
    const policy = { ...rates, allowance: taxes.allowance };
    const alt = previewTurn($gameStore, { ...$draftStore, taxes: policy });
    return { policy, delta: alt.summary.treasurySYP.projected - $previewStore.summary.treasurySYP.projected };
  }) : []);
  function tryPolicy(policy: TaxPolicy) {
    prior = { ...taxes };
    setTaxes(policy);
  }
</script>

<div class="additional">
  <h3>الضرائب الإضافية <small>مستمرّة حتى التعديل</small></h3>
  {#each taxKeys as key}
    <label class="rate">
      {taxLabels[key]}
      <input type="range" min="0" max="20" step="1" value={taxes[key]} aria-label={taxLabels[key]}
        aria-valuetext={taxes[key] + '%'} oninput={e => setTaxes({ ...taxes, [key]: e.currentTarget.valueAsNumber })} />
      <bdi dir="ltr">{taxes[key]}%</bdi>
    </label>
  {/each}
  <label class="allowance">الإعفاء الضريبي
    <select value={taxes.allowance} onchange={e => setTaxes({ ...taxes, allowance: e.currentTarget.value as TaxPolicy['allowance'] })}>
      {#each Object.entries(allowances) as [id, label]}
        <option value={id}>{label}</option>
      {/each}
    </select>
  </label>
  <p>يخفض الإعفاء حصيلة هذه الضرائب بنسبة <bdi dir="ltr">15%</bdi>. تتدرج الحوافز مع المعدّل المرجّح وتنعدم عند تصفير الضرائب.</p>
  <dl aria-live="polite">
    <div><dt>التحصيل المتوقع</dt><dd><bdi dir="ltr">{number(proceeds / 1e9)}</bdi> مليار ل.س</dd></div>
    {#if economy}
      <div><dt>ثقة المستثمرين المتوقعة</dt><dd><bdi dir="ltr">{number(economy.confidence)}/100</bdi></dd></div>
      <div><dt>النشاط غير الرسمي المتوقع</dt><dd><bdi dir="ltr">{number(economy.informalPct)}%</bdi></dd></div>
    {/if}
  </dl>
  <p>قد تخفض المعدلات العالية ثقة المستثمرين وتزيد النشاط غير الرسمي.</p>
  {#if taxes.customs > TRADE_CUSTOMS_MAX}
    <p class="danger">تتجاوز الجمارك سقف الاتفاقات التجارية. تفقد الاتفاقات السارية عائد الدور وتنخفض الثقة.</p>
  {/if}
  {#if compliance}
    <details>
      <summary>كيف حُسب الامتثال عند الجباية؟</summary>
      <dl>
        {#each [['الأساس', compliance.base], ['الكهرباء', compliance.power], ['كفاءة الوزارات', compliance.competence], ['الفساد', compliance.corruption], ['احتقان المحافظات', compliance.unrest], ['الدمج', compliance.integration]] as [label, factor]}
          <div><dt>{label}</dt><dd><bdi dir="ltr">{points.format(Number(factor) * 100)}</bdi> نقطة</dd></div>
        {/each}
        <div><dt>الامتثال المطبّق</dt><dd><bdi dir="ltr">{number(compliance.applied * 100)}%</bdi></dd></div>
      </dl>
      <p>يتراوح الامتثال بين 12٪ و88٪. تدخل حصة النشاط غير الرسمي والفساد أيضاً في حساب الضرائب الإضافية. قد يتغيّر المؤشر لاحقاً عند تسوية التوظيف.</p>
    </details>
  {/if}
  <details bind:open={showExamples}>
    <summary>جرّب توزيعاً ضريبياً</summary>
    <p>فرق رصيد الخزينة عن مسودتك الحالية عند الإقفال. تبقى الإعفاءات ورسوم الاتصالات وضريبة الشركات كما اخترتها.</p>
    {#each examples as example}
      <div class="example">
        <div class="rates">
          {#each taxKeys as key}
            <span>{taxLabels[key]} <bdi dir="ltr">{example.policy[key]}%</bdi></span>
          {/each}
        </div>
        <strong>فرق الخزينة <bdi dir="ltr">{points.format(example.delta / 1e9)}</bdi> مليار ليرة</strong>
        <button type="button" class="kit-btn sec" disabled={taxKeys.every(k => taxes[k] === example.policy[k])}
          onclick={() => tryPolicy(example.policy)}>جرّب في المسودة</button>
      </div>
    {/each}
    {#if prior}
      <button type="button" class="kit-btn sec" onclick={() => { if (prior) setTaxes(prior); prior = null; }}>استعادة النسب السابقة</button>
    {/if}
  </details>
  {#if $draftStore.taxes}
    <button type="button" class="kit-btn sec" onclick={() => draftStore.setField('taxes', undefined)}>تصفير الضرائب وإلغاء الإعفاء</button>
  {/if}
</div>

<style>
  .additional { font-size:14px; line-height:1.55; color:var(--c-text); padding-bottom:8px; }
  h3, dd, summary { font-weight:700; }
  small, p { color:var(--c-text-2); }
  p { margin-block:7px; }
  .rates { display:grid; grid-template-columns:repeat(auto-fit,minmax(96px,1fr)); gap:5px 10px; margin-block:6px; }
  .rate { display:grid; align-items:center; grid-template-columns:6em minmax(0, 1fr) 3em; }
  .rate bdi { text-align:left; }
  input { height:44px; width:100%; min-width:0; cursor:pointer; accent-color:var(--c-accent); }
  .allowance, dl div { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:5px; }
  select { min-height:44px; background:var(--c-bg); color:var(--c-text); padding-inline:8px; border:1px solid var(--c-line); }
  dl, .example { background:var(--c-strip); padding:8px; margin-block:6px; }
  dl div { padding-block:4px; }
  summary { min-height:44px; cursor:pointer; padding-block:11px; border-top:1px solid var(--c-line); }
  summary, strong, label:focus-within { color:var(--c-accent); }
  button { width:100%; min-height:44px; margin-top:5px; }
  .danger { color:var(--c-neg); }
</style>
