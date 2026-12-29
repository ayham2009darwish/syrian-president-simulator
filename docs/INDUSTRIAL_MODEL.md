# Industry and construction

[Development](../src/lib/engine/development.ts) runs once per six-month budget, before new trade agreements and staffing changes. Assets, condition and national inventories carry forward. Construction spending, imported inputs, upkeep, dividends, output and jobs are reported for the current turn. A batch is an abstract unit specific to one product.

## Ordering an asset

A valid order names a governorate, sector and builder. One ordinary contract can start per turn. The Muslimiyah event has a separate slot and pays through the event. The following table gives base prices in millions of USD, successful construction turns and full staffing targets. Each listed input supplies one batch per output batch. A dash in the output column denotes a service asset with no inventory product.

| Sector ID | USD millions | Turns | Jobs | Inputs | Output |
| --- | --- | --- | --- | --- | --- |
| wood | 12 | 2 | 650 | timber | wood |
| steel | 56 | 4 | 2600 | ore | metal |
| furniture | 14 | 2 | 1200 | wood, metal | furniture |
| textile | 20 | 2 | 2400 | cotton | clothes |
| cement | 50 | 3 | 2100 | limestone | cement |
| materials | 18 | 2 | 950 | cement | blocks |
| pharma | 32 | 3 | 1700 | chemicals | medicine |
| mill | 12 | 2 | 750 | wheat | flour |
| bakery | 8 | 2 | 500 | flour | bread |
| machinery | 27 | 3 | 1100 | metal | equipment |
| fertilizer | 31 | 3 | 1900 | phosphate | fertilizer |
| electronics | 22 | 3 | 1400 | chips | devices |
| auto | 49 | 4 | 2400 | metal, devices | cars |
| logistics | 24 | 2 | 1300 | fuel | freight |
| telecom | 28 | 3 | 850 | devices | network |
| software | 10 | 2 | 700 | network | software |
| refinery | 75 | 4 | 2600 | oil | fuel |
| power | 65 | 4 | 1200 | gas | electricity |
| homes | 25 | 3 | 380 | — | — |
| park | 70 | 5 | 1700 | — | — |
| hospital | 30 | 3 | 820 | — | — |
| university | 32 | 4 | 1100 | — | — |
| roads | 23 | 3 | 430 | — | — |
| bridge | 16 | 2 | 240 | — | — |
| rail | 80 | 5 | 1500 | — | — |
| airport | 65 | 4 | 1200 | — | — |
| port | 50 | 4 | 930 | — | — |
| water | 22 | 3 | 320 | — | — |
| irrigation | 15 | 2 | 360 | — | — |
| waste | 18 | 2 | 510 | — | — |

| Builder | Price factor | Change in turns | Quality | USD share |
| --- | --- | --- | --- | --- |
| Local | 1 | 0 | 0.88 | 35% |
| Public | 0.88 | +1 | 0.80 | 25% |
| Foreign | 1.30 | −1 | 0.97 | 90% |
| Joint | 1.10 | 0 | 0.95 | 60% |
| Concession | 0.72 | +1 | 0.93 | 60% |

Multiply base price by price factor and the construction index from current cement stock, initially 1. Cement support deducts another 0.08 for the first accepted housing contract on the event turn or the following turn. Round the total in dollars, round the USD portion, then convert the remainder at the parallel SYP/USD rate. After reserving the USD invoice and other commitments, including auctions, the draft must still cover the new SYP shortfall at the parallel rate. Coverage leaves the overdraft in the treasury and causes no extra dollar debit. Starting construction also requires liquidity before facility and asset receipts arrive. Only a started contract incurs invoices. Even an unsuccessful bid contributes to [institutional exposure](POLITICAL_MODEL.md). The [budget](ECONOMIC_MODEL.md) posts the two currencies separately. A local mill at index 1 and 162 SYP/USD costs $4.2M and 1,263,600,000 SYP.

Construction takes at least two successful turns, counting the order turn. Each attempt uses up to four cement batches before the seeded delay draw, including failed attempts. With quality Q, corruption C in points, staffing fraction A cement consumed B and realistic difficulty indicator R, the probability is

```text
clamp(0.5(1 − Q) + C/550 + 0.3(1 − A) + 0.06R − 0.02B, 0, 1)
```

R equals 1 on realistic difficulty and 0 otherwise. After three delays progress is guaranteed. Commissioning adds price × quality to [new capital](RECONSTRUCTION_MODEL.md) and base cost in millions / 2,000 to recovery, capped at 1. Hospitals add 12 points of hospital availability up to 100. Universities add 1,500 skilled workers. The mill adds $10.56M of capital. Production starts on the next pass.

## Production and settlement

With assets or cement on hand, raw supplies replenish up to 36 batches per material each turn. Inflows are 6 timber, 8 ore, 12 cotton, 12 limestone, 5 chemicals, 12 wheat, 12 phosphate, 3 chips, 8 oil and 8 gas. Assets draw from shared stocks in array order. New products arrive after all draws, so a mill cannot supply a bakery in the same pass.

Maintenance costs 0.75% of contract value per operating turn and restores 0.025 condition. Skipping it costs 0.055 condition. Condition stays within 0–1. Available provincial labour is rounded from the smaller of 30% of residents and (skilled workers + 1.5% of residents) × A. Each plant can draw up to its staffing target from the remaining pool.

| Capacity factor | Fraction, capped at 1 |
| --- | --- |
| Access | 0.70 + prior roads score / 200 + freight / 300, default roads 45 |
| Credit | 1 for industry, 0.75 cautious, 0.92 otherwise |
| Demand | 0.65 + prior confidence / 140 + 0.03 per existing deal, default confidence 50 |
| Power | Local supply hours / 24, or 1 for power plants |
| Staffing, condition, stability | Workers available / target, updated condition, and 0.25 in revolt, 0.65 in riot or 1 otherwise |

Capacity is the floor of 12 × quality × smallest factor × (1 + min(0.15, (equipment + software) / 500)). Enabled imports fill input gaps at $80,000 per batch with a shared budget of 2% of reserves rounded down, capped at $8M. Output equals capacity limited by the scarcest required input. Employment is available workers × min(1, 0.4 + output / 20), rounded. Even idle assets retain staff.

At 12 hours of power with every other factor at least 0.5, a local mill makes five batches if wheat suffices. With 750 available workers it employs 488. Gross output at $350,000 per batch is $1.75M. The public dividend is 12% ($210,000), or 4% for a concession. After $90,000 upkeep the mill reports $120,000 profit. Input imports post separately. Service assets employ workers but pay no dividend.

The next construction index is 1 − min(0.18, 0.003 × remaining cement). The early return with neither cement nor assets skips index updates. Bread is consumed once against essential import demand down to its floor. Other finished goods remain in inventory. An idle plant retains at most 40%, then 20%, then zero staff. Only jobs at producing assets enter the growth impulse. New local service and housing flows scale with operating condition. Delivered homes remain. Dividends use production value, so they cannot measure realized market profit. Electricity batches and [grid dispatch](ENERGY_MODEL.md) are separate measures.

## Verification

Run [the development test](../scripts/test-development.ts) with `npx tsx scripts/test-development.ts`. It checks preview parity, both currency charges, capital and nonnegative stocks across all 30 sectors, plus cement choices. [Economic tests](../scripts/test-economy.ts) check regional output totals. Delay probabilities and sector prices are gameplay assumptions.
