# Main campaign architecture

## One half-year

1. The UI writes intent to `stores/draft-store.ts`. Budget selectors reserve political capital, SYP and USD. A restricted grant can only fund a qualifying invoice. Availability checks precede any intended issuance.
2. `engine/turn-manager.ts` runs `simulateTurnTransitions` on a detached copy. It applies the legal political actions, property decisions, financing and provincial execution plans. The spatial and capital modules distinguish service recovery from the dollar value of repairs.
3. `energy.ts` dispatches local supply. `revenues.ts` makes the receipt using the selected plans and calls `development.ts` and `policy.ts` for operating assets, taxes and agreements. The transaction journal separates stocks and flows. Debt service, the overdraft, issuance, auction and exchange-rate update leave traceable entries.
4. Provincial unrest and spillovers precede demographic changes, migration and the national power average. Local growth and institutional review feed `economy.ts`, which closes real and nominal accounts and appends the turn observation on this copy.
5. The preview store reads the resulting summary, ranges, economic accounts and journal. `executeTurnLifecycle` additionally records the national pillars, advances the calendar, checks failure and handover, and draws eligible crisis cards from the campaign seed and next turn.
6. The game store updates records on the live transition and appends a campaign checkpoint. The next draft uses `directives.ts` to clear one-time decisions. Crisis decisions on the new turn check eligibility and update the game separately. Their cash entries extend the most recent receipt. Replay re-executes these ordered steps without publishing achievements.

## Boundaries

| Module | Responsibility |
|---|---|
| engine/baseline, constants, types | Scenario inputs, accounts and public contracts |
| engine/financing, facilities, ledger, revenues, currency | Commitments, coupons, eligibility, transfers and monetary intervention |
| engine/provincial-capital, spatial, energy, demography | Stock, service, geographic and population changes |
| engine/payroll, workforce, policy, development, economy | Pay, staffing, compliance, assets and regional output |
| engine/events, deck | Event selection, eligibility, persisted follow-ups and resolution |
| engine/decision-preview | Compare two trajectories with the same starting state and no speculative crisis decisions |
| engine/national-score, century-engine, century-projection | Score history, ending conditions and independent fictional forecasts |
| stores/campaign, campaign-slots, save-migration, replay | Local checkpoint, named snapshots, recovery and replay |
| ui/flow, ui/map, ui/stats, ui/sections | Arabic labels, keyboard navigation, reporting, comparison and input |

The engine still uses a coordinating turn manager. It mutates a transition copy internally. Calling individual low-level settlement helpers directly on a live store bypasses that boundary. Use `previewTurn` for a single preview and `executeTurnLifecycle` for simulation tests.

## Model references

[Economy](ECONOMIC_MODEL.md) · [Monetary policy](MONETARY_MODEL.md) · [Industry](INDUSTRIAL_MODEL.md) · [Physical recovery](RECONSTRUCTION_MODEL.md) · [Energy](ENERGY_MODEL.md) · [Population](DEMOGRAPHIC_MODEL.md) · [Institutions](POLITICAL_MODEL.md) · [Events](EVENT_SYSTEM.md) · [Scoring](SCORING_SYSTEM.md) · [Saves](SAVE_MIGRATION.md)
