# packages/net (`@qhe/net`)

The contract between the server and its clients, plus the browser-side client helpers.

- `src/`: source. See [src/AGENTS.md](src/AGENTS.md).
- Depends on `@qhe/core` for the state types. Build: `tsup` to `dist/`. A build warning about `import.meta` in the
  CJS output is known and harmless.

A change to a type here is a change to the protocol. Update the server handler and every client that sends or reads
it in the same change, then run `npm run typecheck` from the root.
