# Money, exchange rates and financing

Each budget spans six months. The [opening scenario](../src/lib/engine/constants.ts) has 185 billion SYP of broad money (M2), 42 billion SYP of treasury cash, $320 million in reserves and exchange rates of 135 official and 162 parallel SYP per USD. A higher quote means weaker SYP. A monthly wage of 4,050 SYP buys $25 at the parallel rate.

## Intervention sequence

1. The [turn manager](../src/lib/engine/turn-manager.ts) limits auction sales A to nonnegative USD available when priced, after early financing and before settling the budget. The [audit](../src/lib/engine/revenues.ts) charges A once. The sale can leave too little cash for later bills.
2. Requested issuance I in SYP raises treasury cash and M2 equally. Deficits can instead leave an [overdraft](ECONOMIC_MODEL.md). Let M be post-issue M2, R closing reserves in USD, D the positive part of the negative audit USD delta **before** restating early receipts and grant coverage, and g previous real growth in percentage points bounded to ±8, initially 2.5.
3. [Currency calculations](../src/lib/engine/currency.ts) update the parallel rate F and then withdraw SYP. The fractions below use dollars and SYP in whole units.

```text
pressure = 0.5 × max(0, D − A) / R                  (0.8 if R = 0)
relief   = min(0.25, 0.015 × A / 10,000,000)
change   = clamp(I/M + pressure − g/200 − relief, −0.25, 1.20)
F₁       = round(F × (1 + change))
M_close  = max(10,000,000,000, M − round(0.40 × 0.95 × F₁ × A))
```

The issuance term is zero for nonpositive M. The withdrawal floor applies when sterilizing. At F = 162, g = 2.5, no printing, positive closing reserves and a $10M sale with no other drain, F₁ rounds to 158. Collections are 1.501B SYP. The receipt reports the actual 600.4M withdrawal from M2, leaving 184.3996B. The remaining 60% recirculates. Standalone `executeDollarAuction` reports gross collections as `sypAbsorbed` and rejects oversized sales. Use `previewTurn` for the campaign receipt.

A remittance capture setting s up to 15 yields $500M × s/100. At 7 or below civic trust rises two points. Above 15, let x = s − 15. Revenue jumps to (150 + 8.5x) million USD, trust falls by max(1, round(0.35x)), and F₁ is multiplied by 1 + 0.0025x with the increment rounded to three decimals and the result to whole SYP. This happens after auction pricing. Six provincial unrest scores rise one point, or two at x ≥ 6. At 25 the receipt is $235M and the additional depreciation is 2.5%.

[Event options](../src/lib/engine/events.ts) for alignment and managed float set the peg to the parallel quote with a floor of 80. A move exceeding 2,000 costs two trust points. Emergency printing immediately increases treasury and M2 and reprices FX with zero growth, drain and auction inputs. The draft fields `officialRateAdjustment` and `antiSpeculationRaids` have no direct turn effect.

## Private credit and prices

[Closing accounts](../src/lib/engine/economy.ts) use the [tax load and growth signal](ECONOMIC_MODEL.md). Confidence C is bounded to 0–100. T is civic trust, V leverage, K corruption and π previous annual consumer inflation in points, initially 24.5. Credit policies for industry, housing and farming all use the expansion column.

```text
C = clamp(40 + 0.45T + 0.15V − 0.25K − 0.35π − 0.5 load, 0, 100)
```

| Per-turn parameter | Cautious | Balanced | Expansion |
| --- | --- | --- | --- |
| Interest adjustment in points | +3 | 0 | −2 |
| Bad loan change in points | −0.6 | −0.6 | +1.6 |
| Lending fraction f | 0.025 | 0.05 | 0.09 |

The reported rate is 12 − 0.07C plus adjustment, bounded to 3–24%. Deposits B start at $2B and multiply by 1 + (C − 50)/1,600. Bad loan percentage b starts at 9, adds the table change plus max(0, 40 − C)/20 and stays within 1–60. Outstanding loans L start at $1.1B. New lending is max(0, min(0.86B − 0.94L, Bf × (1 − b/100))). Add it to 94% of L. Balanced credit at C = 50 gives $91.6M of new loans and $1.1256B outstanding. These private stocks are separate from treasury money. The reported rate never enters the lending equation.

Let d = final parallel rate / opening rate − 1 and i = I / **opening** M2. Each annual inflation measure is bounded to −6% through 160%.

```text
producer = 5 + 48d + 20i − 0.5 signal + 0.22(24 − power hours)
consumer = 0.55π + 0.45 producer + 0.08 consumption tax rate
P_next   = P × √(1 + consumer/100)
```

The price index P starts at 1. A 21% annual rate multiplies the half-year index by 1.10. The model uses scenario coefficients and has no market order book or survey of consumer prices.

## Public liabilities and liquidity

- [Legacy debt](../src/lib/engine/financing.ts) starts at $4.6B Paris plus $1.5B Russia. Subtract outstanding dated contracts from sovereign debt, floor at zero and cap at the unrepudiated legacy total. Semiannual service is $45M × this amount / $6.1B, rounded. The separate $7B Iranian oil stock costs $25M per turn while positive, or $10M after rescheduling. The informal claim has no ledger entry.
- Accepted loans add their face value to reserves and debt once. Requests consume political capital in order. Western, Gulf and Eastern contracts respectively offer $500M at 2.5% for 20 points, $400M at 3.5% for 10 and $350M at 4% for 15. Each costs eight leverage points. Paris repudiation blocks new Western and Gulf contracts. Defiance in the creditor ultimatum freezes all three new loan lines for the current turn. A concession in that crisis requires outstanding debt and unpledged collateral. Starting next turn, interest is floor(remaining principal × annual percentage / 200). The Western loan costs $6.25M each half. Undated legacy contracts accrue immediately.
- Interest precedes repayments. Full buybacks use listed order and require sufficient reserves per contract. Extra repayments then target the highest rates first within remaining principal and reserve limits. Each dollar paid reduces sovereign debt equally. Each full $100M of voluntary repayment earns two leverage points up to 65. A buyback earns six political points after new loans are evaluated. Each mortgage costs 14 leverage and five civic trust immediately and incurs recurring expenses starting on signing. Port terms are $150M in and $55M per turn out, phosphate $300M and $60M. See [conditional facilities](POLITICAL_MODEL.md) for grants and rescheduling.
- Debt ratio is 100 × (sovereign debt + oil credit + overdraft converted at final FX) / nominal annual GDP. Essential import coverage is 6 × R / (essential import base × P). Cash runway instead divides 6 × R by the actual six-month reserve loss. Round to one decimal and bound to 0.1–99 months. No loss gives 99. At $100M remaining and a $200M loss, runway is three months, the critical threshold. Up to six months triggers warning.

Emergency issuance is booked when a card resolves. The next price calculation uses the saved pre-crisis FX and M2 values and both crisis and budget issuance. It then clears the pending price inputs. The monthly household basket follows the cumulative consumer price index from an opening 19,000 SYP. Essential import coverage and reserve runway use different denominators. Only the latter uses net reserve drain. A positive or flat balance change shows no net drain.

## Verification

Run `npm run test:auction`, `npm run test:debt`, `npm run test:debt-repudiation`, `npm run test:facilities` and `npm run test:event-effects` for intervention, contracts, payments and event changes. [Economy tests](../scripts/test-economy.ts) compare projected and settled indicators. They do not calibrate inflation or bank behavior.
