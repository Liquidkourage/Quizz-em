# apps/player/src/playerModel

Pure TypeScript logic for the player app: no React, no sockets, no timers. Fully unit tested; add a test with every
change.

Modules cover betting (`bettingModel`, `preAction`, `raiseToDraft`, `seatBettingStatus`), answering
(`answerComposition`), and results (`tableResults`, `handSummary`, `playerEndgame`), among others. List the directory
for the full set (about 18 modules).

Rules decisions stay in `@qhe/core`; this folder only decides what the phone shows and which controls are enabled,
mirroring what the server will accept.
