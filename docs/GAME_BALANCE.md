# Gameplay balance

See [the edition 3 retest](audit/REMEDIATION_CORE.md) for updated policies and outcomes. The cohorts below used the previous scoring targets and the earlier reference policy.

## What the edition 2 tests measured

The historical reference used 1,000 normal campaigns with the policy and survival event picker in `scripts/endings-legal-play.ts`. The expanded edition used the same policy and seed numbers. Each engine draws its own eligible events. Equal seeds do not force identical crises.

| Engine and input seeds | Phoenix | Hollowed | Crisis collapse | Mean score of survivors |
|---|---:|---:|---:|---:|
| Original 1–1,000 | 916 | 14 | 70 | 91.36 |
| Expanded 1–1,000 | 989 | 3 | 8 | 94.40 |

Both runs had zero validator violations. The scoring editions differ, so the numerical score change cannot establish better performance. More importantly the reference bot now wins almost every run. The default game needs further testing with human players before any claim of improved difficulty. The 50-seed ending suite retained its 35-win threshold and rose from 46 to 48 wins. Three named fixture seeds changed when the deck expanded. The original decision policies and ending predicates on those routes were retained.

## Policy experiment

Run `npm run test:balance -- 100 101` for the held-out comparison. Each of fifteen policies starts from the same 100 normal seeds, 101–200. First argument is the sample size per policy, second is the first seed. Standard output includes the outcome histogram, best seeds and all summary fields. The harness stops on unexpected errors. A rejected bundle sheds optional commitments before execution. See `replans` in the output. This makes some profiles less distinct under tight budgets.

The initial calibration on 1,500 campaigns with seeds 1–100 took 128.52 s. At a 92-point benchmark the fiscal policy achieved 100 in all 99 completed terms. The final model uses a 94.9 benchmark and updated demographic accounting. The 1,500 validation campaigns took 119.51 s and used no illegal directives. These wall times came from a shared Linux environment. The cohorts differ in seed range and demographic rules, so their differences cannot be attributed to the benchmark alone.

In the held-out cohort 1,322 presidencies survived all 40 periods and 1,118 earned Phoenix. No perfect score was observed. For a separate, deliberately selected case, the edition 2 version of `scripts/test-service-route.ts` used seed 34. It combined staggered raises, moderate taxes and investment in underserved provinces. With 12 assets, 24 hours of final supply and 95.094 weighted points it earned 100 with no directive violations. This establishes reachability only.

### Outcomes per 100 starts

Mean, median and population standard deviation describe final scores for completed terms only. The last column also counts failed runs at zero. The game itself grants no final score to collapsed campaigns.

| Policy | Completed | Phoenix | Mean | Median | SD | Failure-adjusted mean |
|---|---:|---:|---:|---:|---:|---:|
| fiscal | 99 | 99 | 98.64 | 99 | 0.54 | 97.65 |
| growth | 99 | 99 | 94.27 | 94 | 0.55 | 93.33 |
| industry | 98 | 98 | 94.01 | 94 | 0.74 | 92.13 |
| farming | 99 | 98 | 94.38 | 94 | 0.58 | 93.44 |
| high-spend | 100 | 100 | 92.26 | 92 | 0.77 | 92.26 |
| austerity | 0 | 0 | — | — | — | 0 |
| infrastructure | 100 | 100 | 93.50 | 93 | 0.82 | 93.50 |
| borrowing | 98 | 0 | 92.44 | 92 | 0.59 | 90.59 |
| debt-free-policy | 98 | 98 | 94.44 | 94 | 0.59 | 92.55 |
| welfare | 100 | 100 | 94.64 | 95 | 0.57 | 94.64 |
| regional | 99 | 98 | 94.03 | 94 | 0.69 | 93.09 |
| independence | 98 | 98 | 94.46 | 95 | 0.67 | 92.57 |
| score | 96 | 96 | 94.81 | 95 | 0.49 | 91.02 |
| random | 43 | 34 | 91.49 | 92 | 1.81 | 39.34 |
| neglect | 95 | 0 | 67.05 | 67 | 0.70 | 63.70 |

### Services and finances

The first three indicators average half-year observations within each campaign. Remaining indicators use the final observed period, including early exits. The poverty gap is the highest minus lowest provincial rate in percentage points. Stability is 100 minus the national unrest index. Output is annualized real GDP, debt includes oil claims and overdraft converted at the parallel rate. Monetary columns are billions of game USD. A high GDP estimate can reflect unusually high operating expenditure.

| Policy | Power h | Jobs % | Poverty % | Poverty gap | Recovery % | Stability | GDP | Debt | Reserves |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| fiscal | 20.51 | 90.98 | 37.02 | 2.12 | 77.49 | 91.71 | 50.31 | 6.47 | 2.03 |
| growth | 20.32 | 94.59 | 27.77 | 1.91 | 78.66 | 93.64 | 80.83 | 191.50 | 1.41 |
| industry | 20.21 | 94.42 | 28.13 | 2.02 | 79.37 | 92.84 | 81.94 | 161.02 | 1.22 |
| farming | 20.36 | 93.66 | 29.20 | 1.94 | 78.47 | 94.07 | 63.45 | 151.18 | 1.59 |
| high-spend | 22.22 | 95.36 | 26.14 | 1.98 | 77.25 | 94.88 | 116.46 | 435.17 | 0.33 |
| austerity | 6.05 | 69.60 | 67.30 | 8.00 | 61.07 | 17 | 21.45 | 6.67 | 0.52 |
| infrastructure | 21.47 | 94.80 | 27.57 | 1.73 | 80.06 | 94.89 | 88.12 | 147.43 | 0.52 |
| borrowing | 20.28 | 92.27 | 30.83 | 1.96 | 78.88 | 93.19 | 67.58 | 158.62 | 1.59 |
| debt-free-policy | 20.29 | 91.61 | 31.79 | 2.11 | 77.34 | 92.62 | 61.54 | 125.61 | 1.77 |
| welfare | 20.34 | 93.29 | 29.66 | 1.77 | 79.33 | 94.93 | 59.19 | 152.34 | 1.37 |
| regional | 20.11 | 92.90 | 30.40 | 1.40 | 85.03 | 93.76 | 69.27 | 147.85 | 0.82 |
| independence | 20.29 | 94.05 | 28.50 | 2.22 | 79.17 | 92.42 | 80.04 | 169.79 | 2.28 |
| score | 20.08 | 93.38 | 29.64 | 2.06 | 78.36 | 91.84 | 76.13 | 149.65 | 1.41 |
| random | 15.71 | 84.46 | 42.96 | 6.82 | 68.22 | 42.80 | 51.13 | 218.08 | 1.15 |
| neglect | 3.58 | 74.61 | 54.50 | 4.07 | 64.84 | 87.17 | 21.27 | 71.67 | 3.63 |

### Endings and failures

| Outcome | Campaigns |
|---|---:|
| sovereign_phoenix | 1118 |
| URBAN_INSURRECTION | 144 |
| mortgaged_enclave | 98 |
| ecological_dust_bowl | 95 |
| CRISIS_DEFAULT_COLLAPSE | 34 |
| hollowed_republic | 10 |
| garrison_bastion | 1 |

## Interpretation

The fiscal route has the highest conditional mean. Its weaker employment and higher poverty relative to welfare deserve further review. Deliberate service neglect accumulated larger reserves but produced roughly 3.6 hours of supply and no Phoenix endings. The aggressive austerity policy failed every time. These counterexamples argue against maximizing reserves alone.

Strategies are controlled variants of a common policy. Random play samples a subset of levers and affordable events. The no-new-debt profile excludes new financing requests in the draft but cannot erase inherited debt or every event liability. The borrowing strategy often revises an unaffordable initial combination. There is no claim of global optimality. Measure difficulty modes separately, vary the event picker and compare strategies that target local welfare under the same spending envelope before adopting a permanent benchmark.
