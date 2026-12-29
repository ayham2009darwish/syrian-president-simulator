# Civil payroll
A raise changes the monthly wage once. The consent checkbox is required for subsequent increases. Resetting the raise to zero revokes it. A saved draft without explicit consent cannot authorize recurring raises. The next-period estimate holds headcount fixed. Currency conversion shows the projected market rate, not CPI-adjusted purchasing power.
Round the monthly amount to the nearest SYP before multiplying by paid positions and six months. For a 120 percent raise on 4,050 the new monthly amount is 8,910, then 19,602 only on renewal. Run `node --import tsx scripts/test-payroll.ts` and `npm run test:ui-store`.

## Appropriations under rules 2.1

The game tests the requested six-month payroll against 10% of the previous real annual output, converted at the settlement rate capped at 300 SYP/USD. The opening proxy is $21.4 billion. The absolute ceiling is 3 trillion SYP. An opening overdraft reduces this ceiling by its share of converted annual output, up to a 50% cut. These are scenario limits, not statutory payroll rules.

If the full increase exceeds the ceiling, the monthly salary stays unchanged and no wage relief is granted. A recurring request will be tested again at the next close. Existing wages are never cut by the test. The next estimate holds the projected payroll count fixed. Only the cost above the CPI-indexed base wage is excluded from government output, while all disbursed pay remains on the treasury ledger.
