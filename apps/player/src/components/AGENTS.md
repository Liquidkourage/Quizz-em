# apps/player/src/components

React components for the phone UI. Each is presentational: it gets props, and the decisions come from
[../playerModel](../playerModel/AGENTS.md).

| Group | Examples |
| --- | --- |
| Join and waiting | `JoinScreen`, `LobbyWaitingScreen` |
| Table | `TableFeltView`, `PhaseBanner` |
| Betting | `BettingActions`, `BettingMobileDock`, `WageringActionButtons` |
| Answering | `AnswerComposer` |
| End of show | `PlayerEndgameScreen` |

Many more small modals and notices live here; list the directory for the full set. Confirmed player screens and
controls are frozen unless the user asks (`player-controls-frozen`), and layout changes must stay surgical
(`player-layout-surgical`) and work from 320px (`player-responsive`).

Component tests sit beside the component as `*.test.tsx`.
