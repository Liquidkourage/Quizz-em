# apps/server/src

Server source. Two layers: `game-ops.ts` is the state-and-orchestration core, and everything else is either a
transport adapter (`handlers/`, `index.ts`) or one focused concern in its own module.

## Entry and core

| File | Role |
| --- | --- |
| `index.ts` (837 lines) | Express app, CORS, `/health` and `/health/details`, `/test-cards`, static serving of `/host` `/player` `/display`, Socket.IO setup, boot and restore. Exports `serverReady` for tests |
| `game-ops.ts` (3,879 lines) | The in-memory `rooms` map and every operation on it: session keys, venue phase gating, orchestration, display pairing, host library, turn clocks, virtual-player drain, condense, emitters, snapshot restore. **Very large; read only the section you need (search by function name)** |
| `handlers/` | Socket event handlers. See [handlers/AGENTS.md](handlers/AGENTS.md) |

## Venue modules (one concern each, prefix `venue-`)

`venue-answer-window-settings`, `venue-blind-settings`, `venue-shuffle-settings`: host-tunable settings (persisted as
JSON in the data dir). `venue-condense`, `venue-endgame`, `venue-hard-reset`, `venue-playhead`, `venue-scores-watch`,
`venue-wagering-orchestration`: show-flow steps. `venue-host-log` is the host-facing event log.
`venue-library-db` and `venue-library-persist` store question libraries (Postgres, SQLite fallback).

## Support modules

| Group | Files |
| --- | --- |
| Snapshots | `room-snapshot` (shape), `room-snapshot-store` (Postgres), `room-snapshot-saver` (debounced save) |
| Clients and views | `audience-view`, `display-roster`, `own-seat`, `player-public-scores`, `player-socket-registry`, `cards-viewer` |
| Auth and network | `host-auth` (`HOST_SECRET`), `cors-origins` (`ALLOWED_ORIGINS`) |
| Process | `graceful-shutdown`, `process-guards`, `health`, `data-dir` (`resolveDataDir`, `dataFile`) |
| Show helpers | `late-entry`, `re-deal`, `virtual-players`, `rehearsal-fast-forward` |

## Rules

- Rules decisions belong in `@qhe/core`. Here you schedule, broadcast, persist and gate.
- Every socket handler runs inside `guarded()` so one bad event cannot crash the process.
- New persisted settings use `dataFile()` from `data-dir.ts`, never a hard-coded path.
- Tests are colocated as `*.test.ts`. `integration/` and `test-utils/` have their own files.
