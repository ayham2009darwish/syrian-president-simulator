# متابعة نتائج جولتي الاختبار

شملت المراجعة ٦٠ بنداً في الجولة الأولى و٤١ في الثانية. عالج الفرع ٨٤ مشكلة مؤكدة وطبّق ١٦ اقتراحاً. وفي حالة إيرادات المرافئ، وُضّحت العملة في النص العربي لعدم وجود دليل على استحقاق دفعة إضافية بالدولار.

تعمل القواعد الجديدة افتراضياً. تُحفظ نسخة من الحملة السابقة قبل الترقية، ويُوقف الاستبدال إذا تعذّر حفظ النسخة. اختُبرت النهايات الثلاث عشرة، وأمكن بلوغ مئة نقطة في مسار محدد. ما زالت التجربة على هواتف حقيقية وتقييم الصعوبة مع لاعبين من أولويات المراجعة.

## Review guide

The two audits recorded 60 and 41 items. The register keeps their original titles and classifications. The linked sections describe changes and targeted checks. A recommendation denotes a design choice. REG-08 received a text clarification because the extra dollar payment was unsubstantiated. This register counts tracked items, including related issues from different test paths.

| Review area | Items | Confirmed | Recommendations | Suspected |
|---|---:|---:|---:|---:|
| [Simulation, budgets, policy and forecasts](REMEDIATION_CORE.md) | 34 | 25 | 8 | 1 |
| [Arabic interface, interaction and accessibility](REMEDIATION_INTERFACE.md) | 28 | 22 | 6 | 0 |
| [Finance, contracts and government decisions](REMEDIATION_SETTLEMENT.md) | 20 | 18 | 2 | 0 |
| [Save integrity, records and side games](REMEDIATION_RECOVERY.md) | 19 | 19 | 0 | 0 |
| **Total** | **101** | **84** | **16** | **1** |

See [verification](../TESTING.md), [balance results](REMEDIATION_CORE.md#edition-3-retest) and [remaining limitations](../KNOWN_LIMITATIONS.md).

## Simulation, budgets, policy and forecasts

[Review changes and evidence](REMEDIATION_CORE.md)

| ID | Original finding | Severity | Classification |
|---|---|---|---|
| BAL-01 | Recurring legal raises erase treasury transactions through numeric precision loss | High | Confirmed |
| BAL-02 | Handover labels external debt as public debt and omits the overdraft | Medium | Confirmed |
| BAL-03 | Large unfunded wage increases preserve Phoenix and inflate measured output | High | Recommendation |
| BAL-04 | Fiscal policy outscores welfare in every matched run despite worse employment and poverty | Low | Recommendation |
| BAL-05 | A free recurring hearing dominates early survival | High | Recommendation |
| ECO-01 | Repeated militia integration creates billions of public employees | High | Confirmed |
| ECO-03 | One-time housing cement support discounts two road contracts | Medium | Confirmed |
| ECO-04 | Tax exemptions give full economic bonuses at zero additional tax | Low | Recommendation |
| REG-03 | Tabqa dam delivers local hours without the advertised 250 MW | High | Confirmed |
| REG-04 | Local gendarmerie cuts Nassib capture on the second turn | Medium | Confirmed |
| REG-05 | Transit estimate ignores the queued Nassib project | Medium | Confirmed |
| REG-06 | Wheat project details promise savings beyond the import floor | Medium | Confirmed |
| REG-07 | Suwayda project gives a fixed 4% secession forecast across policies | Medium | Confirmed |
| REG-08 | Coastal projects advertise dollar income but port receipts stay fixed | Medium | Suspected |
| REG-09 | Workforce program estimate omits the staffing effect of nationalization | Low | Confirmed |
| SIM-04 | Quneitra wells project applies the Golan tension reduction twice | High | Confirmed |
| SIM-05 | Nassib project omits the promised 25-point drop in Daraa defiance | High | Confirmed |
| TXT-01 | Three event percentages promise economic effects absent from the simulation | Medium | Confirmed |
| TXT-03 | The tribal pact describes an immediate penalty as delayed | Medium | Confirmed |
| W2-HIS-01 | The first turn promises 99 months of imports with only 2.28 months of essential cover | Medium | Confirmed |
| W2-HIS-02 | The collapse-risk ledger marks the entire reserve warning band as stable | Medium | Confirmed |
| W2-HIS-03 | Opposing southern policies leave identical decision histories and CSV notes | Medium | Confirmed |
| W2-IND-03 | A single batch of bread offsets essential imports every subsequent turn | Low | Recommendation |
| W2-INP-01 | Reloading a provincial alert lets End Turn discard the crisis and invalidate replay | High | Confirmed |
| W2-MAC-02 | Emergency banknote issuance skips the direct inflation charge | Medium | Confirmed |
| W2-MAC-03 | Clarify that monthly basket coverage uses fixed opening prices | Low | Recommendation |
| W2-PWR-01 | Project outage table carries expired generator relief into the next turn | Medium | Confirmed |
| W2-PWR-02 | Strategic project details promise clearance after all mine risk is gone | Low | Confirmed |
| W2-PWR-03 | Electricity popover says no change for some six-minute shifts | Low | Confirmed |
| W2-PWR-04 | Zero-condition housing and water assets still deliver full regional benefits | Low | Recommendation |
| W2-SOU-01 | Arming the tribes leaves Nassib customs collecting millions during a promised shutdown | Medium | Confirmed |
| W2-SOU-02 | All three Quneitra incursion responses lose their tension changes at turn close | Medium | Confirmed |
| W2-SOU-03 | Paid historic accord raises Golan tension from 10 to 15 during UN liaison | Low | Confirmed |
| W2-STR-01 | Vehicle plants at zero condition keep raising national growth without producing a batch | Medium | Recommendation |

## Arabic interface, interaction and accessibility

[Review changes and evidence](REMEDIATION_INTERFACE.md)

| ID | Original finding | Severity | Classification |
|---|---|---|---|
| EXP-01 | Explain which Phoenix requirements a campaign still misses | Medium | Recommendation |
| EXP-02 | Give first-time players a reversible decision to compare | Medium | Recommendation |
| EXP-03 | Preview the practical effects of campaign difficulty | Low | Recommendation |
| FUN-02 | Opening the guide from the title starts a campaign without the selected difficulty | Medium | Confirmed |
| FUN-03 | Display switches revert after reload while adjacent preferences persist | Low | Recommendation |
| PER-01 | First load downloads GameIcon and AchievementToast twice | Low | Confirmed |
| REG-10 | Power legend leaves fractional service hours outside its ranges | Low | Confirmed |
| REG-11 | Employment badge rounds into a different legend band | Low | Confirmed |
| TXT-02 | Custom provincial summaries hide local unrest changes | Medium | Confirmed |
| TXT-05 | Insurrection narrative excludes the exact loss threshold | Low | Confirmed |
| TXT-06 | Two Arabic phrases obscure water and electricity tradeoffs | Low | Confirmed |
| TXT-07 | Move repeated one-time effect instructions out of individual choices | Low | Recommendation |
| UI-01 | Landscape turn review leaves only 16 px to read or edit decisions | High | Confirmed |
| UI-02 | At 320×256 the review hides confirmation below the screen | High | Confirmed |
| UI-03 | Population legend covers the southern map values in landscape | Medium | Confirmed |
| UI-04 | Population badges overlap and conceal the first digit | Medium | Confirmed |
| UI-05 | Landscape menu overlays the saved season and treasury value | Medium | Confirmed |
| UI-06 | Landscape dashboard values run together at 320 CSS pixels | Medium | Confirmed |
| UI-07 | Treasury tab strip ignores the left and right arrow keys | Low | Confirmed |
| UI-08 | Neighboring country names are hard to read on the dark map | Low | Recommendation |
| W2-A11-01 | Keyboard traversal skips About links and record tabs before a campaign starts | Medium | Confirmed |
| W2-A11-02 | Privacy notice hides eight consecutive keyboard targets on the phone title screen | Medium | Confirmed |
| W2-A11-03 | Selected desktop theme label has 1:1 contrast in both palettes | Medium | Confirmed |
| W2-A11-04 | Tab cycles to an invisible full-screen Cancel control in loan confirmation | Low | Confirmed |
| W2-INP-02 | Holding Enter approves a crisis expense without a second press | High | Confirmed |
| W2-INP-03 | Crisis shortcuts leave Enter tied to the previously focused option | Medium | Confirmed |
| W2-INP-04 | The crisis confirmation still executes an option cleared behind the dialog | Medium | Confirmed |
| W2-MAC-01 | Unrest help presents an earlier national reading as the current provincial average | Medium | Confirmed |

## Finance, contracts and government decisions

[Review changes and evidence](REMEDIATION_SETTLEMENT.md)

| ID | Original finding | Severity | Classification |
|---|---|---|---|
| ECO-02 | Trade eligibility shows a passing value while the same forecast records a breach | Medium | Confirmed |
| FIN-01 | Expert incentives never debit the promised $20 million | High | Confirmed |
| FIN-02 | IMF funding unlocks a provincial project that disappears at execution | High | Confirmed |
| FIN-03 | Currency slider overstates the money removed by an auction | Medium | Confirmed |
| FIN-04 | Full loan buyback leaves an extra repayment available for the same principal | Medium | Confirmed |
| FIN-05 | Early repayment label promises leverage for incomplete $100M blocks | Medium | Confirmed |
| SIM-01 | Creditor crisis charges for a mortgage even after every asset was pledged | Medium | Confirmed |
| SIM-02 | A declared credit freeze still allows a $500 million IMF loan immediately | Medium | Confirmed |
| SIM-03 | IMF diesel policy unlocks one turn too soon | Medium | Confirmed |
| W2-FIN-01 | Buyback credit unlocks a $400M loan that never arrives | High | Confirmed |
| W2-FIN-02 | Rescheduling cancelled Iranian debt still costs six political capital and eight leverage | Medium | Confirmed |
| W2-FIN-03 | Iranian repudiation advertises $25M of relief after the coupon falls to $10M | Low | Confirmed |
| W2-FIN-04 | Show leverage and civic trust costs before signing loans and mortgages | Low | Recommendation |
| W2-GOV-01 | Changing asset selection order can erase a $520 million liquidation from an affordable turn | High | Confirmed |
| W2-GOV-02 | A paid grant unlocks the border sweep but the sweep never runs | Medium | Confirmed |
| W2-GOV-03 | Martial law costs 12 trust on activation and delivers less national relief than advertised | Medium | Confirmed |
| W2-GOV-04 | The two-minister opposition decree changes only Energy and adds SYP 1.125B every turn | Medium | Confirmed |
| W2-GOV-05 | Foreign liquidation tooltips claim a 40% discount while sales pay about 80% of valuation | Low | Confirmed |
| W2-IND-01 | Queueing a railway before an auction bypasses the reserve coverage check | Medium | Confirmed |
| W2-IND-02 | Show the corruption cost of submitting an unfunded construction bid | Low | Recommendation |

## Save integrity, records and side games

[Review changes and evidence](REMEDIATION_RECOVERY.md)

| ID | Original finding | Severity | Classification |
|---|---|---|---|
| END-01 | Restoring an earlier checkpoint can discard a later victory and display the previous loss's rank | High | Confirmed |
| END-02 | A first-turn collapse records two played turns and 40 points | Medium | Confirmed |
| END-03 | The campaign archive labels completed 40-turn campaigns as turn 41 | Low | Confirmed |
| EXT-01 | Dossier accepts and saves decisions behind the help dialog | High | Confirmed |
| EXT-02 | Holding an arrow answers multiple unseen Dossier files | High | Confirmed |
| EXT-03 | Dossier previews the opposite choice when switching from mouse to keyboard | Medium | Confirmed |
| EXT-04 | Crisis spends a card when a touch drag is cancelled | Medium | Confirmed |
| SAV-01 | An older tab silently rolls back a newer Ironman campaign | High | Confirmed |
| SAV-02 | Ironman autosave failure recommends a disabled export and loses the new turn | High | Confirmed |
| SAV-03 | A malformed saved transaction ledger blocks crisis resolution | High | Confirmed |
| SAV-04 | A conflicting imported state passes replay verification | High | Confirmed |
| TXT-04 | Crisis help promises victory on the first crossing of +5 | Medium | Confirmed |
| W2-ARC-01 | The first New Game silently drops Ironman enabled on the title screen | Medium | Confirmed |
| W2-ARC-02 | Restoring a manual draft keeps a $500 million loan queued while dropping the planned raise | Medium | Confirmed |
| W2-DOS-01 | Dossier erases the active save after a failed victory record write | High | Confirmed |
| W2-DOS-02 | Repeating money printing removes the only opportunity to end the second decree | Medium | Confirmed |
| W2-DOS-03 | The Dossier ending chart plots turn zero twice | Low | Confirmed |
| W2-OFF-01 | Using Update offline removes the working game until the player reconnects | Medium | Confirmed |
| W2-VER-01 | A second Dossier tab erases completed runs and achievements from the first | High | Confirmed |
