<script lang="ts">
  import { gameStore } from '../../stores/game-store';
  import { layerLabel, regionalLayers } from './region-layers';

  let { metric, onselect }: { metric: string; onselect: (id: string) => void } = $props();
  let dialog: HTMLDialogElement;
  let trigger: HTMLButtonElement;
  let open = $state(false);
  let current = $derived(regionalLayers.find(item => item.id === metric));

  // Derive availability from the map's own measures, including first-turn
  // hospital data. A layer with only zeros is available and can be compared.
  const groups = [
    { title: 'الخدمات والتعافي', ids: ['recovery', 'health', 'education', 'water'] },
    { title: 'السكان والمعيشة', ids: ['people', 'density', 'migration', 'homes', 'poverty', 'satisfaction'] },
    { title: 'المشاريع والبيئة', ids: ['building', 'gas', 'roads', 'pollution'] },
    { title: 'الاقتصاد والعمل', ids: ['gdp', 'jobs', 'industry', 'farm'] },
  ].map(group => ({ title: group.title, layers: group.ids.map(id => regionalLayers.find(l => l.id === id)!) }));
  let pending = $derived(new Set(regionalLayers.filter(item =>
    !Object.values($gameStore.governorates).some(g => item.read(g, $gameStore) !== undefined)
  ).map(item => item.id)));

  function show() {
    dialog.showModal();
    open = true;
    const target = dialog.querySelector<HTMLButtonElement>('[aria-pressed=true]') ??
      dialog.querySelector<HTMLButtonElement>('[data-layer-id]');
    target?.focus();
  }

  function navigate(event: KeyboardEvent) {
    if (!(event.target instanceof HTMLButtonElement) || !event.target.dataset.layerId) return;
    const options = [...dialog.querySelectorAll<HTMLButtonElement>('[data-layer-id]')];
    const index = options.indexOf(event.target);
    // Two RTL columns. Tab and Shift+Tab follow the native dialog order.
    const next: Record<string, number> = {
      ArrowLeft: index + 1, ArrowRight: index - 1, ArrowUp: index - 2,
      ArrowDown: index + 2, Home: 0, End: options.length - 1,
    };
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    options[next[event.key]]?.focus();
  }
</script>

<button type="button" class="trigger" class:active={current !== undefined}
  bind:this={trigger} aria-haspopup="dialog" aria-expanded={open} aria-label="طبقات التنمية"
  data-active-layer={metric} title={current ? layerLabel(current, $gameStore) : 'المزيد من طبقات الخارطة'}
  onclick={show} onkeydown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); show(); } }}>
  <span>{current ? layerLabel(current, $gameStore) : 'المزيد'}</span>
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <path d="M1 4l5 5 5-5" />
  </svg>
</button>

<dialog bind:this={dialog} aria-label="طبقات التنمية الإقليمية" dir="rtl"
  onclose={() => { open = false; trigger.focus({ preventScroll: true }); }}
  onpointerup={event => { if (event.target === dialog) dialog.close(); }}>
  <div class="panel">
    <header>
      <div>
        <h2>طبقات التنمية</h2>
        {#if pending.size}<p id="layer-pending">الطبقات المعلّمة بنجمة تتاح بعد أول دور</p>{/if}
      </div>
      <button type="button" class="close" aria-label="إغلاق طبقات التنمية" onclick={() => dialog.close()}>×</button>
    </header>
    <div class="list">
      {#each groups as group}
        <section aria-label={group.title}>
          <h3>{group.title}</h3>
          <div class="layers">
            {#each group.layers as item (item.id)}
              <button type="button" data-layer-id={item.id} aria-pressed={metric === item.id}
                aria-label={layerLabel(item, $gameStore)}
                aria-describedby={pending.has(item.id) ? "layer-pending" : undefined}
                onkeydown={navigate} onclick={() => { onselect(item.id); dialog.close(); }}>
                <span>{layerLabel(item, $gameStore)}{#if pending.has(item.id)}<sup aria-hidden="true">⁕</sup>{/if}</span>
                {#if metric === item.id}<b aria-hidden="true">✓</b>{/if}
              </button>
            {/each}
          </div>
        </section>
      {/each}
    </div>
  </div>
</dialog>

<style>
  button {
    display: flex;
    align-items: center;
    gap: 5px;
    font-weight: 700;
    color: var(--c-text);
    background-color: var(--c-panel);
    cursor: pointer;
  }
  button:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
  button:hover { color: var(--c-accent); }
  .trigger {
    justify-content: center;
    min-width: 0;
    border-inline-start: 1px solid var(--c-line);
    padding-inline: 5px;
    font-size: 12px;
  }
  .trigger span {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
  svg { flex: none; }
  dialog {
    margin: auto;
    border: 1px solid var(--c-line);
    padding: 0;
    width: min(440px, 100vw - 24px);
    max-width: none;
    max-height: none;
    background: var(--c-bg);
    color: var(--c-text);
    text-align: start;
  }
  dialog::backdrop { background: rgb(0 0 0 / 65%); }
  .panel { display: flex; flex-direction: column; max-height: calc(100dvh - 32px); }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    gap: 8px;
    background: var(--c-strip);
    border-bottom: 1px solid var(--c-line);
  }
  h2 { font-size: 17px; font-weight: 700; }
  p { color: var(--c-text-2); font-size: 12px; }
  .close { flex: none; width: 44px; height: 44px; justify-content: center; font-size: 21px; }
  .list { overflow: auto; overscroll-behavior: contain; padding: 0 12px 12px; }
  h3 { margin: 12px 0 5px; font-size: 13px; font-weight: 700; color: var(--c-accent); }
  .layers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; }
  .layers button {
    min-height: 44px;
    justify-content: space-between;
    text-align: start;
    font-size: 13px;
    border: 1px solid var(--c-line);
    line-height: 1.5;
    padding: 5px 9px;
    overflow-wrap: anywhere;
  }
  .active, button[aria-pressed=true] { background: var(--c-accent); color: var(--c-ink); }
  sup { margin-inline-start: 3px; font-size: 11px; }
</style>
