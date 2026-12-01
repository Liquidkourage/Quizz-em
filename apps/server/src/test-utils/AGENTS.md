# apps/server/src/test-utils

Shared helpers for server tests. Not shipped: `tsup` builds from `index.ts` only.

| File | Provides |
| --- | --- |
| `seeded-random.ts` | A deterministic random source for shuffles and bots |
| `socket-client.ts` | A scripted Socket.IO client: connect, `hello`, send actions, await state |
| `test-server.ts` | Starts the server on an ephemeral port for a test and tears it down |

Keep helpers generic. Test-specific setup stays in the test file.
