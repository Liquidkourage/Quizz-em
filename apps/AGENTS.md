# apps: deployable programs

| App | What it is | Audience | Notes |
| --- | --- | --- | --- |
| [server](server/AGENTS.md) | Express + Socket.IO game server; also serves the built web apps | all clients | Owns timers, broadcasting, persistence |
| [host](host/AGENTS.md) | Host control desk (React + Vite), served at `/host` | the show host | Drives the show |
| [player](player/AGENTS.md) | Phone client (React + Vite), served at `/player` | players | Join, bet, answer; usable from 320px wide |
| [display](display/AGENTS.md) | Public TV wall (React + Vite), served at `/display` | the audience | Read-only; no controls |

Rules:

- Apps depend on `@qhe/*` packages only. Never import from another app. If two apps need the same code, it belongs
  in a package (today `serverClock.ts` is copied into host, player and display; consolidating it is a known cleanup).
- The three web apps contain no game rules. They render state received from the server and send actions.
- Each app has its own `package.json`, `tsconfig.json` and Vitest config. Run one app's tests from the root with
  `npx vitest run --project <name>` (projects: core, ui, server, host, player, display), or `npm run test:all`.
