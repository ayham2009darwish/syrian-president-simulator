# The eighty years after handover

The original five achievement IDs and southern outcomes describe the conditions at the end of the presidency. They no longer stand in for the next eighty years. Edition 2 calculates a separate fictional report when the player opens the final screen. Historical v1 reports remain unchanged.

The browser sends a small snapshot to a dedicated module worker. The snapshot contains no campaign decisions, player metadata or event functions. A device without a working worker uses batches of four paths between browser tasks. Closing the report cancels work. Projections never write back into the save, change the score or consume the campaign random stream.

## Annual model

Each path has an independent Mulberry32 stream derived from the campaign seed and scenario number. Climate drift, trade opportunities and reform continuity vary by path. Annual drought and disruption shocks respond to climate exposure and institutional strength. These coefficients are fictional game assumptions.

- Capital loses value to depreciation and shocks, then gains investment from current output. Debt accrues interest, scheduled service reduces principal and shocks cause borrowing.
- Regional services decay, recover with maintenance and respond to project completion and mine exposure. Power inherited at handover affects the industrial share of output.
- Education, institutional stability, urbanization and technology evolve annually. Industry and climate damage the environment. Technology and governance can offset some of that pressure.
- Population changes through natural growth and net migration. Output responds to available capital, labour, technology, infrastructure, debt and shocks. Living standards combine income per person, services, employment, institutions, education and the environment.
- The model holds the inherited health, employment, electricity and sovereignty inputs fixed as structural conditions. The urban share starts at an assumed 60 percent. Regional indices represent access to services, not individual provincial GDP projections.

The outcome frequencies count all 100 terminal states. The three displayed futures are actual paths ranked by final GDP per resident at the nearest-rank 10th, 50th and 90th percentiles. The median example can differ from the most frequent category. The annual slider includes handover and all 80 subsequent years.

## Verification

Run `npx tsx scripts/test-century.ts` to check seed replay, the alternative paths, effect of lost power, finite bounded indices, projection horizon, score history and identical fallback results. Run `npm run test:endings` to verify the original routes. Screenshots of the production preview using a legal seed 606 campaign on this feature branch demonstrate the responsive report. Their numeric values reflect the branch at capture time.

[Mobile report](screenshots/century-mobile.png) · [Desktop report](screenshots/century-desktop.png)
