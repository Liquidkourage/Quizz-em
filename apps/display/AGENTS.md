# apps/display

The public TV wall: React + Vite + Tailwind, served at `/display`. It is read-only for the audience. A display pairs
to a venue through a code flow and then shows the venue's tables, leaderboard, showdowns and welcome content. Uses
`@qhe/net`, `@qhe/core` and `@qhe/ui`.

- `src/`: all source. See [src/AGENTS.md](src/AGENTS.md).
- `scripts/`: asset and mockup generators. See [scripts/AGENTS.md](scripts/AGENTS.md).
- `public/`: fonts, mockups, showdown and welcome images, `winner-stage-preview.html`. Asset-only; described here.
- Dev: `npm run dev -w apps/display` (port 7780, `--strictPort`). `dev:watch` rebuilds on change so the server can serve `/display`. Lint: `npm run lint -w apps/display`.

## Rules (from `.cursor/rules`)

- Read-only: no clicks, keys or form controls (`display-readonly`).
- Fills 100% of the viewport (`display-full-viewport`).
- The authored picture is 1920x1080 and is scaled to fit (`publicDisplayCanon.ts`).
- The mosaic, pairing, seating chart and welcome screens are frozen unless the user asks. The debut-week freeze has
  ended, but the per-screen rules still apply.
