# Campaign migration and recovery

## Opening a campaign

The active localStorage key is `president_campaign_v2`, schema 2, rules version 2.1. If absent, the loader reads the legacy keys `president_game_state_v1` and `syria_president_draft_v1`. It upgrades a separate decoded copy. The original keys are never removed or overwritten. A new copy receives the expanded rules by default.

Before updating an active 2.0 save, the game validates its event queue and financial checkpoint, stores the original in a recovery key and uses the saved turn as the origin of the new replay log. A backup failure blocks the replacement. The original can be downloaded from the archive. Existing named slots stay intact. The [recovery report](audit/REMEDIATION_RECOVERY.md) covers conflicts, quota and session-only recovery.

Migration keeps the earned salary and actual payroll count. It clears an unconfirmed repeated raise and stale one-time intents. Repairs are inferred only for unambiguous completed legacy projects. The national electricity indicator is reconciled with the saved map. Pending event IDs preserve order and use the current definitions. Older scores remain in their edition. Historical observations start at the next close. Missing prior decisions cannot be reconstructed.

## Storage and recovery

The active checkpoint includes the initial state, current state, draft, ordered actions and key balances. A microtask writes after synchronous game and draft updates. Named snapshots use the add-only IndexedDB database `president-archive`, store `slots`. Manual files use JSON. Browser storage is origin-specific and subject to quota and user clearing.

An unreadable checkpoint or unknown version raises a warning and disables writes to that checkpoint. Preserve a copy of the raw data before recovery. An explicit restore backs up an unreadable active checkpoint using the suffix `_recovery_` plus timestamp. Imports are bounded to eight million characters and validated, including asset identifiers, regional data, histories and pending card IDs. Do not treat imported files as authenticated.

Replay starts from a detached copy, checks turn, reserves, treasury, trust, power and pending event order and stops at divergence. A forked timeline gets a fresh run identifier and a fresh draft. Ironman forces autosave and prevents manual branching or saving during active play. Replay is tied to the rules version. Changes to event order, PRNG consumption or economic rules require a compatibility review and a version boundary before a public release.

Run the campaign migration and full campaign invariant checks in `npm run test:regressions`. The browser suite verifies that a resolved event remains settled across reload and checks cancellation and confirmation of restart.
