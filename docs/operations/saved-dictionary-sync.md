# Saved Dictionary targets

iOS and web use the existing owner-only atlas_workspace_state collection.
No schema migration is required. Each completed edit writes one immutable
record under a saved-target-op: key, scoped by the Atlas account record ID.
Atlas does not publish object choices to analytics. Guest lists stay on-device.

Each record carries the stable catalog ID in its key and the requested saved
state as a boolean. A removal is a false record; it does not delete a prior
record. Clients pick the latest timestamp per target and use the full key as
a deterministic tie-break. Pending edits keep their original timestamps and
identities across retries. Legacy on-device account saves are imported with
early timestamps, so they cannot undo a previously synced removal. Web refreshes
on focus, reconnect, and while open; iOS refreshes at launch/resume and while
active. Separate account and guest caches are never merged by this feature.

This is a low-volume operation log, so no server compaction is introduced.
If volume warrants compaction later, retain at least the winning operation
per target, including removals, before dropping old records.

Release verification: use the same test Atlas account on two independent
devices (including a physical iPhone before declaring iOS verified). Save
and remove a target from each side; take one device offline, edit, reconnect,
and repeat. Switch to another test account and to guest mode to confirm neither
can see the first account's list. Do not use production data for fixture tests.
