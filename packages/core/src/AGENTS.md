# packages/core/src

`index.ts` (2,442 lines) is the rules engine and the package entry. It re-exports the other
modules, so consumers import everything from `@qhe/core`. Each module has a colocated `*.test.ts`.

## index.ts sections (search by name)

Types (`GameState`, `PlayerState`, `RoundState`, `SidePot`); table planning (`planLobbyTableGroups`,
`computeOptimalTableCount`); game setup (`createEmptyGame`, `addPlayer`, `removePlayer`); dealing; betting
(`placeBet`, `playerCheck`, `playerCall`, `playerRaise`, `playerAllIn`, `foldPlayer`, `adminCloseBetting`); side pots
(`buildSidePotSettlement`, `livePotLayers`, `payoutHandWithSidePots`); answer composition; trivia winners and points;
`endRound`.

## Other modules

| Module | Concern |
| --- | --- |
| `answerReveal`, `winnerScreens` | What is shown at reveal and who wins |
| `balancedSeats`, `venueCondense`, `venueConstants`, `venuePace` | Seating balance, table condensing, venue limits and pacing |
| `blindCall`, `streetPlan`, `holeDeal` | Blind schedule, street plan, hole-card dealing |
| `ghostHost` | Points-only "ghost" players who follow a chip-holding host (`assignGhostHosts`, `pickLateEntryHost`, `seatGhostsBesideHosts`) |
| `reDeal` | Weighted re-deal after every 5th question (`planReDeal`, `seatReentry`) |
| `scoresWatch`, `publicSeatNames` | Leaderboard watch, public seat naming |
| `mosaicPreviewCount`, `playerPhasePreview`, `displayPreviewFixture` | Preview and fixture data for display and host previews |
| `starterQuestionSet` | Built-in sample questions (re-exported as `SAMPLE_QUESTIONS`) |

## Rules

- Keep it pure: no `Date.now()`, `Math.random()`, network or file access. Take them as parameters.
- The card count is locked: 2 private cards per player, 5 on the board.
- `index.ts` is very large. New concerns go in a new module that `index.ts` re-exports, not into `index.ts`.
- Add or change a rule test-first, and add the test beside the module.
