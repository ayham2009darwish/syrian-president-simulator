# Settlement and eligibility fixes

This report covers 20 findings from the two simulator audits. It describes the settlement branch based on `bbb2cb6`. Campaign outcomes below refer to that branch in isolation. Other balance changes can affect the integrated results.

The [turn budget](../../src/lib/engine/budget.ts) supplies the approval checks used by the draft, review, legal-play validator and turn manager. The [political plan](../../src/lib/engine/revenues.ts) pools eligible gains before spending. The ledger records each actual payment in its own currency. The [paired regression script](../../scripts/test-settlement.ts) compares previews with committed receipts and checks the affected decisions against controls. Deliberately rejected requests are also passed directly to the engine to exercise safeguards.

## Treasury and financing

| Finding | Resolution and verification |
|---|---|
| FIN-01 | Experts incur recurring debits of $20M and 3.5B SYP under the same execution flag. Seed 917 checks a mixed plan, the next carried period and insufficient reserves. Each successful charge changes the corresponding journal balance. |
| FIN-02 | Accepted general tranches and asset proceeds can back provincial invoices. The audit posts each inflow once. Seed 917 checks Aleppo with a $200M IMF tranche, a Gulf loan and no funding. Both funded plans execute and bill both project currencies. |
| FIN-03 | The currency slider and explanation read the projected audit's actual M2 withdrawal. Auctions of $50M, $100M and $200M reconcile with money supply changes, including the engine's sterilization rule. |
| FIN-04 | The draft uses the buyback allocation to exclude terminated principal. A full buyback of the sole $500M loan leaves a zero slider limit. The validator rejects another $50M and the engine posts no second principal payment. |
| FIN-05 | The slider reads the realized leverage gain from the preview. Payments of $50M, $100M and $150M earn 0, 2 and 2 points. Starting from 64 limits the last gain to one point. |
| W2-FIN-01 | Buyback rewards arrive after loan signing. In the seed 26 council case, only seven points remain for the ten-point Gulf loan. The budget excludes its $400M and review flags the rejection. Removing the council funds the loan and makes the $700M auction plan legal. |
| W2-FIN-02 | Rescheduling requires a live Iranian oil balance. Formal repudiation clears a queued rescheduling and prevents adding it again. Seed 26 checks both selection orders, the following turn and unchanged balances after rejection. |
| W2-FIN-03 | The repudiation card and confirmation show the active coupon. Tests compare both surfaces with $25M and $10M control payments and verify zero after repudiation. |
| W2-FIN-04 | Loan and mortgage confirmations and review use the same penalties as settlement. Loans cost eight leverage points. Mortgages cost 14 leverage and five trust. For Jordan, the review identifies the $4.65M loss when the loans and mortgages reduce leverage to 29. |
| ECO-02 | The trade receipt captures leverage, customs, affected partners, breach reasons and withheld revenue. The agreements panel separates settlement from closing leverage. Iraq loses payment at 29 even when repayment closes at 31. Jordan still receives payment at 37 when rescheduling closes at 29. |

## Crises and institutions

| Finding | Resolution and verification |
|---|---|
| SIM-01 | The creditor concession requires positive sovereign debt and a free asset. On seed 126, a refused attempt after both pledges leaves the entire state and crisis unchanged. A collateral-positive control and a zero-debt check cover the other branches. |
| SIM-02 | Sovereign defiance freezes all three new foreign loan lines for the current turn. The card expressly preserves mortgages, conditional facilities and debt service. Seed 126 rejects the IMF loan immediately and accepts it next turn. |
| SIM-03 | The diesel restriction follows the timer through completed disbursement. Seed 12345 checks the draft, review and validator through the fourth period and allows a policy switch in the fifth. |
| W2-GOV-01 | Asset decisions use catalogue order and funded political gains. Both insertion orders of the nationalization and sale produce identical states. The liquidation posts $520M and the settlement posts $350M plus 40B SYP. Without sufficient capital, neither sale contributes funds. |
| W2-GOV-02 | Eligible grant and hearing gains precede the border sweep. Starting at five points, each funded branch closes at one point with $15M posted and four points of corruption relief. An unfunded carried sweep gets its own blocking message. |
| W2-GOV-03 | Martial law costs 12 trust and reduces each province's unrest by 12 on activation. Later periods cost four trust and reduce unrest by six. Lifting restores two trust. National unrest follows the provincial mean. Tests include a high-unrest failure threshold. |
| W2-GOV-04 | The roster combines Economy and Industry and has no separate Social Affairs ministry. The two appointments use Economy and Industry plus Local Administration and Environment. Reversing roster order preserves both appointments, five points of additional independence and the recurring 1.8B SYP baseline premium. |
| W2-GOV-05 | The liquidation tooltip quotes the authored cash proceeds without a fixed percentage. The four individual sale receipts match their respective asset terms. |

## Construction

| Finding | Resolution and verification |
|---|---|
| W2-IND-01 | Queueing, review and execution recheck reserve backing against the complete draft. On seed 26, the $285M auction leaves less than the $52M needed to cover the local railway's SYP shortfall. Both edit orders fail validation and no contract starts. The railway proceeds without the auction. The SYP overdraft remains a treasury liability. |
| W2-IND-02 | Institutional review still counts submitted bids. The panel and review show the forecast corruption difference and distinguish bidding from contract charges. All five builders were tested with each of three funding sources. The late settlement and IMF tranche branches made no construction payments. An immediate loan funded both currencies. The joint bid added 0.1 corruption and the other bids added 0.3 in these cases. |

## Verification

- `npm run test:debt` runs the new paired tests, debt service, financing and journal checks. The rejected creditor pledge deliberately exercises the engine's warning path.
- `npm run test:endings` passed all 13 endings with zero legal-play violations. The reference policy reached Sovereign Phoenix on 48 of 50 seeds.
- `npm run test:engine` passed after the core settlement changes. The final trade, bid and validator additions were then checked with the focused debt and endings commands.
- `npm run check` passed. Svelte reported zero errors and zero warnings. Review labels and calculations were exercised programmatically. This branch did not run a separate browser session.

The existing project grant bucket remains restricted to eligible project costs. Construction bids require liquidity before audit receipts arrive. The branch preserves that timing and discloses the failed-bid effect. Newly adopted opposition appointments affect new decrees only. Existing cabinet records are preserved.
