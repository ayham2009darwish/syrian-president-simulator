<script lang="ts">
  import { advisors, advise, positions, specialties, type Advice, type Position, type Specialty } from '../../../engine/council';
  import BidiText from '../../controls/BidiText.svelte';
  import { MAX_TURNS } from '../../../engine/constants';
  import { councilStore } from '../../../stores/campaign';
  import { upsertContract, quoteContracts } from '../../../engine/development';
  import { calculateTurnBudget, draftStore, previewStore } from '../../../stores/draft-store';
  import { gameStore } from '../../../stores/game-store';
  import { politicalMargin } from '../../../stores/political-margin';
  import { uiStore } from '../../../stores/ui-store';
  import { locateOption, sectionNav } from '../../shell/section-nav';

  let { review = false }: { review?: boolean } = $props();
  const labels = { coordinator: 'المنسّق', first: 'المستشار الأول', second: 'المستشار الثاني' };
  let open = $state(false);
  let candidate = $state<Specialty>('finance');
  let seat = $state<Position>('coordinator');
  let occupant = $derived($councilStore[seat]);
  let subject = $state<Specialty | ''>('');
  let second = $state<Specialty | ''>('');
  let message = $state('');
  let turn = $derived($gameStore.turnNumber);
  let members = $derived(positions.map(key => $councilStore[key]).filter((s): s is Specialty => !!s));
  let saved = $derived($councilStore.reminder);
  let due = $derived(saved?.due === turn);
  let lead = $derived(subject || (due && saved?.subject) || members[0] || 'finance');
  let opinions = $derived(open ? [lead, second].filter((s): s is Specialty => !!s)
    .filter((s, i, all) => all.indexOf(s) === i)
    .map(s => advise(s, $gameStore, $draftStore, $previewStore, $politicalMargin)) : []);
  let combined = $derived.by(() => {
    if (opinions.length !== 2 || !opinions.every(o => o.order)) return null;
    const plan = opinions.reduce((d, opinion) => upsertContract(d, opinion.order!), $draftStore);
    const quote = quoteContracts($gameStore, plan);
    const budget = calculateTurnBudget($gameStore, plan);
    return quote && { usd: Number((quote.costUSD / 1e6).toFixed(2)),
      syp: Number((quote.costSYP / 1e9).toFixed(2)), funded: budget.constructionFunded && !budget.overBudget };
  });
  function assign(position: Position, member?: Specialty) {
    const next = { ...$councilStore };
    if (member) next[position] = member;
    else delete next[position];
    message = councilStore.save(next) ? 'حُدّث تشكيل المجلس.' : 'تعذّر تعديل التشكيل. راجع حالة الحفظ.';
    subject = '';
    second = '';
  }
  function remember(opinion?: Advice) {
    const reminder = opinion && { subject: opinion.subject, due: turn + 1, title: opinion.title, estimate: opinion.estimate };
    message = councilStore.save({ ...$councilStore, reminder }) ?
      (opinion ? 'حُفظت التوصية للدور التالي.' : 'أُلغي التذكير.') : 'تعذّر تحديث التذكير.';
  }
  function follow(opinion: Advice) {
    if (review) uiStore.setTurnFlowStage('closed');
    if (opinion.order) sectionNav.suggestContract(opinion.order);
    locateOption(opinion.target);
    if (opinion.target === 'CABINET_HEARING') open = false;
  }
</script>

{#if !review || members.length || saved}
  <details class="council" bind:open>
    <summary>{review ? 'رأي المجلس في المسودة' : 'مجلس المستشارين'} · {due ? 'توصية للمراجعة' : members.length ? members.length + ' من 3' : 'استشارة وتشكيل'}</summary>
    {#if open}
      {#if saved}
        <section class="reminder">
          <strong>{due ? 'حان موعد المراجعة' : 'تذكير للدور ' + saved.due} · {saved.title}</strong>
          <p>التقدير عند الحفظ · <BidiText text={saved.estimate} /></p>
          <button type="button" class="kit-btn sec" onclick={() => remember()}>إلغاء التذكير</button>
        </section>
      {/if}
      {#if !review}
        <details class="roster">
          <summary>تشكيل المجلس وتبديل الأعضاء</summary>
          <p>شخصيات تخيّلية من الكادر الحالي. لا رواتب إضافية أو نقاط مطلوبة. يظهر رأي المنسّق أولاً، وتبقى التخصصات الستة متاحة ولو بقيت المقاعد شاغرة.</p>
          {#each positions as key}
            {@const member = $councilStore[key]}
            <div class="seat">
              <span>{labels[key]} · {member ? advisors[member].name : 'شاغر'}</span>
              {#if member}
                <button type="button" class="kit-btn sec" aria-label={'إعفاء ' + advisors[member].name} onclick={() => assign(key)}>إعفاء</button>
              {/if}
            </div>
          {/each}
          <label>ملف المرشّح
            <select bind:value={candidate}>
              {#each specialties as id}
                <option value={id}>{advisors[id].name} · {advisors[id].label}</option>
              {/each}
            </select>
          </label>
          <p>الخبرة · {advisors[candidate].experience}</p>
          <p>تعارض محتمل · {advisors[candidate].conflict}</p>
          <label>المقعد
            <select bind:value={seat}>
              {#each positions as key}<option value={key}>{labels[key]}</option>{/each}
            </select>
          </label>
          <button type="button" class="kit-btn sec" disabled={members.includes(candidate)} onclick={() => assign(seat, candidate)}>
            {members.includes(candidate) ? 'عضو في المجلس' : occupant ? 'استبدال ' + advisors[occupant].name + ' وتعيين ' + advisors[candidate].name : 'تعيين ' + advisors[candidate].name}
          </button>
        </details>
      {/if}
      <p>استشارة فقط. فتح الملف لا يغيّر قراراتك ولا يوقّع عقداً.</p>
      {#if members.length}
        <div class="quick">
          {#each members as id}
            <button type="button" aria-pressed={lead === id} onclick={() => { subject = id; if (second === id) second = ''; }}>{advisors[id].name} · {advisors[id].label}</button>
          {/each}
        </div>
      {/if}
      <label>موضوع الاستشارة
        <select value={lead} onchange={e => { subject = e.currentTarget.value as Specialty; if (second === subject) second = ''; }}>
          {#each specialties as id}<option value={id}>{advisors[id].label}</option>{/each}
        </select>
      </label>
      <label>رأي ثانٍ
        <select bind:value={second}>
          <option value="">من دون مقارنة</option>
          {#each specialties.filter(id => id !== lead) as id}<option value={id}>{advisors[id].label}</option>{/each}
        </select>
      </label>
      {#if combined}
        <p class="notice">يتنافس المقترحان على التمويل وفرق الإشراف. إجمالي العقود بعد جمعهما مع المسودة
          <bdi dir="ltr">{combined.usd}</bdi> مليون دولار و<bdi dir="ltr">{combined.syp}</bdi> مليار ل.س.
          {combined.funded ? 'التمويل متاح، وقد ينتظر مشروع دوره في التنفيذ.' : 'راجع الموارد أو أجّل أحد المشروعين.'}</p>
      {:else if opinions.some(o => o.order) && $draftStore.construction}
        <p class="notice">يمكن جمع عقود مختلفة في المسودة. راجع كلفة العقود معاً قبل الاعتماد.</p>
      {/if}
      {#each opinions as opinion}
        <article>
          <b>{advisors[opinion.subject].name} · {advisors[opinion.subject].label}</b>
          <h4>{opinion.title}</h4>
          <p><BidiText text={opinion.evidence} /></p>
          <p class="estimate"><BidiText text={opinion.estimate} /></p>
          <p><BidiText text={opinion.alternative} /></p>
          <div class="actions">
            <button class="kit-btn sec" type="button" onclick={() => follow(opinion)}>{opinion.order ? 'معاينة العقد' : 'مراجعة القرار'}</button>
            {#if turn < MAX_TURNS}
              <button class="kit-btn sec" type="button" onclick={() => remember(opinion)}>{saved ? 'استبدال التذكير' : 'ذكّرني الدور المقبل'}</button>
            {/if}
          </div>
        </article>
      {/each}
      <p role="status">{message}</p>
    {/if}
  </details>
{/if}

<style>
  .council { margin-block-start:8px; padding-inline:12px; background:var(--c-strip); border:1px solid var(--c-line); font-size:14px; color:var(--c-text); line-height:1.55; }
  summary { min-height:44px; padding-block:11px; font-weight:700; color:var(--c-accent); cursor:pointer; }
  .roster { border-block:1px solid var(--c-line); padding-bottom:6px; }
  .roster summary { color:var(--c-text); }
  p { color:var(--c-text-2); margin-block:7px; }
  .seat, label, .quick, .actions { display:flex; flex-wrap:wrap; gap:6px; align-items:center; justify-content:space-between; margin-block:6px; }
  .actions button,.quick button { flex:1 1 auto; }
  button, select { font:inherit; min-height:44px; max-width:100%; }
  .quick button, select { background:var(--c-bg); padding:6px 9px; color:var(--c-text); border:1px solid var(--c-line); }
  .quick button[aria-pressed=true] { border-color:var(--c-accent); color:var(--c-accent); }
  article, .reminder { margin-block:10px; padding:10px; background:var(--c-panel); border-inline-start:3px solid var(--c-accent); }
  .reminder { border-color:var(--c-pos); }
  b, .notice { color:var(--c-accent); }
  h4 { font-weight:700; font-size:16px; }
  .estimate { font-weight:700; color:var(--c-text); font-variant-numeric:tabular-nums; }
</style>
