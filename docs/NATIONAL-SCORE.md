# National assessment, edition 3

The old reserve pillar awarded all 30 points at $200 million, below the opening balance. Since edition 2, the game records outcomes after each committed half-year. Previews never append rows. A resumed legacy game starts recording at its next close. Old final scores stay intact. The records screen ranks each edition separately, with untagged results in the original edition.

The eleven ceilings are 15 for productivity, 10 for finances, 15 for reconstruction, 10 for services, 10 for living standards, 10 for integrity, 10 for integration and 5 each for security, human development, environment and independence. Each indicator interpolates from zero to target, bounded to [0,1]. Import cover uses the square root of that fraction, saturating at six months. Each pillar averages its indicators. We measure the weakest province as well as mean recovery and power so cutting service in leading provinces cannot improve the equality measure. Targets and current observations can be inspected in Arabic under Reports → Indicators and at handover.

Multiply the current total by 0.50, the mean of the last ten closes by 0.30 and the mean of all closes by 0.20. Both means include the final turn. Short histories use the available closes. With no history, the current observation stands in for both means for preview only. Divide the weighted total by the 20-year recovery benchmark of 94.9 and multiply by 100. Round once and cap at 100. This transition benchmark accounts for damage and shortages inherited at the beginning of the term. It is a game balance parameter, not a forecast or a statistical estimate.

Run `npx tsx scripts/test-century.ts` for component and persistence regressions and `npm run test:endings` for the legal routes. Recalibrate against the 50 fixed seeds when changing economic dynamics. Changing the metric order, targets or transformation requires a scoring version change. Historical rows store unrounded points in the order declared in `national-score.ts`.

## Edition 3

Employment scores from zero at 65% to full credit at 98%. Poverty scores from zero at 60% to full credit at 15%. These scenario targets distinguish sustained changes near the high-employment end of the simulation. The weights and the 94.9 benchmark stay fixed. For games resumed under rules 2.1 the edition 2 observations already recorded keep their values. New observations use edition 3. Completed scores keep the original edition and are ranked separately.

The sovereign ending requires total debt at or below 100% of annual nominal GDP as well as sovereign external debt at or below $10 billion. The [live checklist](../src/lib/engine/century-engine.ts) and handover share the same seven comparisons.

## Initial calibration (edition 2)

On 100 shared normal seeds, the provisional 92-point benchmark awarded 100 to all 99 surviving fiscal runs. The integration branch raises the benchmark to 94.9. A rounded 100 then requires 94.4255 weighted points. This preserves the eleven weights and the history rule. The provisional build was never published. See GAME_BALANCE.md for validation against fresh seeds.
