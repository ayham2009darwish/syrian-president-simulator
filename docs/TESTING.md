# Reproduction and verification

Use Node 24 and the checked-in lockfile. Start with `npm ci`. The current branch was checked with Node 24.22.3 and npm 11.19.1.

| Command | Coverage |
|---|---|
| `npm run test:remediation` | Mandatory crisis handling, accounting, industry, solvency, project forecasts, recovery and UI rules. Runs within the engine suite |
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

The local production build passed the same interaction path at 360 × 800, 390 × 844, 412 × 915, 768 × 1024, 1366 × 768, 1920 × 1080, 2560 × 1440, 3840 × 2160 and 844 × 390. The path opened the strategic map, checked RTL and fourteen regions, switched to analysis, chose irrigation in the catalogue, compared three periods, confirmed and reloaded. It verified that the asset persisted, the draft order cleared and one observation was stored. Separate design checks covered historical charts, CSV, named slots, wage recurrence and staffing. Physical devices and assistive technology remain open. Cross-engine touch checks follow below.

## Touch and rotation

With the production build on a local server, use Python Playwright with its browser binaries installed. Supply a local Chromium executable through `CHROMIUM` if needed.

```sh
python scripts/test-mobile-matrix.py --url http://127.0.0.1:3000/ --screenshots /tmp/simulator-matrix
```

The [matrix](../scripts/test-mobile-matrix.py) passed 18 simulated layouts. It starts a game, skips the guided tour, checks the RTL map, opens and closes Treasury, checks both mortgage amounts inside their borders, rotates the review in both directions, signs the turn, opens the ledger, reloads a pending crisis and confirms a decision. A pending crisis must block the next signature before and after reload. The script checks horizontal overflow at six stages and records unhandled page errors.

| Engine | Profiles passed | Coverage |
|---|---:|---|
| Chromium | 9/9 | Three widths for the Galaxy S24–S26 Ultra family, four for Redmi Note 12–15 Pro+, a 320 px phone and an Android tablet |
| WebKit | 7/7 | iPhone 13–17 Pro Max presets, one larger layout and iPad Pro 11 |
| Firefox | 2/2 | Touch contexts at 390 × 844 and 768 × 1024 |

The Android tests vary CSS size and density using one Galaxy browser profile. No named iPhone 18 Pro Max profile was available. The larger layout approximates a future screen size. These checks use reduced motion and a clean browser context with service workers blocked. They do not measure actual device speed, Samsung Internet, mobile file permissions, browser toolbar movement or screen-reader speech. See the [recovery tests](audit/REMEDIATION_RECOVERY.md) for separate offline cache checks.

Examples from the runs include a [portrait review](screenshots/mobile-review.png), [landscape confirmation](screenshots/mobile-review-landscape.png) and [restored crisis](screenshots/mobile-crisis.png).


## Arabic financial controls

Run `python scripts/test-mobile-finance.py --url http://127.0.0.1:3000/` using the browser environment above. For an offline test pass `--html` with the path to the standalone HTML file. The script edits four revenue controls and checks the decision count, currency direction and account labels. A disposable campaign with zero political credit and a carried twelve-point commitment exercises the hearing and speech. The signature remains disabled after the first eight points and becomes available after the remaining four.
