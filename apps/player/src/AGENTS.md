# apps/player/src

`main.tsx` boots `App.tsx`, which chooses the screen from server state.

| Path | Contents |
| --- | --- |
| [components/](components/AGENTS.md) | Screens, modals and betting UI |
| [hooks/](hooks/AGENTS.md) | Small React hooks over player state |
| [playerModel/](playerModel/AGENTS.md) | Pure logic with no React |
| `playerJoinName`, `playerJoinSubmit`, `playerUrlParams` | Join form: name rules, submit, `?room=` style URL parameters |
| `playerResume` | Rejoin after a refresh, using the stored `playerId` |
| `playerPhaseFixture` | Fixtures for previewing phases without a server |
| `serverClock` | Copy of the clock helper shared with host and display |

Rule of thumb: derive what to show in `playerModel/`, render it in `components/`, and keep `App.tsx` as wiring.
Tests are colocated `*.test.ts(x)`.
