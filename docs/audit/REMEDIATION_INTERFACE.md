# Interface remediation

This work covers the 28 interface, onboarding, map, copy, loading and keyboard findings assigned from both audit rounds. All checks used local builds and disposable Chromium profiles. The original issue inventories are unchanged.

## Reproduce the checks

Use the repository dependencies, Python Playwright and a local Chromium executable. The browser script accepts a base URL and uses the `CHROMIUM` environment variable if the executable is outside the search path.

```sh
npm run check
npm run build
node_modules/.bin/tsx scripts/test-audit-interface.ts
python -m http.server 4182 --bind 127.0.0.1 --directory dist
```

With the local server running, use a second terminal.

```sh
python scripts/test-audit-interface.py http://127.0.0.1:4182
npm run test:ui-store
npm run test:events
npm run test:event-effects
node_modules/.bin/tsx scripts/test-region-layers.ts
node_modules/.bin/tsx scripts/test-century.ts
```

The Python script starts at the ordinary title URL for consent and title tests. It uses `?play=1` for direct game entry. The network check blocks service workers so installation traffic cannot obscure the document's initial module requests. It tests transfer counts and makes no claim about startup time.

## Findings and checks

| ID | Change | Verification |
| --- | --- | --- |
| UI-01 | Short screens scroll the heading, ledger, decisions and warning together. Only the actions stay docked. | At 568×320 the scroll area measured 257 CSS pixels high. Tested empty review and a queued tax change with its comparison expanded. |
| UI-02 | Narrow review uses the full viewport width and three flexible ledger columns. | At 320×256 the scroll area measured 193 pixels high. The test scrolls to the warning, checks cell width and overflow, and verifies that confirmation stays fully visible. |
| UI-03 | The landscape fit now reserves the measured legend height on every layer. The smallest viewports can scroll the map vertically. | Selected population, rotated through six sizes and compared each badge rectangle against the controls and legend. |
| UI-04 | Place projected badges in the nearest free space between existing rectangles. Draw a line to the province for displaced values. Phone targets are at least 24 pixels high. | Verified all fourteen population rectangles pairwise at 320×256, 320×568, 375×667, 568×320, 812×375 and 1440×900. |
| UI-05 | The saved-game summary switches to two columns when its container is too narrow. | At 568×320 all four cells fit without horizontal overflow. |
| UI-06 | Narrow landscape screens use four primary indicators and expose the other indicators through More. | At 320×256 the four visible indicator controls fit their own widths. |
| UI-07 | The selected subtab owns the single Tab stop. Arrows respect RTL direction. Home and End select the boundaries. | Tested Left, Right, End, Home, Tab and selection state in Treasury. |
| UI-08 | Neighboring country names use opaque theme text with a background-colored outline. | Verified rendered labels on the dark map. The default foreground is `#9aa7ae` on `#0d1216` land. |
| EXP-01 | Reports and the handover share the ending evaluator. Each goal shows its actual reading, inequality, threshold and remaining gap, including the strict corruption limit. | Tested the Reports disclosure, the 64.93% versus 65% boundary and exact corruption of 40. Retained the historical report for older score editions. |
| EXP-02 | Empty first-turn review explains comparison and offers an optional jump to Revenue. It makes no edit or commitment itself. | Changed corporate tax one step, opened comparison and cancelled the edit at 568×320. |
| EXP-03 | The Arabic description reads shared rules for starting resources, competence, random draws and construction delays. It distinguishes mandatory events. | Checked all five levels against their engine adjustments and selected Realistic in Chromium. |
| FUN-02 | A new visitor can preview the tour and return to the title without starting a game or losing the chosen difficulty. | Selected Realistic, opened the guide and pressed Escape. Checked the selection and both started/seen storage flags. |
| FUN-03 | CRT and migration-arrow preferences persist independently. Blocked storage leaves session preferences usable. | Toggled both, reloaded and checked their switch states on phones and desktop. |
| PER-01 | Vite's content-hashed asset URLs remain identical in preload tags and imports. | A cold production page requested GameIcon and AchievementToast once each, with one request per JavaScript path. |
| REG-10 | Power bands cover continuous intervals above 8, above 6 through 8, above 4 through 6, and up to 4. Classification uses displayed tenths. | Checked thresholds and fractional readings including 6.2 and 8.1 hours. |
| REG-11 | Regional fill classification uses the same rounded number as the badge. | Checked employment values across the 50, 70 and 90 boundaries, including 69.520 and 69.787. |
| TXT-02 | Signed local changes appear alongside custom summaries and again before confirmation. National and local unrest have distinct labels. | Checked every numeric effect in the deck, including hospital changes of +15 and +12 and unrest changes of −12 and −10. |
| TXT-05 | The insurrection narrative now includes equality at 80. | Four revolts at 79 and 80 exercised both sides of the loss check. |
| TXT-06 | The Euphrates wording makes the threat to irrigation explicit. The coastal blackout uses the Arabic dual and names both affected provinces. | Reviewed both Arabic strings and asserted the two-hour wording in the event definition. |
| TXT-07 | The shared one-time rule appears once above applicable choices. Confirmation retains specific consequences and follow-up notices. | Checked the shared constant and two-turn follow-up copy. Existing deck validation still passes. |
| W2-A11-01 | The menu becomes inert and suspends its focus trap behind About and Records. Closing the overlay restores the original button. | Traversed citations and both record tabs forward and backward, then dismissed each overlay from the title and gear menu. |
| W2-A11-02 | On phones the privacy notice occupies its own space beside the scrolling menu. | Hit-tested every focused control through Decline with unset consent at 360×740 and 390×844. |
| W2-A11-03 | The desktop theme label uses a font size utility that preserves the selected foreground. | Verified computed text contrast of at least 4.5 to 1 in both themes. |
| W2-A11-04 | Focus traversal excludes negative tab indices and hidden, disabled or inert targets. The details region can still receive initial programmatic focus. | Checked details, Cancel, Confirm, Close, reverse wrapping and Escape back to Sign on desktop and phone. |
| W2-INP-02 | Repeated Enter and Space events cannot trigger native or shortcut confirmation. | Held Enter on both an option row and the execution button. The prompt remained open and the autosave was unchanged. |
| W2-INP-03 | Number shortcuts move focus to the selected enabled option. Enter and Space select a focused row. | Selected option 2 by number and tested both keys with no active selection. |
| W2-INP-04 | The background becomes inert during confirmation. A changed or unavailable option invalidates the prompt. Commit checks the event and selected ID again. | Tab and Shift+Tab stayed inside the prompt, Escape returned to the opener and a deliberate separate confirmation resolved the event. |
| W2-MAC-01 | Help, review and results explain the pre-spread national average and post-spread revolt count. Events can separately change national unrest. | Compared the text to the turn calculation and loss predicate. The order of simulation phases is unchanged. |

## Scope of verification

The focused tests cover headless Chromium and pure engine and presentation logic. They do not measure screen-reader speech or physical-device gesture behavior. The production build still reports Vite's existing large main-chunk warning.
