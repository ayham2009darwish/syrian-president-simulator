# Verification milestones

## Rules 2.4 · phone feedback and the financial history

Playable revision `8709c97` on `feat/v4-mobile-opening` includes the earlier regional work. See the [Arabic test guide, benchmark and screenshots](V4_MOBILE_AR.md) and [coverage by proposal](IMPLEMENTATION_ROADMAP.md). Later commits in this checkpoint add test tools and documentation. No deployment, upstream pull request or change to the default branch.

- Reproduce the standalone test file with `npm run build:offline`. The distributable tested here has SHA-256 `56428586ef451b0436ab11b4f93bfdf2f60ef6c1ea72f78f1adaf4547bce9b50`. The production build still reports a large JavaScript chunk. No Svelte or TypeScript diagnostics on the final check.
- `npm test` passed the engine and extra modes during integration. The engine tested 578 effects over 160 cards, 34 exclusive paths and all 13 ending targets with zero legal-play violations. The scripted Phoenix strategy reached the target in 48 of 50 runs. `npm run test:simulation` reached the long projection. `npm run test:ui` against the production preview on port 5173 exercised all 18 regional layer selections.
- `npm run test:v4` passed with the new regressions including old campaign balances, 30 alternative drafts, reserve duration edge cases, duplicate prevention across 40 closed turns and 39 events, identical export after reloading, and cancellation of a detached replay. A CSV export reads 1,069 distinct entries in the seeded test. Campaign format stays at 2.4.
- `node --import tsx scripts/measure-opening.mjs 20 --ten-turn` produces 80 aggregate records for 400 attempts. Each of four strategies uses the same 20 seeds per difficulty. Measurements occur after closing turns 1, 2, 6 and 10, before the next event response. Sample size shrinks when a campaign ends early. The temporary and persistent higher-tax policies both reached nonnegative closing cash frequently on normal. The lower rate after turn six had stronger mean growth at the tenth close in this sample.
- `scripts/test-v4-opening-browser.py --html FILE` passed in Chromium at 320 and 393 CSS pixels and WebKit at 430. The exact standalone file also passed `test-v4-profile-browser.py`, `test-v4-browser.py` and `test-v4-regions-browser.py` in Chromium. `scripts/test-v4-transfer.py --previous PREVIOUS --html FILE` exported an actual test campaign from the 4e61ca1 file and imported into a separate clean Chromium context. The opening, first close, following grain decision and restored account history matched.
- `scripts/test-mobile-matrix.py` passed 18 simulated layouts in both orientations against the production build, covering 9 Chromium, 7 WebKit and 2 Firefox layouts. The large Pro Max proxy is an approximate viewport. Physical hardware, file-manager permissions, Android content URIs and iOS storage remain unverified.

## Rules 2.4 · regional projects, food inspections and compact reports

The [Arabic walkthrough](V4_REGIONS_AR.md) covers the test file built from `4e61ca1` on `feat/v4-regional-projects`. The branch also contains the earlier advisor and budget changes. The upstream project and the fork's default branch were left alone.

- The engine suite covered 160 event cards, 578 effect checks, 34 exclusive branches, all 13 ending targets with zero legal-play violations and 100 long projections. The existing scripted Phoenix route reached its target in 48 of 50 runs. This measures a tuned strategy and does not estimate a new player's chance of winning.
- The separate simulation ran through turn 40 and the century projection. The additional modes passed their suite. Svelte and TypeScript checks were clean. The production build still warns about large chunks. The offline export is a standalone HTML file and uses embedded resources.
- `npm run test:regions` includes the shared grant and FX checks, 42 simultaneous contracts, inventory reconciliation, local service gaps and 56 food files. One simulated turn with two grid upgrades costs $20M and 6B SYP before other decisions. The new sales test keeps local bread out of sales and denies dividends on stock carried over to a blackout.
- Browser checks during integration included `npm run test:ui`, 9 Chromium, 7 WebKit and 2 Firefox phone and tablet layouts in both orientations. Sizes are approximations, including a large Pro Max proxy. Map tests covered keyboard navigation and 14 governorates at five sizes with reduced motion. Recovery tests exercised synthetic version 2.0, 2.1, 2.2 and 2.3 checkpoints with byte-identical backups. The decision log rebases at the upgraded checkpoint.
- The final HTML is tested by serving its exact bytes to an isolated local test origin and blocking other requests. The mobile browser's file picker, native Android content URI, iOS storage and real handsets remain unverified. Full cross-browser rotation tests were performed on the regional integration build. Targeted single-file tests cover later stock and UI changes.
- Rebuild from a local checkout with `npm ci`, `npm run check` and `npm run build:offline` using Python 3 and the locked Node dependencies. Use `scripts/test-v4-regions-browser.py --html FILE --width 393` with Python Playwright, plus `scripts/test-v4-browser.py` and `scripts/test-v4-profile-browser.py` with the same file. Test save recovery separately on Vite preview port 4181.
- Resume with the [remaining roadmap](IMPLEMENTATION_ROADMAP.md). No public submission or deployment has been made.

## Rules 2.2 · opening balance and advisors

The [Arabic review guide and balance table](V4_OPENING_AR.md) covers the first playable part of the fourth roadmap. Build `9ce93be` on `feat/v4-budget-and-governance` extends `4787231`. Reproduce the five normal-difficulty strategies with `node --import tsx scripts/measure-opening.mjs 100`. The no-intervention policy still ended early in every trial. Treat the recovery step, emergency costs and the strong advantage of the selected tax policies as calibration questions.

- `npm run test:engine` exercised 156 cards, 34 exclusive follow-ups and all 13 national endings. The 100-point investment route uses seed 6. The prior route retains separate assertions on seed 34.
- `npm run test:v4` covers the early capital ceiling, budget settlement, sweep duration, mediation, draft restoration and advisor state. The browser checks exercised a single-file export at 320, 393 and 440 CSS pixels with networking disabled. They used an isolated origin. The managed browser blocked direct file navigation.
- All 18 simulated profiles passed the rotation and recovery suite. The large-screen Pro Max proxy is an approximate layout. No physical handset was tested. Twenty turn-seven checkpoints generated from the preceding rules retained their macro values and transactions when loaded. User campaign files still need field verification.
- Council seats and one reminder live in the campaign envelope. Advice is local and read-only. Draft pins are session-only. An upgrade keeps the old local payload and rebases replay on the accepted checkpoint.
- The regional checkpoint above supersedes this initial plan for local orders. Keep contract settlement, map display, draft restoration and review totals in step. The development slot is still singular. See [the continuation checklist](IMPLEMENTATION_ROADMAP.md). No upstream PR or deployment.

## Rules 2.1 and scoring edition 3

[Both QA rounds](REMEDIATION.md) have 101 documented dispositions across four areas. The integration branch includes these changes by default. The [updated comparison](REMEDIATION_CORE.md#edition-3-retest) ran 200 complete campaigns. The engine suite reached all 13 main endings and the reference policy earned Phoenix in 49 of 50 runs. All 18 [simulated touch profiles](../TESTING.md#touch-and-rotation) passed the mobile flow. Remaining checks include physical phones, screen readers, migration on real historical campaigns and human playtesting. No upstream submission or deployment is part of this checkpoint.

## Earlier integration baseline

| Stage | Result | Remaining decision |
|---|---|---|
| Reference | All six controlled routes reproduced on 0a1aa23. Baseline UI mount timed out | Retain reference results by edition |
| Corrections | Physical, financial, payroll, staffing, southern and explicit-unit tests pass | Select desired policy changes |
| Connected model | Production, regional accounts, electricity and 150 cards integrated | Review coefficients and stability under long deficits |
| Campaigns and interface | Nine browser scripts and nine production sizes passed | Additional hardware and accessibility tests |
| Outcomes | 13/13 endings, 48/50 reference policy wins, two complete replay fixtures and selected 100-point route | Revisit difficulty and welfare incentives |
| Contribution | Changes grouped in local development branches | Re-test accepted slices in review order |

For the commands, see [testing](../TESTING.md). For measured distributions and timing see [balance](../GAME_BALANCE.md) and [performance](../PERFORMANCE.md).
