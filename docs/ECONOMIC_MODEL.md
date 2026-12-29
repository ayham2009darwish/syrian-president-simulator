# Economic model

One turn covers six months. The [turn manager](../src/lib/engine/turn-manager.ts) executes decisions, prices the budget, settles balances, updates population and institutions, then calls [closeEconomy](../src/lib/engine/economy.ts). Use `previewTurn` to rehearse this sequence on a copy. Calling `auditSemiannualBudget` directly changes the supplied state, including production, trade agreements and staffing.

Amounts use whole USD or game SYP unless indicated. M means million and B means billion. Rates such as 22% enter tax formulas as 22. Scenario coefficients describe game behavior. They do not estimate the Syrian economy.

## Reconciling government cash

[Journal](../src/lib/engine/ledger.ts) tracks reserves, treasury, M2, sovereign debt, oil debt, overdraft and restricted grants. For each account, start with the opening stock. Add each row's positive `amount` when the account is the destination and subtract it when the account is the source. Check each `balanceAfter` against the next opening balance. A single loan increases both cash and liabilities. Adding amounts across accounts would count it twice.

The journal retains the last budget and subsequent crisis settlements. The next budget starts from the settled balances. [Statistics](../src/lib/engine/economy.ts) retain one observation per economic close.

| Account | Six-month change |
| --- | --- |
| Treasury | Captured SYP + printing − operating expenses − investment expenses |
| Reserves | Early cash such as accepted loans + unrestricted USD receipts and general facility tranches − cash obligations, floored at zero |
| Overdraft | Change in `max(0, −treasury)`, a derived liability |
| Project grant | Restricted tranches − eligible strategic project invoices paid from the opening bucket |

The [audit](../src/lib/engine/revenues.ts) includes $160M of tied aid in gross USD. It reduces wheat imports directly. A $75M eligible project with $50M in grants consumes $25M of reserves. The receipt reports the full expense and restates `netUSDDelta` to closing reserves minus opening reserves. An `uncovered` entry reconciles unpaid obligations at the zero floor. It represents no spendable income.

With `createInitialGameState(26)` and `getDefaultTurnDirectives()`, the first budget closes at 42B + 69.690111725B − 122.02B = **−10.329888275B SYP**. Reserves rise from $320M to $350,058,370. The overdraft costs 5% per turn on its opening balance, rounded to the nearest SYP. That implies 516,494,414 SYP of interest next turn absent intervening changes. Interest burden divides this charge by SYP receipts and reports a percentage to one decimal, or zero without receipts.

## Revenue and spending rules

Let `h` be daily power hours, `k` mean ministry competence, `c` systemic corruption and `u` mean provincial unrest, all three indices in points. The collection fraction is

```text
q = clamp(0.47 + 0.25h/24 + 0.25k/100 − 0.30c/100 − 0.25u/100 + bonus, 0.12, 0.88)
```

Militia absorption adds 0.01 to next turn's bonus up to 0.04. Other choices reduce it by 0.01 toward zero. At `q = 0.40` and a 22% rate, corporate receipts are 9.6B SYP.

| Receipt | Calculation per turn |
| --- | --- |
| Corporate, telecom, fuel | 24B × corporate rate / 22 × q, 16.5B × excise / 15, and 10.5B SYP respectively |
| Utilities | 11B SYP × h / 12 × q × (1 − commercial loss fraction) |
| State enterprises | 31B SYP base plus eligible nationalized dividends |
| Productivity | Sum of the preceding five receipts × 0.004 × max(0, opening capacity − 20) |
| Nassib | 75,000 vehicles × fee in USD × Daraa capture fraction × q × 0.85 |
| Other recurring FX | $67.5M phosphate + $98M oil after tribal share + $22M airspace + $24M ports, plus [remittances](MONETARY_MODEL.md) |

[Additional taxes](../src/lib/engine/policy.ts) use half the previous annual nominal GDP ($21.4B annual fallback) converted at the pre-settlement parallel rate. Multiply by `round(100q)/100`, `1 − c/150`, the previous formal share (initially 60%) and the weighted tax rate. Weights are 32% personal, 40% consumption, 16% customs and 12% property. Clamp each percentage to 0–20 before weighting. Any allowance multiplies the result by 0.85. An 8% personal rate alone gives a 2.56% weighted rate.

Strategic projects can yield income immediately. Each completed strategic project adds four capacity points for later budgets. Grid spending adds one at $35M or more, half at $20M to below $35M and zero below $20M if positive. Zero spending costs one point. Corruption above 60 halves positive combined gains. Subtract two per revolting province and bound capacity to 0–100 at one decimal. Capacity 25 adds 2% to the eligible base.

- [Payroll](PAYROLL.md) charges six monthly wages per paid post after [staffing](WORKFORCE.md). Other costs include 28B SYP military pay, 9B/18B/26B for austere/standard/generous food support and ministry budgets with a 15% opposition premium.
- Wheat costs `max($15M, base − $160M − project savings)`. The base is $180M at parity, $60M with incentives plus 4.5B SYP for procurement, or $240M at low prices. Parity without projects costs $20M.
- Fuel costs $110M in harvest or $160M in winter. Permissive enforcement adds $35M. A crackdown subtracts $25M with a $70M floor. [Grid](ENERGY_MODEL.md), [construction](INDUSTRIAL_MODEL.md) and [debt](MONETARY_MODEL.md) have separate entries.

## Output and growth

The engine uses a behavioral signal to grow consumption. In the following equations, `L` is new private lending in millions of USD, `A` is staffing capacity from 0 to 1, `J` counts jobs at assets producing output, and `N` is the national unrest index. The [monetary model](MONETARY_MODEL.md) defines confidence, bad loans and price index `P`.

```text
load = 0.55(corporate − 22) + 0.20(excise − 15) + 0.32(sum of four additional rates)
signal = clamp(−1 + (h − 6)/5 + (confidence − 45)/16 + (capacity − 20)/24
               + (L − 80)/180 + J/4000 − 0.24 load − 8(1 − A)
               − badLoanPct/20 − N/35, −14, 11)
```

Informality starts at 40 points. Each turn adds `0.12 load + (c − 40)/65` and subtracts up to 0.75 for a small-business allowance, bounded to 8–85. The updated value feeds the next tax base. Multiply the small-business, industry, farm and export bonuses by the weighted additional tax rate divided by ten percentage points, capped at one. With zero additional tax all four bonuses are zero.

The following half-year flows use USD millions. `D` counts surviving agreements. `K` sums outward journal rows in `development`, `projects` and `grid`, converting SYP at the closing parallel rate. `Q` is gross industrial output in millions. The implementation rounds each flow in dollars.

| Flow | Calculation |
| --- | --- |
| Consumption | Previous consumption / previous P × √(1 + signal/100) × P, initially using 8,700 and 1 |
| Investment | (1,500 + L + foreign investment + 30 for industry allowance) × P + K |
| Foreign investment | Confidence + 12D |
| Government | Operating SYP less overdraft interest and pay above the indexed opening wage per post, converted at closing FX and divided by one million |
| Exports | (1,350 + 0.4Q + 45 for export allowance + 15D) × P |
| Essential import base E | 800 − 0.05 × whole bread batches consumed + 3 × (24 − h), consuming only down to a floor of 300 |
| Imports | (E + 550) × P + imported production inputs + 0.35K |

Half-year output is consumption + investment + government + exports − imports. Nominal GDP sums the latest two halves. Real GDP sums each half divided by its own price index. The missing prior half defaults to $10.7B at index 1. Growth compares real GDP with two turns earlier, using $21.4B until that observation exists. In the default example, $11.833467741B + $10.7B gives $22.533467741B nominal. Deflating the latest half by 1.084407 gives about $21.612B real and 0.99% growth. Real capital starts at $50B, retains 98.5% per half and adds investment divided by P.

GDP components approximate national activity. Only journal entries move public cash. Government consumption includes transfers, and modeled private investment and exports create no automatic reserve deposits. [Regional accounts](DEMOGRAPHIC_MODEL.md) allocate national aggregates. The national capital series and [physical repairs](RECONSTRUCTION_MODEL.md) use separate measures.

## Verification

Run `npm run test:debt` for [cash reconciliation](../scripts/test-journal.ts) and financing, `npm run test:audit-split` for expense classification and `npm run test:growth` for capacity. Run `npx tsx scripts/test-economy.ts` for [GDP identities, aggregate regional sums, tax relief and preview parity](../scripts/test-economy.ts). These tests check bookkeeping and selected responses. They do not validate the behavioral coefficients against economic data.
