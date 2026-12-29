# Simulation, policy and forecasting review

[All findings](REMEDIATION.md) · [Score rules](../NATIONAL-SCORE.md) · [Payroll](../PAYROLL.md) · [Older balance benchmarks](../GAME_BALANCE.md)

These 34 findings cover the main game under rules 2.1. The test scripts below run as part of `npm run test:engine`. The control for a project is the same draft without that project. Policy coefficients are gameplay choices open to review.

## Decisions and regional outcomes

| ID | Change and check |
|---|---|
| W2-INP-01 | A pending event blocks turn submission after reload. The restored queue must be resolved first. Check the store, replay and confirmation with `test-pending-crisis.ts` and the touch test. |
| SIM-04 | Apply the Quneitra wells benefit once and mirror the common tension reading. Both provinces finish the test at 50. |
| SIM-05 | Nassib reduces Daraa defiance by 25 points against the no-project close. |
| REG-03 | Tabqa contributes 250 MW to installed and hydro capacity. Dispatch remains subject to supply limits. |
| REG-04 | Continued local gendarmerie preserves the 85% customs collection rate on the next close. |
| REG-08 | Suspected income discrepancy. Both port descriptions now identify recurring SYP receipts. No separate USD entitlement was established or added. |
| TXT-01 | Revised three event descriptions that quoted economic percentages unsupported by the applied effects. |
| TXT-03 | The tribal pact now describes the immediate ten-point penalty at the time of the choice. |
| W2-SOU-01 | The siege choice suspends transit receipts for one period. The next eligible period collects again. |
| W2-SOU-02 | Preserve the three incursion responses through settlement. Changes of −10, +20 and +12 affect both readings. |
| W2-SOU-03 | A paid agreement under restraint or UN liaison keeps a tension reading of 10 from rising to 15. |

See [regional comparisons](../../scripts/test-border-projects.ts), the event effect suite and the southern policy suite. Text corrections also received source review.

## Production and living costs

| ID | Change and check |
|---|---|
| ECO-03 | Apply the 8% cement concession to one accepted housing order in its two-turn window. Roads and failed bids leave it available within that window. |
| ECO-04 | Scale the allowance benefit by additional tax burden. With no additional tax, all four allowance cases match the control economy. |
| W2-STR-01 | Idle vehicle plants shed retained workers in steps. Production-based growth excludes idle labor. |
| W2-IND-03 | Deduct bread actually used to offset imports, subject to demand. A stock of one batch supplies one period and then reaches zero. |
| W2-PWR-04 | Condition affects new housing and water service. A zero-condition asset delivers no new service. Existing homes remain. |
| W2-MAC-02 | Carry emergency issuance into the inflation calculation once. The 12B SYP event increases prices without posting a second monetary inflow. |
| W2-MAC-03 | Index the five-person monthly basket from the 19,000 SYP baseline. Higher simulated prices reduce measured coverage. |

See [economic comparisons](../../scripts/test-economic-feedback.ts).

## Workforce, budgets and scoring

| ID | Change and check |
|---|---|
| ECO-01 | A finite cohort of 140,000 candidates caps the four 35,000-person intakes. Further requests cannot create more employees. |
| REG-09 | Include the 8,000 nationalization posts in the same staffing projection as an intake. Check the combined preview against the signed close. |
| BAL-01 | Check a raise against the appropriation before changing future payroll. Repeated large requests retain exact SYP debits in the stress cases. |
| BAL-03 | An unfunded increase grants no additional relief. Limit the output credited for public services to the indexed wage base. Keep actual disbursements in the journal. |
| BAL-02 | Show external principal, oil debt and converted overdraft in total debt. The sovereign ending also requires debt at or below nominal annual GDP. Check the exclusion at 100.01%. |
| BAL-04 | Edition 3 distinguishes employment up to 98% and poverty down to 15%. Keep the eleven pillars and 50/30/20 history weights. Older final results retain their edition. |
| BAL-05 | A first hearing grants eight political points. Consecutive hearings start at two with three more for each qualifying oversight reform already in force. Check the actual balance and Arabic review text. |

See [policy regressions](../../scripts/test-sustainable-policy.ts) and [the perfect route](../../scripts/test-service-route.ts).

## Forecasts and history

| ID | Change and check |
|---|---|
| REG-05 | Include a queued Nassib project when estimating transit receipts. |
| REG-06 | Use actual import savings at the wheat floor. |
| REG-07 | Compare the Suwayda secession outcome under the selected policy instead of displaying a fixed 4%. |
| W2-PWR-01 | Calculate the next close with expiring generator relief removed. |
| W2-PWR-02 | Report no additional clearance once contamination reaches zero. |
| W2-PWR-03 | Compare dispatch readings in integer tenths of an hour so six-minute changes remain visible. |
| W2-HIS-01 | Distinguish reserve depletion from essential import cover. A non-depleting balance no longer promises 99 months of imports. |
| W2-HIS-02 | Align reserve risk bands. Up to three months is critical, above three through six is a warning. Test both boundaries and the next tenth. |
| W2-HIS-03 | Distinguish southern policies, border actions, diesel, asset decisions and other commitments in the history and CSV. Compare blockade with unconditional aid. |

[Forecast regressions](../../scripts/test-forecast-reconciliation.ts) compare projected and committed effects for all fourteen governorates.

## Edition 3 retest

The legal-play suite reached 13 of 13 main endings with zero directive violations. The reference policy earned Sovereign Phoenix on 49 of 50 seeds against a minimum of 35. A selected service route on seed 34 reached 100 points with 94.661 weighted points, 18 assets and 24 hours of final supply.

A separate normal-mode experiment used 40 shared seeds per policy, starting at 102001 with increments of 59. All 200 campaigns completed 40 periods each, with zero rejected bundles or validator violations. The policies shared the survival event picker except for the cheapest-choice comparison. Equal seeds can still yield different events. Debt includes the converted overdraft and oil obligations. Poverty is averaged across half-years.

| Policy | Phoenix / 40 | Mean score | Mean debt, billion game USD | Mean poverty |
|---|---:|---:|---:|---:|
| Reference | 40 | 97.53 | 6.98 | 36.64% |
| Request 20% wage increase every period | 0 | 92.83 | 244.33 | 31.27% |
| Fiscal restraint | 40 | 97.33 | 7.03 | 37.51% |
| Welfare investment | 40 | 98.10 | 12.71 | 35.37% |
| Reference with cheapest crisis choices | 25 | 93.23 | 21.13 | 41.20% |

Welfare outscored fiscal restraint on 30 shared seeds, tied on five and fell behind on five. It also carried more debt on 38. Repeated 20%, 50%, 100%, 200% and 400% wage requests in five separate stress runs caused no lost ledger payments. All five finished with very large deficits and missed the sovereign ending. A low-intervention hearing strategy survived six of 40 runs and earned no sovereign endings. Its no-hearing control survived zero.

These diagnostics establish reachability and show trade-offs for selected strategies. Optimized play remains very strong. The sample cannot estimate human difficulty, prove an optimal strategy or validate real economic forecasts.
