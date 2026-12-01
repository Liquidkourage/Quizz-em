# apps/host

Host control desk: the React + Vite + Tailwind app the show host uses to run the night. Served by the server at
`/host` (Vite `base` is `/host/`). Talks to the server through `@qhe/net`; uses `@qhe/core` types and `@qhe/ui`.

- `src/`: all source. See [src/AGENTS.md](src/AGENTS.md).
- Config at this level: `vite.config.ts`, `tailwind.config.*`, `postcss.config.*`, `eslint.config.js`, `tsconfig.json`,
  `README.md`.
- Dev: `npm run dev -w apps/host`. Needs the server running. Lint: `npm run lint -w apps/host`.

Host actions are authenticated by the server with `HOST_SECRET`; never embed the secret in the client.
