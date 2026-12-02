# apps/display/src

About 160 flat files, grouped by filename prefix. Find a file by listing with the prefix. The read-only and
full-viewport rules in [../AGENTS.md](../AGENTS.md) apply to everything here.

| Prefix or file | Concern |
| --- | --- |
| `App.tsx` (2,140 lines), `DisplayRouter.tsx`, `DisplayGate*`, `main.tsx` | Entry, routing between screens, pairing gate |
| `Display*` | Display shell, pairing flow, status line |
| `Venue*.tsx` / `venue*.ts` | The wall: floor, tables, leaderboard, seating, showdown. `VenueEightTablesPreview.tsx` (4,102 lines) is the largest file in the repo |
| `Showdown*`, `showdown*` | Reveal and showdown screens and their layout helpers |
| `Seating*`, `Leaderboard*` | Seating chart (frozen) and leaderboard |
| `mosaic*` | The mosaic wall (frozen) |
| `AudienceWelcomeWall`, `EventOverviewWall`, `howToPlayTutorial`, `eventOverviewTutorial` | Welcome and tutorial content (welcome frozen) |
| `use*.ts` | Hooks over server state and clock |
| `publicDisplayCanon.ts` | 1920x1080 canvas constants and scaling |
| `ReDealScreen.tsx` | Full-screen re-deal after every 5th question |
| `serverClock.ts` | Copy shared with host and player |
| `assets/` | Images imported by components. Asset-only; described here |

Pure layout and selection logic lives in lower-case `.ts` files with colocated tests (about 55). Prefer adding logic
there and keeping `.tsx` files declarative. Do not read the giant files whole; search by component name.
