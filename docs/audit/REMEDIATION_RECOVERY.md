# Campaign recovery, records, offline play and side games

This change keeps the schema and the existing storage keys. The main simulation runs rules 2.1. On first opening a valid 2.0 campaign, the loader checks the old chronology, queue and last financial checkpoint. It starts the new replay log from the actual saved turn because the old economics cannot be reproduced with the new engine. The run identity, statistics, completed projects, pending crises, campaign preferences and recurring policies carry forward. Old project descriptions and costs come from the revised project definitions.

Before replacing the active 2.0 save, the game stores the original JSON under a timestamped recovery key. The archive offers an original-file download that can be imported again. Active Ironman restrictions still apply. If storage cannot fit the backup, the game keeps the original. Existing named slots, imported files and v1 keys remain unchanged. Current saves keep their entire decision history.

The loader validates the numeric score edition, row lengths, number of observed turns and contribution limits before promoting a version-2 history. It preserves those contributions in the new replay origin. The optional workforce counts must be integers. Remaining integration capacity ranges from 0 to 140,000, and a single turn can integrate at most 35,000 people. Regression tests cover absent fields, both limits, negative values, excess counts, fractions, strings and nulls.

## Findings and checks

| ID | Change | Regression check |
| --- | --- | --- |
| SAV-01 | Compare the stored JSON against the last known revision under a Web Lock. A conflicting tab must reload the current campaign. | Two Chromium tabs, one enabling Ironman. The other tab shows a reload action and cannot rename the run. |
| SAV-02 | Pause decisions after a failed locked autosave. Retain the current snapshot in memory and, when available, in tab storage. Label the stored turn and retry without allowing exports or forks. | Fill Chromium local storage to quota, sign turn one, reload the tab, free space and retry. The locked second turn persists with one decision. |
| SAV-03 | Validate the journal in both snapshots, including receipt identities, numeric fields, accounts, currencies, direction and balances. | Reject an object ledger, invalid rows, duplicates and invalid amounts. Resolve a pending event from an intact upgraded save. |
| SAV-04 | Check turn chronology, queue order and indicators before loading. Full replay also checks the calendar, terminal state and outcome. | Reject altered turn, missing cash, lost queue/history, inconsistent balances and changed terminal status. Verify a resumed turn-two origin. |
| END-01 | Give an unfinished restored attempt a fresh identity if its old identity already ended. Only acknowledge a matching record. | Seed 101 reaches a loss and a separate win from the opening. Reloading the report keeps two records. |
| END-02 | Keep the failed half-year and year at turn close. A crisis uses its current calendar. | First, winter and last half-year collapse checks. A first-turn collapse earns 20 points. |
| END-03 | Share the played turn between records, archive, replay text and export names. Clamp legacy slot labels at 40. | Complete a full term and verify the report and replay both display 40. |
| W2-ARC-01 | First-visit archive shows import and saved slots. Name and Ironman configuration appear after starting play. | At widths 390 and 1366 the first-visit archive offers import and no placeholder campaign settings. |
| W2-ARC-02 | Apply the same one-time directive reset on loading and at turn close. The Arabic confirmation explains the reset. | Mixed draft with 23% tax, a raise and borrowing keeps the tax and clears one-off commitments. An explicitly recurring raise survives. |
| EXT-01 | Use a modal dialog with focus management. Block answer and postpone while it is open. | Tab through help, close with Escape and check that focus returns and the active file is unchanged. |
| EXT-02 | Ignore repeated decision keys and prevent their native button activation. | Seven repeated arrow and Enter events produce one preview and one answer. |
| EXT-03 | Keyboard selection clears stale hover. Confirm the previewed side. | Hover left, select right and confirm the right answer in Chromium. |
| EXT-04 | Treat pointer cancellation as cancellation and clear the drag preview. | At 360 × 640, cancelling a round-two committee drag preserved the entire save. A subsequent normal drop in the same lane deployed that card and spent one point. |
| TXT-04 | Describe variable supply options and the boss phase reset in Arabic help and the coach. | Review both strings against the phase-two and shortage rules. |
| W2-DOS-01 | Stage rewards and counters, persist the checkpoint last and undo partial writes on failure. Retry the pending decision. | Inject failures for each record key and exhaust real browser storage before file 80. Recovery keeps the prior file and counts the last turn once. |
| W2-VER-01 | Re-read the shared records under a Web Lock when deciding and refresh title state on focus and storage events. | Seeds 9075 and 127 in separate Chromium tabs retained both runs, all 12 distinct achievements and 44 completed turns. |
| W2-DOS-02 | Consume each queued follow-up once even when its parent returns after recycling. | Seed 62 can repeal the second printing decree at file 72. Repeated consequences can change later scores for the same sequence of inputs. |
| W2-DOS-03 | Reuse the turn-zero sample when present and only synthesize it for old histories. | Four traces of 41 samples on completion and six on a turn-five collapse. |
| W2-OFF-01 | Ask the current registration for an update. Advertise a ready worker only after installation. Keep the existing worker and caches when offline. | Disconnect after worker control, request an update, verify the cache and campaign, then launch the hub and main game offline. |

## Verification on the recovery branch

The production build, Svelte and TypeScript checks, extras suite, focused scripts and both browser runs passed locally. The two campaign fixtures in the invariant suite reached turn 40 and replayed deterministically. The browser test also checked that the 2.0 backup matched the original byte for byte and that a second load preserved the upgraded game. The integrated engine supplies the new score edition. The recovery branch exercises the upgrade against the edition available in that checkout.

## Running the checks

Use the repository's Node toolchain for `npm run check`, `npm run build` and `npm run test:extras`. Run each of the following with the local `tsx` executable.

- `scripts/test-recovery.ts`
- `scripts/test-records.ts`
- `scripts/test-campaign.ts`
- `scripts/test-campaign-invariants.ts`
- `scripts/extras/test-dossier-recovery.ts`

The browser checks use disposable Chromium contexts, Python Playwright and loopback only. With the production build served by `npm run preview -- --host 127.0.0.1 --port 4181 --strictPort`, run `python scripts/test-recovery-browser.py`. For the unreleased Crisis game, stop the preview, serve the development build on the same address with `npm run dev -- --host 127.0.0.1 --port 4181 --strictPort` and run `python scripts/test-recovery-browser.py --dev`.

Web Locks serialize cooperating tabs on supported browsers. Older browsers retain a synchronous last-revision check without the same concurrency guarantee. A locked rescue copy in session storage is temporary. Keep the tab open until retry succeeds. Dossier rolls back reported storage errors, but browser termination during a multi-key write cannot be made atomic by local storage.
