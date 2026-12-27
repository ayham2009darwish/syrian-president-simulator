# Technical audit

Read the [reference conditions](BASELINE.md) before comparing outcomes. This audit covers the main campaign, associated persistence, record keeping and interface paths. The two shorter experiences retain their own rules.

## Reproducible defects

| Reproduction on reference | Cause and correction | Regression |
|---|---|---|
| Execute Aleppo's 800 million USD repair. Damage stays at 30.86 billion | A service increment bypassed the asset ledger. A single quote now deducts physical repair to 30.06 billion and limits double booking | test-provincial-capital |
| Subsidize a project with excess earmarked funds | An entire restricted grant counted as liquid collateral. The quote limits it to the USD invoice | test-provincial-capital |
| Allocate clearance in Homs and compare the helper with a committed turn | Duplicate calculations left service at 50% instead of 52.4%. One quote now prices up to eight remaining points after prior work | test-demining-and-power |
| Use vouchers after full southern agreement | The improvement ceiling overwrote a higher balance. Integration now stays at 100 unless an explicit loss applies | test-southern-theater |
| Increase an odd wage by 5% | Per-worker rounding differed from aggregate payroll. The monthly rounded wage now drives both the ledger and the stored salary | test-payroll |
| Submit unaffordable loan IDs at zero political capital | The old audit counted requested inflows even when the approval phase rejected them. Only accepted contracts can settle | test-financing |
| Resolve the same cement option twice | An already consumed event could charge another 50 million USD. Resolution checks the terminal flag | test-financing |
| Overdraw the treasury without issuing money | The warning promised automatic printing. Overdraft and chosen issuance are distinct entries and the UI discloses interest | test-journal |
| Compare the national electricity indicator with the map | Local hours and aggregate supply had different sources. The aggregate now weights service by residents after migration | test-demining-and-power |

## Design decisions needing review

The old wage slider persisted. A 120% rise turned 4,050 into 8,910, then 19,602 if left in place. A raise now expires after one close unless explicitly repeated. Staffing audits exhaust a finite pool. The historic southern outcome needs two qualifying closes. These are policy choices. They should be reviewed independently of numeric fixes.

The original event magnitude heuristic made a value of one ambiguous. The audit did not identify an existing authored one-point card that was being read as 100%. Explicit fields protect future additions while preserving converted effects. The old competence path affected unrelated ministries. The expanded deck names responsible ministries and uses diminishing gains.

Excessive monetary growth, overdraft interest and extreme compounding can produce very large scales. Cash-flow reconciliation alone does not establish a realistic equilibrium. A cautious fiscal strategy still leads the held-out comparison. See [model limits](../KNOWN_LIMITATIONS.md).

## Architecture and performance

The signed budget and decision preview share a transition. A second speculative replay only runs when a player opens an individual comparison. Immutable campaign decisions are stored separately from projected state. The long projection moved to a module worker. The main bundle remains large. Repeated deep cloning and synchronous autosave are continuing costs. A future split should first measure browser loading and backup behavior.

See [control flow](../ARCHITECTURE.md), [performance](../PERFORMANCE.md) and [the implementation roadmap](IMPLEMENTATION_ROADMAP.md).
