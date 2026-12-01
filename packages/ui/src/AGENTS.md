# packages/ui/src

Entry: `index.tsx` (exports everything below).

| Group | Files |
| --- | --- |
| Playing cards | `NumericPlayingCard`, `CardFaceGraphic`, `CardFaceSvg`, `CardBackSvg`, `cardFaceAssets`, `digitCardOrder` |
| Chips and brand | `PokerChip`, `ChipMark`, `chipMarkPath`, `QuizzEmWordmark` |
| Table | `StadiumTableSeats`, `stadiumSeatLayout`, `tableRimGeometry`, `tableGraphics`, `mosaicSeatGeometry` |
| Felt hole cards | `feltHoleCards` (public/display), `playerFeltHoleCards` (player) |
| `assets/` | `card-back.png`, `chip-mark.svg`, `cupholder.png`, `poker-table.svg`, the logo, and `card-faces/digit-0..9.svg`. Asset-only; described here |

Geometry helpers (`*Geometry`, `*Layout`, `chipMarkPath`) are pure and have colocated tests. Components are
presentational: no socket, no state fetching. New assets go in `assets/` and are imported through the loaders
configured in `tsup.config.ts`.
