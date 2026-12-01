# apps/server/src/handlers

Socket.IO event handlers. They translate client events into calls on `../game-ops.ts` and `@qhe/core`.

| File | Role |
| --- | --- |
| `register.ts` | Registers `hello`, `action` and `disconnect` on each socket, each wrapped by `guarded()` |
| `guarded-handler.ts` | Catches handler errors so a bad event is logged and cannot crash the server |
| `hello.ts` | Joins a socket to a room, assigns role and `playerId`, handles reconnect and late join |
| `dispatch-action.ts` | Routes an `action` to the first handler module that claims its `type`, then advances virtual players and commits the table advance |
| `display-actions.ts` | Display transport and pairing actions |
| `library-actions.ts` | Host question-library actions (import, select, edit) |
| `wagering-actions.ts` | Bets, folds and wagering waves |
| `show-actions.ts` | Show flow: start, next question, reveal, blinds, host overrides. The largest handler |
| `disconnect.ts` | Disconnect bookkeeping (seat held, not removed) |

## Dispatch order

`display-actions`, then `library-actions`, then `wagering-actions`, then `show-actions`. A new action type goes into
the module for its concern, and its payload type goes into `@qhe/net` first. Do not add a handler that bypasses
`dispatchAction`.

Tests: colocated `*.test.ts`. End-to-end behavior is covered in `../integration/`.
