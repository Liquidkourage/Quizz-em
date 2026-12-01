# Decomposition plan

Status: planning. Written 2026-11-30 so a new session can continue without the earlier conversation.

## Goal and rules

- **Goal:** cut the context an agent must read to change one thing. Split the very large files by concern so each
  piece fits in one read. The per-folder `AGENTS.md` files are the other half of this.
- **Method:** pure moves. Move code unchanged into new files; the old file re-exports them (`export * from`), so no
  importer changes and existing tests pass untouched. No new dependencies.
- **Rollback:** every split must be undoable at once by the host, without a deploy, and not only by `git revert`.
  See "Switching between layouts" below.
- **Constraints:** the live event is over, so server, core and apps are all fair game. PR size is unrestricted. The
  frozen display and player screens (see `.cursor/rules`) may be moved only if their output is identical.
- **Owner preference:** the minimal correct solution first; push back on complexity before adding it.

## Largest files (line counts on master at 2201fe5)

| File | Lines |
| --- | --- |
| `apps/display/src/VenueEightTablesPreview.tsx` | 3,911 |
| `apps/host/src/hostDeskLayout.tsx` | 3,478 |
| `apps/server/src/game-ops.ts` | 3,063 (154 exports) |
| `packages/core/src/index.ts` | 2,144 |
| `apps/display/src/App.tsx` | 2,125 |
| `apps/host/src/App.tsx` | 1,214 |
| `apps/host/src/HostQuestionsPanel.tsx` | 960 |
| `packages/net/src/client.ts` | 916 |
| `apps/player/src/App.tsx` | 882 |
| `apps/server/src/handlers/show-actions.ts` | 832 |

Aim to stop at about 800 lines per file. Re-measure before starting; the sizes drift.

## Proposed seams (by function name; line numbers drift)

**`packages/core/src/index.ts`** (pure, well tested; easiest):
`types` (GamePhase through PointsStanding), `tablePlanning` (`planLobbyTableGroups`, `computeOptimalTableCount`),
`answerComposition` (`composeNumericAnswers...` to `bestHandDistanceToAnswer`), `players` (create, add, remove,
release), `dealing` (`dealHoleCards`, `openBettingRound1`, `dealCommunityCards`), `betting` (`placeBet` to
`foldPlayer`), `sidePots` (settlement, live layers, pot display helpers), `payout` (trivia winners, payouts),
`rounds` (points standings, `endRound`).

**`packages/net/src/client.ts`:** split by action family (betting, show, library, display).

**`apps/server/src/game-ops.ts`** (highest payoff, riskiest): it holds module-level state (`rooms`, `io`, about a
dozen timer maps). First extract a `venue-state.ts` that holds only the maps and the session-key helpers, so the other
seams can split off without import cycles: display pairing and rosters, host library and playhead, turn clocks and
nudges, phase gating and lockstep, snapshot emitters, restore, the CPU virtual-player drain.

**`apps/server/src/handlers/show-actions.ts`:** split by action group.

**Apps:** `VenueEightTablesPreview.tsx` and `hostDeskLayout.tsx` look like one component per layout variant. Read them
before choosing cut points. Display `App.tsx` probably splits by screen.

## Order

1. Core (nine splits; can be one PR).
2. `net/client.ts`.
3. `venue-state.ts`, then the `game-ops.ts` seams, one PR per concern.
4. `show-actions.ts`.
5. Host, player and display apps.

## Switching between layouts

The owner wants any change to be reversible at runtime by the host. What is feasible:

- **Stateless code can run side by side:** `@qhe/core` functions, `@qhe/net` helpers, shared UI components.
- **Code with module-level state cannot:** `game-ops.ts` and the handlers share `rooms`, `io` and the timers. A second
  copy would have its own empty maps. These splits are undone with `git revert`, and this is said in the PR.
- **How:** when a split touches behavior or risk, keep the original file as a frozen `legacy/` copy for a bake-in
  period, branch on a feature flag, and add a differential test that runs the same inputs through both and fails on
  any difference. Delete the legacy copy when the flag is retired.
- The flag system (registry, per-venue store, Labs panel, safe mode) is documented in `docs/feature-flags.md` (on branch
  `feat/feature-flags`, not yet merged). Flags change at the next hand, never mid-hand.

## Open decisions

- Should `serverClock.ts` (copied into host, player and display) move into a package as part of this?
- Should splits of the frozen display screens be proven with a before-and-after render check? It needs a running dev
  server.

## State of the work (2026-11-30)

| Branch | What | State |
| --- | --- | --- |
| `docs/agents-context-files` | `AGENTS.md` and `CLAUDE.md` in 31 folders | committed, not pushed |
| `chore/eslint-layering` | report-only ESLint layering rules in `eslint.gates.config.js` | committed, not pushed |
| `feat/feature-flags` | flag registry, server store, host Labs panel, `docs/feature-flags.md` | written, **untested and uncommitted**; run `npm run typecheck && npm run lint && npm run test:all && npm run build` |
| `integration-safety-net` | tests and crash safety | merged into master |

## Working notes

- CI `check` is not a required status check; it warns. Still fix a red `check` before pushing.
- Commit messages and PR text never mention the assistant.
- npm could not reach the registry from the cloud workspace or the device sandbox, so tests must be run on the
  owner's machine. Do not commit changes that have not been run.
- The Claude GitHub App is not installed on the repo, so branches are pushed by the owner.
- Git in the connected folder needs deletion permission to clear its own lock files.
