# packages/core (`@qhe/core`)

The rules engine. Pure TypeScript with no runtime dependencies, no I/O and no timers (callers pass in the time or
the random source). Both the server and the web apps import it, so the types here are the game's shared vocabulary.

- `src/`: all source. See [src/AGENTS.md](src/AGENTS.md).
- Build: `tsup` to `dist/` (ESM and CJS). Test: `npm test` from the root runs this package; `test:all` runs everything.
- Mutation testing targets this package (`npm run gate:mutate`).

A change here can affect every app, so run `npm run typecheck` and `npm run test:all`, not only this package's tests.
