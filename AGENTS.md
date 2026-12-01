# Quizz'em: architecture and map

Real-time trivia and Texas Hold'em hybrid. Each player holds 2 private numeric cards (0 to 9) and 5 public cards are
dealt. Players build a number from digit picks, and the answer closest to the trivia answer wins the pot. Numeric
proximity decides a showdown, not poker hand rank. The show flow (phases, wagering waves, timers, host actions) is
defined in [docs/round-machine.md](docs/round-machine.md). That document is the contract; read it before changing flow.

## How to use these files

Every directory has an `AGENTS.md` (and a `CLAUDE.md` that only contains `@AGENTS.md`). Read this file, then only the
`AGENTS.md` of the directory you are working in. Do not read sibling directories "for context"; each file says what
it depends on. Where a directory has no file, its parent describes it (asset-only folders; `.cursor/rules` and
`.cursor/skills`, which are covered by [.cursor/AGENTS.md](.cursor/AGENTS.md)).

## Architecture

```text
apps/host    (host control desk)  ─┐
apps/player  (phone)              ─┼─ Socket.IO ─ apps/server (Express) ─ pure rules from @qhe/core
apps/display (TV / wall)          ─┘                  │
                                                      ├─ Postgres (DATABASE_URL): question libraries, table snapshots
                                                      └─ small settings files in the data dir (QHE_DATA_DIR)
```

- One repo, npm workspaces: `apps/*` are deployable programs, `packages/*` are shared libraries.
- The server also serves the three built web apps on one port (`PORT`, default 7777): `/host`, `/player`, `/display`.
  Health checks are `/health` and `/health/details`. Railway builds and runs it (`railway.toml`, `scripts/railway-build.sh`).
- `@qhe/core` is the rules engine: pure functions and the shared types (`GameState`, `PlayerState`, `RoundState`). No
  dependencies. `@qhe/net` is the wire contract (event, action and payload types) plus the browser Socket.IO helpers.
  `@qhe/ui` is shared React visuals (cards, chips, table seats).
- **Layering (a convention today; nothing enforces it yet):** `core` has no internal dependencies; `net` depends on
  `core`; `ui` depends on nothing internal; `apps/server` uses `core` and `net`; `host`, `player` and `display` use
  `core`, `net` and `ui`. Apps never import each other, the server never imports app or `ui` code, and nobody imports
  deep paths such as `@qhe/core/src/...`. Use the package entry.
- The three web apps are presentation only. Rules decisions belong in `@qhe/core`; timers, broadcasting and persistence
  belong in `apps/server`.

## Runtime model

- A **venue** is the room code players type. A **table** is a numbered felt inside a venue. The server keeps every
  table in memory: `rooms: Map<sessionKey, GameState>` in [apps/server/src/game-ops.ts](apps/server/src/game-ops.ts),
  with `sessionKey = VENUE:TABLE`. The waiting room is `VENUE:LOBBY`; the host assigns lobby players to numbered tables.
- A client connects and sends `hello` (role `host`, `player` or `display`, room code, table id, a stable `playerId`),
  then sends `action` events shaped `{ type, payload }`. The server applies a `@qhe/core` function, stores the new
  state, and broadcasts `state` plus venue and display snapshots.
- A restart empties memory. Tables are saved to Postgres about every 5 seconds when something changed, and restored
  frozen on boot. See [docs/host-runbook.md](docs/host-runbook.md) for what is and is not recovered.
- Persistence: Postgres through `DATABASE_URL` (libraries, table snapshots); a SQLite file as the library fallback;
  JSON settings files in the server data dir (`QHE_DATA_DIR`, default `apps/server/data`). All variables:
  [docs/environment.md](docs/environment.md).

## Commands (run from the repo root)

| Command | What it does |
| --- | --- |
| `npm run dev` | server plus host, player and display dev servers together |
| `npm run build:packages` | build `core`, `net`, `ui` to `dist`. Run it after changing a package if another workspace seems to see stale exports |
| `npm run build` | packages, then every app |
| `npm run typecheck` | builds packages, then type-checks every workspace |
| `npm run lint` | ESLint for host, player and display |
| `npm run test:all` | every workspace's Vitest tests in one run (`npm test` runs core only) |
| `npm run gate:complexity`, `gate:dry`, `gate:mutate` | report-only quality gates, see [docs/ub-mode.md](docs/ub-mode.md) |

The README's port list is out of date; use the package scripts and each app's `vite.config.ts`.
CI ([.github/workflows](.github/workflows/AGENTS.md)) runs typecheck, lint, tests and build on every pull request.
Do not push a change that fails them.

## Standing rules

Agent rules live in `.cursor/rules` (see [.cursor/AGENTS.md](.cursor/AGENTS.md)) and apply to every tool, not only
Cursor. The ones that matter most:

- The card count is locked: 2 private cards per player and a 5-card board.
- Several public-display screens and the confirmed player screens are frozen. Do not change them unless the user asks.
- Public display UIs are read-only (no controls on the TV). Player UIs must work from a 320px-wide viewport up.
- Follow ub-mode: test first, smallest edit, small verified commits ([docs/ub-mode.md](docs/ub-mode.md)).

## Where things live

| Path | Contents |
| --- | --- |
| [apps/](apps/AGENTS.md) | the four deployable programs: server, host, player, display |
| [packages/](packages/AGENTS.md) | shared libraries: core (rules), net (wire contract), ui (visuals) |
| [docs/](docs/AGENTS.md) | the show-flow contract, runbooks, environment variables |
| [scripts/](scripts/AGENTS.md) | operational, rehearsal and asset scripts |
| [data/](data/AGENTS.md) | question packs (CSV) for the host's import |
| [.github/](.github/AGENTS.md) | CI |
| [.cursor/](.cursor/AGENTS.md) | standing rules and the ub-mode skill |

Root files: `package.json` (workspaces and scripts), `tsconfig.base.json` (shared compiler options and `@qhe/*` path
aliases), `vitest.config.ts` (runs every workspace's tests as projects), `eslint.gates.config.js` (complexity gate),
`.jscpd.json` (duplication gate), `stryker.config.json` (mutation testing, defaults to `packages/core`), `railway.toml`
(deploy and health check), `.nvmrc` (Node 20). `8-players-current-style-sample.html` is a static layout sample, not
part of the build.
