# apps/player

Phone client: React + Vite + Tailwind. Players join with a venue code, see their private cards, bet and build an
answer. Served at `/player`. Uses `@qhe/net`, `@qhe/core` and `@qhe/ui`.

- `src/`: all source. See [src/AGENTS.md](src/AGENTS.md).
- Config: `vite.config.ts`, `tailwind.config.*`, `postcss.config.*`, `eslint.config.js`, `tsconfig.json`, `README.md`,
  `public/` (static images and mockups; asset-only, described here).
- Dev: `npm run dev -w apps/player`. Lint: `npm run lint -w apps/player`.

Standing rules (see `.cursor/rules`): confirmed screens and controls are frozen unless asked; layout fixes are
surgical (change only the named defect, keep every control); it must work from 320px wide and every action must stay
usable on phone, tablet and desktop.
