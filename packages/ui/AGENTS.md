# packages/ui (`@qhe/ui`)

Shared React visuals used by host, player and display: cards, chips, wordmark and table seating. No game logic and no
networking; components take plain props.

- `src/`: components, geometry helpers and image assets. See [src/AGENTS.md](src/AGENTS.md).
- Build: `tsup` with loaders for `.png` and `.svg`. React is a peer; `framer-motion` is the only extra dependency.

Visual changes here appear on every screen. The frozen display and player screens (see the root file) consume these
components, so do not change their output without the user's say-so.
