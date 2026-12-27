# Population, migration and regional accounts

The [turn manager](../src/lib/engine/turn-manager.ts) settles six months of policy and [unrest](POLITICAL_MODEL.md), including contagion and southern overrides, before updating residents. All counts denote people unless specified. In an ordinary transition the national identity is

```text
closing residents = opening residents + net natural increase + external returns
```

## Natural change and skills

[Population renewal](../src/lib/engine/demography.ts) uses each province's opening population N and previous health score H, falling back to active hospital percentage. Add round(N × (0.0015 + H/50,000 − revolt penalty)), with a zero population floor. The penalty is 0.003 in revolt and zero elsewhere. For 100,000 residents at H = 50 this produces +250 people in calm conditions or −50 in revolt.

Winter adds round(N × 0.001 × prior education / 100 × training factor) skilled residents when prior regional data exist. Retraining sets the factor to 1.2, otherwise 1. At education 60, the example gives 60 graduates or 72 with retraining. Graduation changes skills alone. The engine tracks neither age cohorts nor separate births and deaths.

## Movement and settlement

[Migration](../src/lib/engine/spatial.ts) iterates in governorate order. A destination can receive displaced residents before its own return calculation.

- Flight uses 1.5% of the updated population in riot and 3% in revolt, rounded. Move people only if the result exceeds 1,000 and there is a destination. Split among all calm provinces, falling back to tense provinces if none are calm. Divide skilled migrants proportionally at origin and distribute them and residents separately in equal integer shares, assigning remainders in order. A revolt with 100,100 residents sends 3,003 people to two destinations as 1,502 and 1,501.
- Origins reduce their recorded displaced count down to zero. Destinations count all arrivals as displaced. National resident and skilled totals survive redistribution, while the displaced count can rise. The latest report records individual legs. The cumulative ledger starts with [historical corridors](../src/lib/engine/baseline.ts) and adds only domestic legs.
- External returns require calm, recovery at least 0.55 and no more than 16 blackout hours daily. Start at 1% of current residents. With prior local data multiply by the smallest of 1, 5.5 × homes / residents, employment percentage / 80 and 0.5 + (education + health) / 220. In this branch land monetization multiplies returns by another 0.65. Round to people and draw from the remaining shared pool, initially four million. The pool never replenishes.

For 100,000 eligible residents, ample housing, sufficient services and 64% employment, the result is 800 people, or 520 with monetization. A pool of 17 permits only 17. External arrivals add no explicit skilled workers. Neither distance nor transport capacity limits domestic flight.

## Regional indicators

[Closing accounts](../src/lib/engine/economy.ts) use updated residents. A is current [staffing capacity](WORKFORCE.md), h daily power hours, J [asset jobs](INDUSTRIAL_MODEL.md), C confidence and G the [growth signal](ECONOMIC_MODEL.md). Scores use 0–100 bounds unless indicated.

| National measure | Calculation |
| --- | --- |
| Participation | 48 + 0.12 × previous education (default 50) + C/20 |
| Employment | 61 + 0.65h + G + 0.14C + J/2,000 − displaced public workers / 90,000, bounded to 25–99 |
| Poverty | 85 − 1.2 × (employment − 55) − min(12, monthly USD wage / 6) + 0.25 × inflation, bounded to 5–95 |
| Purchasing power | 100 × monthly SYP wage / monthly SYP food basket |
| Per capita output | Real annual GDP / total residents, rounded in USD |

At 70% employment, $24 monthly pay and 20% inflation, poverty is 68%. These are behavioral scores. Labour force participation does not directly set job counts.

For each province let n be residents, r recovery from 0 to 1, p local supply hours, U unrest and B the sum of all local asset output batches × $350,000, including service activity. Normalize each allocation across all 14 provinces.

- Real GDP uses weight W = n × (0.4 + r + p/24) + B/400. Operating budgets in SYP follow population alone.
- Industry uses W × provincial specialization + B/75. Agriculture uses arable hectares × (1 + 0.15 per completed irrigation project above half condition).
- National industry is real GDP × (0.075 + 0.006h) plus gross goods output. Agriculture is real GDP × (0.15 + irrigation bonus + 0.02 for farm credit + 0.01 for farm allowance). Irrigation adds 0.002 per qualifying project up to 0.035. Diversification scores 150 × (1 − sum of squared shares) across industry, agriculture and the residual. These estimates combine annual output with current activity.

Regional service calculations count completed assets begun before the current turn. Service intensity S = A × p/24. Education starts at 47 and adds 0.58S + universities − (1 − A). Health combines 55% active hospitals, 45% prior health (initially 45) and 0.8S. Environment starts at 67 and gains 0.6 per waste facility, losing 0.25 per cement, refinery or steel asset. National scores weight these three by residents.

Housing starts at n/5.5 and adds 450 units per completed housing asset and 150 per province with housing credit each turn. Round to units. Rent is round(70n / max(1, 5 × units)) USD. Water scores 28 + 48r + 12 per water asset. Roads score 24 + 48r + 9 per road, bridge or rail asset. Local employment adds 100 × local jobs / n and subtracts U/15. Local poverty adds U/10 − 6r. Local satisfaction averages civic trust and 100 − U. Local corruption adds (U − 35)/5 to the national score. Local indicators need not average back to national employment or poverty.

## Verification

Run [economic tests](../scripts/test-economy.ts) with `npx tsx scripts/test-economy.ts` for resident and skill conservation, bounded returns, positive initial natural change and regional GDP and industry totals. Run [workforce tests](../scripts/test-workforce.ts) with `npx tsx scripts/test-workforce.ts` for employment transitions. The tests establish accounting properties, leaving the demographic coefficients as scenario assumptions.
