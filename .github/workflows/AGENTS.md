# .github/workflows

`ci.yml` is the only workflow. It runs on pushes to `master` and on every pull request, and cancels older runs of the
same ref.

| Job | Steps | Effect |
| --- | --- | --- |
| `check` | `npm ci`, `typecheck`, `lint`, `test:all`, `build` | Reports a red X on failure. **Not a required check**: it warns and does not block merging |
| `gates` | `npm ci`, `gate:complexity`, `gate:dry` | Report only (`continue-on-error: true`). Counts are tracked, not enforced |

Node comes from `.nvmrc`. Whether a check blocks merging is a GitHub branch-protection setting, not something in this
file, so changing it needs no workflow edit. Even though CI does not block, treat a red `check` as something to fix
before pushing: reproduce it by running the same four npm scripts from the repo root.

CI never deploys. Railway builds and deploys from the repo on its own (`railway.toml`). Changing this file does not
change the deployment process.
