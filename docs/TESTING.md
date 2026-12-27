# Reproduction and verification

Use Node 24 and the checked-in lockfile. Start with `npm ci`. The current branch was checked with Node 24.22.3 and npm 11.19.1.

| Command | Coverage |
|---|---|
| `npm run check` | Svelte and TypeScript diagnostics |
| `npm run build` | Vite production client, worker and service worker |
| `npm run test:engine` | Deck, finance, power, southern outcomes, all endings and the regression group |
| `npm run test:regressions` | Capital, event effects, stores, payroll, staffing, replay, production, economy, score, projection, UI data, marginal comparisons, full campaigns and perfect-route fixture |
| `npm run test:extras` | Crisis and dossier games including special achievements |
| `npm run test:simulation` | Single full presidency and generational ending |
| `node --import tsx scripts/test-main-achievements.ts` | All fourteen main special achievements |
| `node --import tsx scripts/test-records.ts` | Store, deduplication, scoring edition and formatting |
| `npm run test:balance -- 100 101` | Fifteen policies, one hundred shared seeds each, starting at 101 |
| `npm run profile:turn` | Warm engine latency at early, middle and late points |

The full-campaign checks drive 40 closes each with seeds 26 and 9431. They compare preview and commit, reconcile ordered account changes, check nonnegative stocks, physical bounds and population, replay decisions and reload at turns 20 and 40. They include 32 and 37 event choices. Each case completed nine strategic projects and placed fourteen contracts. The selected perfect route is a separate reachability test.

## Browser checks

Start Vite with `npm run dev -- --host localhost --port 5173 --strictPort`. Run `npm run test:ui` in a second terminal with Chromium on PATH or in /usr/bin. The scripts use isolated profiles. Run one suite at a time because they share debugging ports. Readiness is based on the actual header, dock and loaded fonts. Running against a different origin changes local storage.

All nine scripts passed, including menu cancellation, restart, crisis resolution after reload, bid controls, map layers, arrow-key selection, legend positioning and Arabic dossier text. A stale test used one Arabic accessible name for the main and confirmation dialogs after their names were separated. The corrected test locates each named dialog and checks the difficulty selector.

## Production inspection

The local production build passed the same interaction path at 360 × 800, 390 × 844, 412 × 915, 768 × 1024, 1366 × 768, 1920 × 1080, 2560 × 1440, 3840 × 2160 and 844 × 390. The path opened the strategic map, checked RTL and fourteen regions, switched to analysis, chose irrigation in the catalogue, compared three periods, confirmed and reloaded. It verified that the asset persisted, the draft order cleared and one observation was stored. Separate design checks covered historical charts, CSV, named slots, wage recurrence and staffing. Real device, assistive technology and multi-browser coverage remain open.
