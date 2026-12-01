# apps/server

Express + Socket.IO game server (`@qhe/server`). It holds every table in memory, runs timers, applies actions using
`@qhe/core`, broadcasts state, and persists snapshots and question libraries. It also serves the built host, player
and display apps (`/host`, `/player`, `/display`) and the health endpoints.

- `src/`: all source. See [src/AGENTS.md](src/AGENTS.md).
- `data/` (created at runtime, git-ignored): default runtime data directory (JSON settings, SQLite fallback). It is
  state, not source. Production sets `QHE_DATA_DIR` to a mounted volume. See [docs/railway-volume.md](../../docs/railway-volume.md).
- Config: `package.json` (build is `tsup src/index.ts --format esm`, with `better-sqlite3` and `pg` kept external),
  `tsconfig.json`, `vitest.config.ts` (node environment; aliases `@qhe/core` and `@qhe/net` to source).

Run: `npm run dev -w apps/server` (watch) or `npm start` from the root after `npm run build`. Environment
variables: [docs/environment.md](../../docs/environment.md). Depends on `@qhe/core` and `@qhe/net` only.
