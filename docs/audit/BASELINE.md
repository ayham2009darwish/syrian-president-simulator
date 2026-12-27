# Upstream reference

The upstream and fork master revisions observed at checkout were both `0a1aa236e88806e9a714767f59ba44ae821cd7a3`. This is also the supplied reference revision. No intervening changes were present in that comparison. The MIT license and original attribution remain in the tree. The repository has an existing deployment workflow. The audit found no separate contribution guide or pull request template.

## Reproduction

An isolated checkout used Node 24.22.3 and npm 11.19.1. The declared lockfile installed with `npm ci`. Type checking passed with a deprecated TypeScript baseUrl warning. Vite 8.3.0 produced a working production build with the large-chunk advisory. The main bundle measured 878.00 kB, 231.67 kB gzipped. The engine, extras and simulation suites passed. All thirteen ending fixtures passed, and the reference Phoenix policy achieved 46 wins in the 50 fixed seeds.

The original UI command stopped at the header assertion on three attempts. A separate Chromium inspection showed a working header. Subsequent instrumented tests observed mounting after about 4.1 seconds, later than the old 1.2 second initial sleep. See [testing notes](../TESTING.md). The original nine-script UI suite cannot be counted as passing on this baseline.

## Starting accounts

The first half of 2027 opens a forty-period term. There are fourteen governorates, 42 billion SYP in treasury, 320 million USD in reserve, 185 billion SYP of M2 and 6.1 billion USD of recognized debt. The oil credit ledger holds another 7 billion USD. The official and parallel rates are 135 and 162 SYP/USD. The starting monthly wage is 4,050 SYP for 1.4 million positions. National power in the baseline is 3.5 hours while population weighting the opening map gives approximately 6.44 hours.

## Independent controlled reconstruction

Reproduction of the supplied historical scenarios on the reference revision matched the 240 half-year rows and 84 final provincial rows. The inputs replay a reconstructed sequence, including specific crisis choices. The original materials are kept outside the production tree.

| Fixed sequence | Score, edition 1 | Recovery | Mean daily supply |
|---|---:|---:|---:|
| Original | 94 | 77.68% | 22.66 h |
| Change southern policy | 94 | 77.68% | 22.66 h |
| Extra clearance | 94 | 77.68% | 22.66 h |
| Additional local grid | 94 | 78.75% | 22.66 h |
| Public services | 95 | 79.61% | 22.66 h |
| Maximize score | 97 | 86.04% | 17.67 h |

In the last two rows the legacy score rose by two while average daily service fell almost five hours. That observation motivated direct service scoring. The six scripted routes do not estimate random-seed odds. The expanded deck changes which events can occur, so comparisons on the new version use the same policy and seed ranges with each engine drawing its own cards.

## Seeded reference

With seeds 1 through 1,000, `runLegalGame`, `phoenixPolicy` and the Phoenix survival picker produced 916 sovereign Phoenix endings, 14 hollowed republics and 70 crisis collapses. No directive violations were detected. Mean score among survivors was 91.36 on edition 1. See [matched results and policy comparisons](../GAME_BALANCE.md).
