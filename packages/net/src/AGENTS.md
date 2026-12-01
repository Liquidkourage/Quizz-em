# packages/net/src

| File | Role |
| --- | --- |
| `index.ts` (813 lines) | Wire types: `ClientHello`, display/host/player payloads, action types, `ServerToClientEvents` and `ClientToServerEvents`. Re-exports `client.ts` |
| `client.ts` (969 lines) | Browser helpers: `connect`, `onState`, and one function per action (`bet`, `fold`, `startGame`, `setQuestion`, ...) that emits an `action` event |
| `vite-import-meta.d.ts` | Types `import.meta.env` for the Vite apps that import this package |

## Adding an action

1. Add the payload and action type in `index.ts`.
2. Add the sender in `client.ts`.
3. Handle it on the server in the matching `apps/server/src/handlers/*-actions.ts`.

Keep this package free of React and DOM code beyond Socket.IO's client. Visuals belong in `@qhe/ui`.
