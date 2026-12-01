# data/question-packs

Ready-made trivia question sets in CSV, for the host to import (host app: Content, then Import). The importer
is `questionImport` in [apps/host/src](../../apps/host/src/AGENTS.md).

- `set-01` to `set-11` `.csv`. `set-11` is "Toss Up". Numeric answers only, since the closest number wins.
- `manifest.json`: set names and order. Update it when adding or renaming a set.
- `README.md`: the column format.

Regenerate with `npm run build:question-packs` (see [scripts](../../scripts/AGENTS.md)), which uses Open Trivia DB
and needs network. After a hand edit, re-import one set in the host app to check it parses.
