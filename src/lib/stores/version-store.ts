import { writable } from 'svelte/store';

export interface VersionInfo {
  currentVersion: string;
  commitHash: string;
  buildTime: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  isChecking: boolean;
  lastChecked: number | null;
  notice: string;
}

const initialVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0-dev';
const initialCommit = typeof __COMMIT_HASH__ !== 'undefined' ? __COMMIT_HASH__ : 'dev';
const initialBuildTime = typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : new Date().toISOString();

function createVersionStore() {
  const { subscribe, update } = writable<VersionInfo>({
    currentVersion: initialVersion,
    commitHash: initialCommit,
    buildTime: initialBuildTime,
    latestVersion: null,
    hasUpdate: false,
    isChecking: false,
    lastChecked: null,
    notice: '',
  });

  let serviceWorkerUpdater: ((reloadPage?: boolean) => Promise<void>) | null = null;
  let serviceWorkerUpdateReady = false;
  /**
   * Monotonic request id. Three triggers (3s timer, 60s interval,
   * visibilitychange) can overlap; a slow older response must never overwrite
   * the result of a newer one and hide a real update banner.
   */
  let requestSequence = 0;

  function setServiceWorkerUpdater(fn: (reloadPage?: boolean) => Promise<void>): void {
    serviceWorkerUpdater = fn;
  }

  function notifyServiceWorkerUpdateReady(latestVersion: string | null = null): void {
    serviceWorkerUpdateReady = true;
    update((s) => ({
      ...s,
      hasUpdate: true,
      notice: '',
      latestVersion: latestVersion ?? s.latestVersion,
    }));
  }

  function requestServiceWorkerUpdate(): void {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .getRegistration()
      .then((registration) => registration?.update())
      .catch(() => {});
  }

  async function checkForUpdates(): Promise<boolean> {
    const requestId = ++requestSequence;
    update((s) => ({ ...s, isChecking: true }));
    try {
      // Bust cache using timestamp query param and no-store headers
      const baseUrl = import.meta.env.BASE_URL || './';
      const versionUrl = `${baseUrl.endsWith('/') ? baseUrl : baseUrl + '/'}version.json?_t=${Date.now()}`;
      const res = await fetch(versionUrl, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      });

      // A newer check already started while this one was in flight: discard
      // this (possibly older) response entirely.
      if (requestId !== requestSequence) return false;

      if (!res.ok) {
        update((s) => ({ ...s, isChecking: false, lastChecked: Date.now() }));
        return false;
      }

      const data = await res.json();
      if (requestId !== requestSequence) return false;
      const remoteVersion = data.version;

      const changed = typeof remoteVersion === 'string' && remoteVersion !== initialVersion;
      if (changed && !serviceWorkerUpdateReady) requestServiceWorkerUpdate();
      // A newer manifest alone does not mean all replacement assets installed.
      update((s) => ({
        ...s,
        isChecking: false,
        hasUpdate: serviceWorkerUpdateReady,
        latestVersion: changed ? remoteVersion : s.latestVersion,
        lastChecked: Date.now(),
      }));
      return serviceWorkerUpdateReady;
    } catch {
      if (requestId === requestSequence) {
        update((s) => ({ ...s, isChecking: false, lastChecked: Date.now() }));
      }
      return false;
    }
  }

  let applying = false;
  function showNotice(notice: string): void {
    update(s => ({ ...s, notice }));
  }

  async function applyUpdate(): Promise<void> {
    if (applying) return;
    applying = true;
    showNotice('جارٍ التحقّق من التحديث…');
    try {
      if (!navigator.onLine || !('serviceWorker' in navigator)) throw new Error();
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration || !serviceWorkerUpdater) throw new Error();
      if (!registration.waiting) await registration.update();
      // Workbox cleans its own obsolete precache entries after activation.
      // Keep the installed version intact on network/installation failure.
      if (!registration.waiting) {
        serviceWorkerUpdateReady = false;
        update(s => ({ ...s, hasUpdate: false }));
        showNotice(registration.installing
          ? 'يجري تنزيل التحديث. ستظهر رسالة عند اكتماله.'
          : 'لا يتوفر تحديث جديد حالياً.');
        return;
      }
      if (!await activateServiceWorkerUpdate()) throw new Error();
      window.location.reload();
    } catch {
      showNotice('تعذّر التحديث. تحقّق من اتصال الإنترنت ثم أعد المحاولة. بقيت النسخة الحالية متاحة.');
    } finally {
      applying = false;
    }
  }

  async function activateServiceWorkerUpdate(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;

    let onControllerChange: (() => void) | null = null;
    let timer = 0;
    const controllerChanged = new Promise<boolean>((resolve) => {
      onControllerChange = (): void => {
        window.clearTimeout(timer);
        resolve(true);
      };
      timer = window.setTimeout(() => {
        // Timed out: drop the listener so repeated update attempts cannot
        // accumulate handlers that resolve an already-settled promise.
        if (onControllerChange) {
          navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
        }
        resolve(false);
      }, 5000);
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange, {
        once: true,
      });
    });

    await serviceWorkerUpdater?.(false);
    return controllerChanged;
  }

  return {
    subscribe,
    checkForUpdates,
    applyUpdate,
    dismissNotice: () => showNotice(''),
    setServiceWorkerUpdater,
    notifyServiceWorkerUpdateReady,
  };
}

export const versionStore = createVersionStore();

// Setup lifecycle listeners in browser environment
if (typeof window !== 'undefined') {
  // Check shortly after load
  setTimeout(() => {
    versionStore.checkForUpdates();
  }, 3000);

  // Periodic background check every 60 seconds
  setInterval(() => {
    versionStore.checkForUpdates();
  }, 60_000);

  // Check when user returns to tab
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      versionStore.checkForUpdates();
    }
  });
}
