<script lang="ts">
  import {
    foodFile, foodRegister, foodVenues, quoteFoodInspection,
    type FoodVenue, type FoodStatus, type FoodInspection,
  } from '../../../engine/food-safety';
  import { tick } from 'svelte';
  import { sectionNav } from '../../shell/section-nav';
  import { MAX_TURNS } from '../../../engine/constants';
  import { draftStore } from '../../../stores/draft-store';
  import { gameStore } from '../../../stores/game-store';

  const stages: Record<FoodStatus, string> = {
    routine: 'جولة وقائية',
    reported: 'بلاغ قيد التحقق',
    clean: 'العينة مطابقة',
    dismissed: 'لم يُثبت الفحص صحة البلاغ',
    pending: 'مخالفة موثّقة',
    recalled: 'سُحبت الدفعة وبقي التحقق من التصحيح',
    verified: 'تأكّد التصحيح ونُشرت النتيجة',
    annulled: 'قُبل اعتراض المنشأة وأُلغي الضبط',
  };
  const labels = {
    inspect: 'إضافة جولة إلى المسودة',
    recall: 'إضافة سحب الدفعة إلى المسودة',
    verify: 'إضافة إعادة الفحص إلى المسودة',
  };
  const venues = Object.keys(foodVenues) as FoodVenue[];
  let open = $state(false);
  $effect(() => {
    if (!$sectionNav.inspectionRequested) return;
    open = true;
    sectionNav.requestInspection(false);
  });
  let picked = $state<{province: string; venue: FoodVenue}>();
  let queued = $derived($draftStore.foodInspection);
  let register = $derived(foodRegister($gameStore));
  let priority = $derived(register.filter(f => f.status === 'pending' || f.status === 'recalled' || f.atRisk));
  let reports = $derived(register.filter(f => f.inspected).sort((a, b) =>
    (b.verified || b.recalled || b.inspected) - (a.verified || a.recalled || a.inspected)));
  let safe = $derived(reports.filter(f => ['clean','dismissed','verified','annulled'].includes(f.status)).length);
  let target = $derived(picked ?? queued ?? priority[0] ?? register.find(f => f.status === 'reported') ?? register[0]);
  let file = $derived(foodFile($gameStore, target));
  let action = $derived<FoodInspection['action']>(!file.inspected ? 'inspect' : file.needsRecall ? 'recall' : 'verify');
  let order = $derived<FoodInspection>({ province: file.province, venue: file.venue, action });
  let quote = $derived(quoteFoodInspection($gameStore, order));
  let booked = $derived(quoteFoodInspection($gameStore, queued));
  let first = $derived(!$gameStore.flags['inspectionCredit_' + file.province]);

  let heading = $state<HTMLHeadingElement>();
  async function focusFile(province: string, venue: FoodVenue, reveal = false) {
    picked = { province, venue };
    if (reveal) {
      await tick();
      if (!heading) return;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'center' });
    }
  }
</script>

<details class="food-safety" bind:open data-decree-id="foodInspection">
  <summary>رقابة الأغذية · {queued ? 'قرار معلّق' : priority.length ? 'للمتابعة ' + priority.length : 'الجولات والبلاغات'}</summary>
  {#if open}
    <p>فريق واحد لكل دور. {reports.length ? 'ملفّات مطابقة بعد الفحص أو التصحيح ' + safe + ' من ' + reports.length : 'لم تبدأ الجولات بعد.'}</p>
    {#if priority.length}
      <div class="priority">
        <h4>بحاجة إلى متابعة</h4>
        {#each priority as item}
          <button type="button" class="kit-btn sec" onclick={() => focusFile(item.province, item.venue, true)}>
            {$gameStore.governorates[item.province].nameAr} · {foodVenues[item.venue]} · {item.needsRecall ? 'سحب دفعة' : item.inspected ? 'إعادة فحص' : 'بلاغ'}{item.atRisk ? ' · خطر أزمة' : ''}
          </button>
        {/each}
      </div>
    {/if}
    <div class="picker">
      <label>المحافظة المستهدفة
        <select value={file.province} onchange={e => focusFile(e.currentTarget.value, file.venue)}>
          {#each Object.values($gameStore.governorates) as g}
            <option value={g.id}>{g.nameAr}</option>
          {/each}
        </select>
      </label>
      <label>نوع المنشأة
        <select value={file.venue} onchange={e => focusFile(file.province, e.currentTarget.value as FoodVenue)}>
          {#each venues as venue}
            <option value={venue}>{foodVenues[venue]}</option>
          {/each}
        </select>
      </label>
    </div>
    <section>
      <h4 bind:this={heading} tabindex="-1">{stages[file.status]}</h4>
      {#if file.atRisk}
        <p class="risk">تأخر حسم الملف وقد تظهر أزمة مرتبطة بهذا النوع من المنشآت.</p>
      {/if}
      {#if file.status === 'pending'}
        <p>{file.needsRecall ? 'اسحب الدفعة المتأثرة أولاً ثم أعد الفحص في دور لاحق.' : 'انتهت مهلة التصحيح. أعد الفحص لمراجعة الاعتراض والتأكد من سلامة الإنتاج.'}</p>
        {#if file.appeal}
          <p>قدّمت المنشأة اعتراضاً. عند قبوله يُلغى الضبط بلا مكافأة، وتُدفع كلفة إعادة الفحص في الحالتين.</p>
        {/if}
        {#if $gameStore.turnNumber === file.inspected + 1}
          <p>اتخذ الإجراء هذا الدور لتفادي دخول الملف في سحب الأزمات.</p>
        {/if}
      {:else if !file.inspected}
        <p>يُسجّل الفريق النتيجة في السجل الإلكتروني. عند ثبوت مخالفة تتاح للمنشأة مهلة للتصحيح والاعتراض قبل إعادة الفحص.</p>
      {/if}
      {#if quote && !queued}
        {#if action !== 'verify' && $gameStore.turnNumber === MAX_TURNS}
          <p class="risk">هذا الدور الأخير. لن تتاح إعادة الفحص في دور لاحق.</p>
        {/if}
        <p>الكلفة لمرة واحدة · {quote.costSYP / 1e6} مليون ليرة</p>
        {#if action === 'verify'}
          <p>عند ثبوت التصحيح تتحسن صحة المحافظة حتى نقطتين. {first ? 'أول تصحيح فيها يمنح نقطة ثقة ونقطة رصيد سياسي ضمن السقف.' : 'سبق احتساب مكافأة المحافظة.'}</p>
        {/if}
        <button type="button" class="kit-btn sec" onclick={() => {
          focusFile(order.province, order.venue);
          draftStore.setField('foodInspection', { ...order });
        }}>{labels[action]}</button>
      {/if}
    </section>
    {#if queued}
      <section>
        <p aria-live="polite">{booked ? booked.title + ' · ' + booked.costSYP / 1e6 + ' مليون ليرة' : 'القرار المعلّق غير متاح.'}</p>
        <button type="button" class="kit-btn sec" onclick={() => draftStore.setField('foodInspection', undefined)}>إلغاء قرار الرقابة</button>
      </section>
    {/if}
    <details class="register">
      <summary>سجل البلاغات ونتائج الجولات</summary>
      <p>ملف واحد لكل نوع في المحافظة خلال الحملة. لا تُحتسب البلاغات دليلاً على المخالفة. أرقام المحاكاة تخص العيّنات المفحوصة فقط.</p>
      <p>قد تتفاقم البلاغات مع طول انقطاع الكهرباء والاضطراب المحلي. سحب الدفعة يوقف خطرها، ويحتاج التصحيح إلى إعادة فحص. لا تغيّر الجولات نسبة المشافي العاملة.</p>
      {#each [...reports, ...register.filter(f => f.status === 'reported')] as item}
        <button type="button" onclick={() => focusFile(item.province, item.venue, true)}>
          {$gameStore.governorates[item.province].nameAr} · {foodVenues[item.venue]}
          {#if item.inspected} · الدور {item.verified || item.recalled || item.inspected}{/if}
          <span>{stages[item.status]}</span>
        </button>
      {/each}
    </details>
  {/if}
</details>

<style>
  .food-safety { margin-block:8px; padding-inline:12px; background:var(--c-strip); border:1px solid var(--c-line); font-size:14px; color:var(--c-text); line-height:1.55; }
  summary { min-height:44px; padding-block:11px; font-weight:700; color:var(--c-accent); cursor:pointer; }
  p { color:var(--c-text-2); margin-block:7px; }
  .picker { display:flex; flex-wrap:wrap; gap:8px; margin-block:10px; }
  label { flex:1 1 130px; min-width:0; position:relative; }
  label::after { content:''; position:absolute; inset-inline-end:15px; bottom:19px;
    width:8px; height:8px; border-bottom:2px solid currentColor; border-right:2px solid currentColor;
    transform:rotate(45deg); pointer-events:none; }
  button, select { font:inherit; min-height:44px; max-width:100%; width:100%; white-space:normal; }
  button { margin-block:3px; }
  select, .register button { background:var(--c-bg); padding:6px 9px; color:var(--c-text); border:1px solid var(--c-line); }
  /* Native iOS menus can force a white face while retaining the light theme text. */
  select { appearance:none; -webkit-appearance:none; padding-inline-end:34px; font-size:16px; }
  .register button { text-align:start; }
  .priority { max-height:11rem; overflow-y:auto; }
  .register span { display:block; color:var(--c-text-2); }
  section { margin-block:10px; padding:10px; background:var(--c-panel); border-inline-start:3px solid var(--c-accent); }
  .risk { color:var(--c-neg); }
  h4 { font-weight:700; font-size:15px; }
</style>
