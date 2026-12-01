# scripts

Standalone Node and shell scripts run from the repo root. Not imported by any app.

| Script | Purpose | Needs |
| --- | --- | --- |
| `railway-build.sh` | The Railway build. Do not delete the Vite cache directories it keeps | CI/Railway |
| `restart-check.mjs` | Two-phase check that state survives a restart | running server |
| `live-handler-smoke.mjs` | Smoke test of live socket handlers | running server |
| `virtual-feature-smoke.mjs` | Smoke test of virtual players | running server |
| `venue-convention-dry-run.mjs`, `sim-venue-lobby-joiners.mjs` | Simulate a venue and lobby joiners (`sim:dry-run`, `sim:lobby`) | running server |
| `measure-mosaic.mjs` | Measures the mosaic layout (`measure:mosaic`) | display dev server |
| `build-question-packs.mjs` | Builds CSV packs from Open Trivia DB into `data/question-packs` (`build:question-packs`) | network |
| `generate-live-test-checklist.mjs`, `render-doc-pdf.mjs` | Produce the fillable checklist PDF and render docs to PDF | none |
| `trim-quizzem-logo.mjs` | Trims the logo image | none |

Scripts that talk to a server expect it to be running locally; they never target production unless given a URL.
Keep new scripts dependency-free where possible and add an `npm run` alias at the root.
