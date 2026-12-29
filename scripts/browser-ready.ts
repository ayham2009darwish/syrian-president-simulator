import { setTimeout as sleep } from 'node:timers/promises';

type Send = (method: string, params?: Record<string, unknown>) => Promise<any>;

// A CDP page target can exist while it's still about:blank. Vite may then need
// several seconds to transform the game modules before Svelte mounts the HUD.
export async function waitForGame(send: Send, previousTimeOrigin?: number) {
  // --window-size includes Chromium's window decorations on some platforms.
  if (previousTimeOrigin === undefined) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1440, height: 900, deviceScaleFactor: 1, mobile: false,
    });
  }
  const started = Date.now();
  let snapshot;
  do {
    const response = await send('Runtime.evaluate', {
      returnByValue: true,
      expression: `({
        url: location.href,
        timeOrigin: performance.timeOrigin,
        readyState: document.readyState,
        header: !!document.querySelector('header[aria-label="الشريط السيادي للمؤشرات"]'),
        dock: !!document.querySelector('nav[data-tour="hub"] button[data-panel-btn]'),
        fonts: document.fonts.status,
      })`,
    }).catch((error: Error) => {
      // Navigation can discard a response from the previous document.
      if (/Execution context was destroyed|Cannot find context with specified id/.test(error.message)) return;
      throw error;
    });
    if (response?.exceptionDetails) throw new Error(JSON.stringify(response.exceptionDetails));
    snapshot = response?.result?.value;
    if (snapshot && snapshot.timeOrigin !== previousTimeOrigin && snapshot.readyState === 'complete' &&
        snapshot.header && snapshot.dock && snapshot.fonts === 'loaded') return;
    await sleep(100);
  } while (Date.now() - started < 45_000);
  throw new Error(`Game UI did not finish loading: ${JSON.stringify(snapshot)}`);
}

// A mounted view can precede a completed transition or a Web Lock write.
// Keep a deadline so an absent control or missing checkpoint still fails.
export async function waitForCondition(evaluate: (expression: string) => Promise<unknown>, expression: string) {
  const started = Date.now();
  do {
    if (await evaluate(expression)) return;
    await sleep(50);
  } while (Date.now() - started < 5_000);
  throw new Error(`Timed out waiting for browser state: ${expression}`);
}
