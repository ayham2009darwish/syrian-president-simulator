<script lang="ts">
  import { onMount } from 'svelte';
  import { gameStore } from '../stores/game-store';
  import { draftStore, normalizeStoredDraft } from '../stores/draft-store';
  import { uiStore } from '../stores/ui-store';
  import { checkpoint, currentCampaign, decodeCampaign, saveWarning, saveConflict, retryNeeded, recoveryPrefix, type Campaign } from '../stores/campaign';
  import { listSlots, loadSlot, storeSlot, type SlotInfo } from '../stores/campaign-slots';
  import { CAMPAIGN_KEY, LEGACY_GAME, LEGACY_DRAFT } from '../stores/save-migration';
  import { branchCampaign, replayCampaign } from '../stores/replay';
  import { playedTurn } from '../records/main-achievements';
  import { difficultyNames } from '../engine/policy';
  import { ALL_EVENTS } from '../engine/deck';

  let { back, resume }: { back: () => void; resume: () => void } = $props();
  const run = currentCampaign();
  let name = $state(run.name);
  let auto = $state(run.autosave);
  let iron = $state(run.ironman);
  let locked = $derived(iron && !run.game.isGameOver);
  let status = $state('');
  let recoveryFiles = $state<string[]>([]);
  function storedTurn() {
    try {
      const raw = localStorage.getItem(CAMPAIGN_KEY);
      return raw ? playedTurn(JSON.parse(raw).game) : null;
    } catch { return null; }
  }
  let busy = $state(false);
  let slots = $state<SlotInfo[]>([]);
  let file: HTMLInputElement;
  let header: HTMLButtonElement;
  let position = $state(run.decisions.length);
  let step = $derived(run.decisions[position - 1]);
  let card = $derived(step && step.action.kind !== 'turn'
    ? ALL_EVENTS.find(e => step.action.kind !== 'turn' && e.id === step.action.eventId) : undefined);

  async function attempt(fn: () => Promise<void> | void, background = false) {
    if (busy) return;
    status = '';
    try {
      // Name changes fire on blur, before a pending save click.
      // Disabling the fieldset here would cancel the next keyboard or pointer action.
      const pending = fn();
      if (pending) {
        if (!background) busy = true;
        await pending;
      }
    } catch (error) {
      status = error instanceof Error && /[ء-ي]/.test(error.message)
        ? error.message : 'تعذّر إتمام العملية. تأكّد من مساحة التخزين وصحّة الملف.';
    } finally { if (!background) busy = false; }
  }

  onMount(() => {
    header.focus();
    try {
      recoveryFiles = Object.keys(localStorage).filter(key => key.startsWith(recoveryPrefix)).sort().reverse();
    } catch { /* Local storage may be disabled while named slots still work. */ }
    void attempt(async () => { slots = await listSlots(); });
  });

  async function configure(change: Partial<Pick<Campaign, 'autosave' | 'ironman'>>) {
    const next = { ...run, ...change, name: name.trim() || run.name };
    await checkpoint(next);
    Object.assign(run, next);
    auto = next.autosave;
    iron = next.ironman;
    status = auto ? 'تم حفظ الإعدادات والحملة.' : 'تم حفظ آخر نقطة. احفظ يدوياً بعد أي تعديل جديد.';
  }

  function download(raw: string, filename: string) {
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.download = filename;
    anchor.href = url;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function save() {
    if (locked) return;
    const named = { ...run, name: name.trim() || run.name };
    await storeSlot(named);
    run.name = named.name;
    if (auto && !$saveWarning) await checkpoint(run);
    slots = await listSlots();
    status = 'تم حفظ نسخة مستقلة.';
  }

  async function restore(c: Campaign) {
    if (locked || (c.ironman && !c.game.isGameOver)) throw new Error('لا يمكن تحميل مسار مغلق أثناء اللعب.');
    if (!confirm('ستحل هذه الحملة محل الحملة النشطة. تأكّد من حفظ مسارك الحالي أولاً. راجع طلبات المشاريع والرقابة المستعادة. أعد اختيار القروض وزيادة الأجور غير المتكرّرة إذا رغبت في تنفيذها.')) return;
    c.draft = normalizeStoredDraft(c.draft, true);
    await checkpoint(c, true);
    gameStore.restore(c);
    draftStore.restore(c.draft);
    uiStore.resetGameUi();
    uiStore.markGameStarted();
    resume();
  }

  async function importFile() {
    const selected = file.files?.[0];
    file.value = '';
    if (!selected) return;
    if (selected.size > 8_000_000) throw new Error('حجم الملف يتجاوز الحد المسموح.');
    const saved = decodeCampaign(await selected.text());
    await restore(saved);
  }

  async function fork() {
    if (iron) return;
    const next = branchCampaign(run, position);
    await storeSlot(run);
    slots = await listSlots();
    await restore(next);
  }

  function rescue() {
    const raw = [CAMPAIGN_KEY, LEGACY_GAME, LEGACY_DRAFT].map(key => [key, localStorage.getItem(key)]);
    download(JSON.stringify(Object.fromEntries(raw)), 'president-recovery.json');
  }
</script>

<section class="archive scroll-area mx-auto h-full w-full max-w-3xl overflow-y-auto p-4 text-start sm:p-8" aria-label="أرشيف الحملات">
  <header class="flex items-center justify-between gap-2">
    <h1 class="font-display text-2xl font-bold">أرشيف الحملات</h1>
    <button bind:this={header} onclick={back}>عودة</button>
  </header>
  <dl class="my-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
    <div><dt>الدور</dt><dd><bdi dir="ltr">{playedTurn(run.game)}</bdi></dd></div>
    <div><dt>الصعوبة</dt><dd>{difficultyNames[run.game.difficulty ?? 'normal']}</dd></div>
    <div><dt>البذرة</dt><dd><bdi dir="ltr">{run.game.seed}</bdi></dd></div>
    <div><dt>إصدار المحاكاة</dt><dd><bdi dir="ltr">{run.engineVersion}</bdi></dd></div>
  </dl>
  {#if $saveWarning}
    <p role="alert" class="mb-2 text-[var(--c-neg)]">{$saveWarning}</p>
    {#if $saveConflict}
      <button onclick={() => location.reload()}>إعادة تحميل آخر حفظ</button>
    {:else if $retryNeeded}
      <button class="primary" disabled={busy} onclick={() => attempt(async () => {
        await checkpoint(run);
        status = 'تم حفظ الدور ' + playedTurn(run.game);
      })}>إعادة محاولة الحفظ</button>
    {/if}
    <button onclick={() => attempt(rescue)}>تنزيل بيانات الاسترداد الأصلية{storedTurn() ? ' · الدور المحفوظ ' + storedTurn() : ''}</button>
  {/if}
  <fieldset disabled={busy || $saveConflict}>
    <div class="box">
      {#if $uiStore.hasStartedGame}
        <label class="flex flex-col gap-1 font-bold" for="campaign-name">اسم الحملة</label>
        <input id="campaign-name" dir="auto" maxlength="80" bind:value={name} onchange={() => attempt(() => configure({}), true)} />
      {/if}
      <div class="actions">
        {#if $uiStore.hasStartedGame}
          <button disabled={locked} class="primary" onclick={() => attempt(save)}>حفظ نسخة جديدة</button>
          <button disabled={locked} onclick={() => download(JSON.stringify(run), 'president-turn-' + playedTurn(run.game) + '.json')}>تصدير</button>
        {/if}
        <input bind:this={file} type="file" accept=".json,application/json" hidden onchange={() => attempt(importFile)} />
        <button disabled={locked} onclick={() => file.click()}>استيراد ملف</button>
      </div>
      {#if $uiStore.hasStartedGame}
        <div class="actions">
          <button disabled={iron} aria-pressed={auto} onclick={() => attempt(() => configure({ autosave: !auto }))}>
            الحفظ التلقائي · {auto ? 'مفعّل' : 'متوقف'}
          </button>
          {#if !iron && run.game.turnNumber === 1 && !run.decisions.length}
            <button onclick={() => {
              if (confirm('سيُفرض الحفظ التلقائي وتتوقف النسخ اليدوية والعودة إلى دور سابق حتى نهاية الحملة. هل تتابع؟')) {
                void attempt(() => configure({ ironman: true, autosave: true }));
              }
            }}>تفعيل المسار المغلق</button>
          {/if}
        </div>
        {#if iron}<p>مسار مغلق · لا عودة إلى الأدوار السابقة.</p>{/if}
      {:else}
        <p>ابدأ لعبة جديدة لتسمية الحملة وتفعيل المسار المغلق قبل توقيع الدور الأول.</p>
      {/if}
      <p class="text-sm">يحفظ هذا الإصدار مسودة مشاريع المحافظات والعقود وجولات الرقابة حتى إقفال الدور. تبقى السياسات المستمرّة، وتحتاج القروض وزيادات الأجور غير المتكرّرة إلى اختيار جديد بعد التحميل.</p>
    </div>
    <p role="status" class="mt-2 text-sm font-bold text-[var(--c-accent)]">{status}</p>
    <h2>النسخ المحفوظة على هذا الجهاز</h2>
    {#each slots as slot (slot.id)}
      <div class="flex items-center justify-between gap-2 border-b border-[var(--c-line)] py-2">
        <div class="min-w-0">
          <p id={`slot-${slot.id}`} class="font-bold wrap-anywhere"><bdi>{slot.name}</bdi></p>
          <p class="text-sm">الدور {slot.turn} · {new Date(slot.saved).toLocaleString('ar-SY')}</p>
        </div>
        <button class="shrink-0" aria-describedby={`slot-${slot.id}`} disabled={locked} onclick={() => attempt(async () => restore(await loadSlot(slot.id)))}>تحميل</button>
      </div>
    {:else}
      <p class="text-sm text-[var(--c-text-2)]">لم تُحفظ نسخ يدوية بعد.</p>
    {/each}
    {#if recoveryFiles.length && !locked}
      <h2>النسخ الأصلية قبل الترقية أو الاسترداد</h2>
      {#each recoveryFiles as key (key)}
        <button onclick={() => attempt(() => {
          const raw = localStorage.getItem(key);
          if (raw) download(raw, key + '.json');
        })}>تنزيل الأصل · {new Date(Number(key.slice(recoveryPrefix.length))).toLocaleString('ar-SY')}</button>
      {/each}
    {/if}
    <h2>سجل القرارات وإعادة المحاكاة</h2>
    {#if run.initial.turnNumber > 1}
      <p>تبدأ الإعادة من دور ترقية الحفظ رقم {run.initial.turnNumber}.</p>
    {/if}
    {#if run.decisions.length}
      <div class="box">
        <label for="replay-step">الخطوة {position} من {run.decisions.length} · الدور {step?.turn ?? run.initial.turnNumber}</label>
        <input type="range" id="replay-step" dir="ltr" min="0" max={run.decisions.length} step="1" bind:value={position} />
        {#if step}
          <p class="font-bold">{card?.titleAr ?? 'توقيع قرارات الدور'}</p>
          {#if step.action.kind === 'turn'}
            <p>رفع الأجور <bdi dir="ltr">{step.action.directives.wageBumpPercent}%</bdi> · استثمار الكهرباء <bdi dir="ltr">${step.action.directives.gridCapExUSD.toLocaleString('en-US')}</bdi> · المشاريع {step.action.directives.provincialProjects.length}</p>
            <details>
              <summary class="min-h-11 cursor-pointer py-2">جميع القرارات التقنية</summary>
              <pre dir="ltr" class="whitespace-pre-wrap break-all text-left text-xs">{JSON.stringify(step.action.directives, null, 2)}</pre>
            </details>
          {:else if step.action.kind === 'option'}
            <p>{card?.options.find(o => step.action.kind === 'option' && o.id === step.action.optionId)?.labelAr}</p>
          {:else}
            <p>تعذّرت الاستجابة للأزمة</p>
          {/if}
          <p>الخزينة <bdi dir="ltr">{step.treasurySYP.toLocaleString('en-US')}</bdi> ل.س · الاحتياطي <bdi dir="ltr">${step.reservesUSD.toLocaleString('en-US')}</bdi></p>
          <p>الثقة <bdi dir="ltr">{step.trust}%</bdi> · الكهرباء <bdi dir="ltr">{step.power}</bdi> ساعة يومياً</p>
        {:else}
          <p>نقطة البداية</p>
        {/if}
        <div class="actions">
          <button onclick={() => attempt(() => {
            const result = replayCampaign(run, position);
            status = 'تطابقت مؤشرات الإعادة حتى الدور ' + playedTurn(result);
          })}>إعادة حتى هنا والتحقق</button>
          <button disabled={iron || position === run.decisions.length} onclick={() => attempt(fork)}>حفظ الأصل وبدء مسار بديل</button>
        </div>
      </div>
    {:else}
      <p>ستظهر القرارات هنا بعد توقيع أول دور.</p>
    {/if}
  </fieldset>
</section>

<style>
  .archive { line-height: 1.65; }
  fieldset { min-width: 0; }
  dt { color: var(--c-muted); }
  dd { font-weight: bold; font-variant-numeric: tabular-nums; }
  .actions { display: flex; flex-wrap: wrap; gap: .5rem; }
  @media (max-width: 639px) {
    .actions button { flex: 1 1 auto; font-size: .875rem; padding-inline: .5rem; }
    .actions .primary { flex-basis: 100%; }
  }
  h2 { font-size: 1.15rem; font-weight: bold; margin: 1.4rem 0 .6rem; }
  .box { display: grid; grid-template-columns: minmax(0, 1fr); gap: .75rem; background: var(--c-panel); padding: 1rem; border: 1px solid var(--c-line); }
  input:not([hidden]) { width: 100%; background: var(--c-bg); border: 1px solid var(--c-line-strong); min-height: 44px; padding-inline: .6rem; accent-color: var(--c-accent); }
  button { cursor: pointer; font-weight: bold; background: var(--c-bg); border: 1px solid var(--c-line-strong); min-height: 44px; padding-inline: .9rem; }
  button:enabled:hover, button:focus-visible { border-color: var(--c-accent); }
  button:disabled { cursor: default; opacity: .5; }
  .primary { color: var(--c-ink); background: var(--c-text); }
</style>
