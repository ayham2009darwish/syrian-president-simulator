<script lang="ts">
  import { withStorageLock } from '../../lib/stores/storage-lock';
  import { DossierConflict, saveDecision } from './records/persistence';
  import type { RecordsTab } from '../../lib/records';
  import AchievementToast from '../../lib/records/ui/AchievementToast.svelte';
  import RecordsScreen from '../../lib/records/ui/RecordsScreen.svelte';
  import { fx } from '../../lib/ui/fx/feedback';
  import { DOSSIER_DECK } from './content';
  import { ENDINGS } from './content/endings';
  import {
    SAVE_KEY,
    chooseAnswer,
    createGame,
    getCurrentCard,
    postponeCard,
  } from './engine/engine';
  import type { DossierState } from './engine/types';
  import EndingScreen from './EndingScreen.svelte';
  import HowToModal from './HowToModal.svelte';
  import PlayScreen from './PlayScreen.svelte';
  import {
    DOSSIER_ACHIEVEMENTS,
    attachFreshDossierRunMeta,
    dossierRecords,
  } from './records/store';
  import TitleScreen from './TitleScreen.svelte';
  import {
    loadSavedDossier,
  } from './ui-helpers';

  type ScreenMode = 'title' | 'play' | 'ending';

  let savedState = $state<DossierState | null>(loadSavedDossier());
  let game = $state<DossierState>(attachFreshDossierRunMeta(createGame(DOSSIER_DECK)));
  let screen = $state<ScreenMode>('title');
  let howToOpen = $state(false);
  let recordsOpen = $state(false);
  let recordsTab = $state<RecordsTab>('achievements');

  let currentCard = $derived(getCurrentCard(game, DOSSIER_DECK));

  function cloneState(s: DossierState): DossierState {
    return JSON.parse(JSON.stringify(s)) as DossierState;
  }

  function openRecords(tab: RecordsTab): void {
    recordsTab = tab;
    recordsOpen = true;
  }

  let saving = $state(false);
  let retry = $state<(() => void) | null>(null);
  let conflict = $state(false);

  function refreshRecords() {
    dossierRecords.reload();
    if (screen === 'title') savedState = loadSavedDossier();
  }

  async function attempt(action: () => Promise<void>) {
    if (saving || howToOpen || recordsOpen) return;
    saving = true;
    retry = null;
    try {
      await action();
    } catch (error) {
      conflict = error instanceof DossierConflict;
      retry = () => void attempt(action);
    } finally {
      saving = false;
    }
  }

  function handleStartNew() {
    void attempt(async () => {
      await withStorageLock(SAVE_KEY, () => {
        dossierRecords.reload();
        const latest = loadSavedDossier();
        if (latest && latest.runMeta?.runId !== savedState?.runMeta?.runId) throw new DossierConflict();
        const fresh = attachFreshDossierRunMeta(createGame(DOSSIER_DECK));
        localStorage.setItem(SAVE_KEY, JSON.stringify(fresh));
        game = fresh;
        savedState = cloneState(fresh);
        screen = 'play';
        fx('confirm');
      });
    });
  }

  function handleContinue() {
    refreshRecords();
    if (!savedState || !getCurrentCard(savedState, DOSSIER_DECK)) return;
    fx('confirm');
    game = cloneState(savedState);
    screen = 'play';
  }

  function decide(side: 'right' | 'left' | null) {
    if (saving || retry || howToOpen || recordsOpen || screen !== 'play') return;
    const previous = cloneState(game);
    const card = getCurrentCard(previous, DOSSIER_DECK);
    if (!card) return;
    void attempt(async () => {
      const next = cloneState(previous);
      if (side) chooseAnswer(next, side, DOSSIER_DECK);
      else if (!postponeCard(next, DOSSIER_DECK)) {
        fx('error');
        return;
      }
      await saveDecision(previous, next, side ? card : null);
      game = next;
      if (next.isGameOver) {
        savedState = null;
        const endDef = next.endingId ? ENDINGS[next.endingId] : null;
        fx(endDef?.kind === 'collapse' ? 'bad' : 'endTurn');
        screen = 'ending';
      } else {
        savedState = cloneState(next);
        fx(!side ? 'cancel' : next.turn > previous.turn ? 'endTurn' : 'confirm');
      }
    });
  }
</script>

<svelte:window onfocus={refreshRecords} onstorage={refreshRecords} />

<div class="x-frame bg-[var(--c-bg)] text-[var(--c-text)]">
  {#if screen === 'title'}
    <TitleScreen
      {savedState}
      onStartNew={handleStartNew}
      onContinue={handleContinue}
      onOpenHowTo={() => (howToOpen = true)}
      onOpenRecords={() => openRecords('achievements')}
    />
  {:else if screen === 'play'}
    <PlayScreen
      state={game}
      card={currentCard}
      howToOpen={howToOpen || recordsOpen || !!retry}
      onAnswer={decide}
      onPostpone={() => decide(null)}
      onOpenHowTo={() => (howToOpen = true)}
    />
  {:else}
    <EndingScreen
      state={game}
      onRestart={handleStartNew}
      onOpenRuns={() => openRecords('runs')}
    />
  {/if}

  {#if retry}
    <div role="alert" class="fixed inset-x-2 top-2 z-[60] mx-auto max-w-lg border border-[var(--c-neg)] bg-[var(--c-panel)] p-4 text-center">
      {#if conflict}
        <p>تغيّر الحفظ في نافذة أخرى. أعد التحميل لفتح آخر نقطة محفوظة.</p>
        <button class="btn-primary-chamfer mt-2 min-h-11 px-4" onclick={() => location.reload()}>إعادة التحميل</button>
      {:else}
        <p>تعذّر حفظ القرار وسجلّ الولاية. بقيت نقطة الحفظ السابقة. وفّر مساحة أو اسمح بالتخزين ثم أعد المحاولة.</p>
        <button class="btn-primary-chamfer mt-2 min-h-11 px-4" onclick={retry}>إعادة المحاولة</button>
      {/if}
    </div>
  {/if}

  {#if howToOpen}
    <HowToModal onClose={() => (howToOpen = false)} />
  {/if}

  {#if recordsOpen}
    <RecordsScreen
      defs={DOSSIER_ACHIEVEMENTS}
      store={dossierRecords}
      title="سجل الإنجازات والولايات"
      initialTab={recordsTab}
      onClose={() => (recordsOpen = false)}
    />
  {/if}

  <AchievementToast defs={DOSSIER_ACHIEVEMENTS} store={dossierRecords} />
</div>

