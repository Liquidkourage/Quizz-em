# docs

Operating and design documents. Read only the one you need.

| File | Read when |
| --- | --- |
| `round-machine.md` | Changing show flow. **Authoritative contract** for phases, wagering waves, timers and host actions |
| `environment.md` | Setting or adding server environment variables (`HOST_SECRET`, `DATABASE_URL`, `ALLOWED_ORIGINS`, `ENFORCE_CORS_ALLOWLIST`, `SNAPSHOT_MAX_AGE_HOURS`, `QHE_DATA_DIR`, ...) |
| `host-runbook.md` | Running a live night, and what to do when something breaks |
| `railway-volume.md` | Attaching the volume so settings survive restarts |
| `restart-rehearsal.md` | Rehearsing a server restart before an event |
| `decomposition-plan.md` | Continuing the split of the very large files: goals, seams, order, rollback approach, branch state |
| `ub-mode.md` | How the test-first, smallest-edit discipline and quality gates apply to this repo |
| `venue-seating-balancing-and-breaks.md` (+ `.pdf`) | How tables are balanced, condensed and rested |
| `8-players-layout.md` | Sketch of the public 8-player table layout |

When behavior changes, update the matching document in the same change. Docs that describe a running server
(`environment.md`, `host-runbook.md`) must match the code.
