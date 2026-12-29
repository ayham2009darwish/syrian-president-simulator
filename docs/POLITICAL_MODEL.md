# Institutions, unrest and diplomacy

One turn covers six months. Political capital (PC) starts at 50 and ranges from 0 to 200. Civic trust starts at 42, sovereign leverage at 65 and systemic corruption at 58, each on a 0–100 scale. These are scenario scores. The [political plan](../src/lib/engine/revenues.ts) first pools PC from eligible decrees, affordable patronage and nationalizations up to 200. It then funds decrees and asset decisions. The [budget](../src/lib/engine/budget.ts) checks loans, southern policy, projects and facilities before buyback rewards become available.

## Difficulty

[Setup](../src/lib/engine/policy.ts) scales existing reserves and adjusts ministry competence within 0–100. Apply once to a fresh campaign. [Random events](../src/lib/engine/events.ts) use the following probabilities when the ordinary draw is eligible. Scripted and scheduled cards retain priority.

| Level | Reserves from $320M | Competence change | Ordinary draw |
| --- | --- | --- | --- |
| Sandbox | $512M | +30 | 60% chance to skip |
| Easy | $396.8M | +12 | 25% chance to skip |
| Normal | $320M | 0 | One if available |
| Hard | $281.6M | −6 | 20% chance of a second card if available |
| Realistic | $256M | −10 | 40% chance of a second card if available |

Each adjustment point changes initial reserves by 2% of baseline. Realistic also adds six percentage points to [construction delay risk](INDUSTRIAL_MODEL.md). Separate quest triggers can add further cards.

## Institutional review

The one-time anti-corruption commission costs 15 PC, reduces corruption by eight, adds five trust and cuts provincial unrest by three. A cabinet hearing adds eight PC, three trust and two competence per ministry, reducing unrest by two. Consecutive hearings grant two PC plus three each for the previously established anti-corruption commission and opposition appointments. They also grant two trust, one competence and one point of unrest relief. Newly approved reforms count from the next turn. Skipping a turn restores the full effect. A border sweep costs 12 PC, cuts corruption by four and yields $15M. Land monetization yields $120M and 8B SYP per turn at a cost of eight trust, five more unrest and potentially fewer [returns](DEMOGRAPHIC_MODEL.md).

[Review](../src/lib/engine/policy.ts) follows budget settlement. Let W be the monthly SYP wage divided by the monthly basket, bounded to 0–1. B is zero without a construction request, 0.5 for joint and 1.5 otherwise, even if a bid fails. O counts the standing commission, a hearing this turn and retraining this turn. With current corruption C,

```text
exposure = max(0, 1 + 2(1 − W) + B − 0.6O)
next C   = min(100, max(exposure, C + 0.2 × max(0, exposure − 2)))
```

At half basket coverage with a local bid and no oversight, exposure is 3.5. Corruption rises from 40 to 40.3. Oversight limits drift while direct decisions can reduce the score. Corruption reduces [tax collection and growth](ECONOMIC_MODEL.md), raises delays and affects grant eligibility.

For each ministry multiply its funded share of baseline spending, capped at 1, by [staffing capacity](WORKFORCE.md) to get F. Competence falls by 2(1 − F). Ministry capacity is round(F × updated competence). Ministry corruption is next C + (50 − competence)/4. Independence is leverage minus five for government ministries, unchanged for opposition. Satisfaction averages trust and unrounded capacity. All scores stay within 0–100.

The opposition decree seats independents in Economy and Industry and in Local Administration and Environment. Each incurs a 15% operating premium from that turn onward. At baseline the two ministries each receive 6B SYP, so the combined premium is 1.8B SYP per turn.

## Unrest and southern policy

Martial law costs 12 trust and reduces unrest by 12 in each province when activated. Subsequent turns cost four trust and reduce provincial unrest by six. Ending martial law restores two trust. National relief follows the provincial mean and can shrink at the unrest floor.

The transition carries provincial riot risk (PRRI) forward. It adds the opening national score minus the opening provincial mean to each province before applying household effects. This difference can include rounding and prior contagion. The standalone risk estimator in [spatial.ts](../src/lib/engine/spatial.ts) does not replace these updates.

| Driver | Change in provincial points |
| --- | --- |
| Wage increase of w percent | −round(3w/25), plus 3 if monthly USD wage falls by more than $8 or −3 if it rises by more than $12 |
| Food support | Generous −12, austere +15 |
| Workforce | Absorption −4, retirement +7, plus ceiling of 8 × unfilled capacity fraction |
| Grid spending G in USD millions | −round(2 × (G − 35) / 35) |
| Paid patronage | 7.5B SYP grant −2, 2.5B SYP charity −1, $40M imports −2, earning 8, 3 and 6 PC respectively |
| Targeted policies | Premium wheat −4 or low price +6 in six farming provinces. Diesel crackdown +4 or permissive enforcement −2 in four corridors |

Bound risk to 5–100 and round the unweighted provincial mean for national risk. Scores below 40 are calm, 40 to below 65 tense, 65 to below 85 riot and 85 upward revolt. Revolting sources add round(10% of their score) to connected provinces outside revolt. A source at 90 can move a neighbor from 60 to 69. The national mean precedes this spread. Forced southern tiers bind before and after it.

[Southern mediation](../src/lib/engine/southern-accord.ts) costs four PC per turn. If funded, integration rises 18, secession risk falls 15, trust rises six and Suwayda and Daraa remain calm. Insufficient PC substitutes vouchers, raising integration by up to four toward 65. Blockade halves integration rounded down with a floor of eight, adds 30 secession points, costs ten trust and forces both provinces into revolt. A signed settlement under sustained tribal tension of at least 80 loses two integration points per turn after one grace turn without mediation or blockade. Reconciliation requires two consecutive closes with integration at least 80 and risk below 60. The UN liaison costs $8M, adds two trust and reduces border tension by ten toward a floor of ten before southern adjustments.

## External agreements

Jordan, Iraq, Turkey, the Gulf and the World Bank each start at 55 bilateral trust. Below 40, a request spends $2M to restore ten points and requires a later request to sign. Otherwise a new agreement costs $10M plus $1M upkeep on signing and on each of the next five turns. Multiple partners may coexist.

Eligibility is checked after loans and mortgages, before facilities, buybacks and voluntary repayments. For each of those five later turns, customs at most 10% and leverage at least 30 yield $3M + $30,000 × signing trust, rounded, plus two trust points. Failure forfeits that payment, counts one breach and costs eight trust. At 55 trust, five successes net 5 × $4.65M − $16M = **$7.25M**. Final-turn compliance counts a completion even after earlier breaches. The deal then expires. Early cancellation instead costs $5M, 25 trust and one breach, with no further upkeep. Surviving deals also affect [investment and exports](ECONOMIC_MODEL.md).

[Conditional facilities](../src/lib/engine/facilities.ts) follow separate rules from [interest-bearing loans](MONETARY_MODEL.md). The first tranche arrives on signing. An unmet entry condition prevents signing. Later breaches freeze undrawn funds.

| Facility | PC / leverage cost | Cash and conditions |
| --- | --- | --- |
| IMF stabilization | 10 / 4 | $200M, $150M and $150M to reserves with diesel crackdown. Breach costs four trust |
| Gulf grant | 8 / 2 | Three $100M project tranches with corruption below 50. Breach costs three trust |
| Iran rescheduling | 6 / 8 | No cash. Oil coupon falls to $10M immediately |

The IMF diesel lock lasts four turns including signing. Drawing the third tranche completes disbursement while the fourth turn remains locked. General tranches can back provincial invoices immediately. Newly issued restricted grants enter the project account at the close. Facility tranches add no contract principal. Iranian rescheduling requires a positive oil debt and is incompatible with a pending formal repudiation.

## Verification

Run `npm run test:patronage`, `npm run test:southern` and `npm run test:facilities` for spending, reconciliation and conditionality. Run `npx tsx scripts/test-economy.ts` for [agreement expiry, termination and hard-mode reserves](../scripts/test-economy.ts). See [failure thresholds](../src/lib/engine/fail-states.ts) and [event processing](EVENT_SYSTEM.md) for subsequent checks. These tests cover selected transitions, leaving the political coefficients as design choices.
