# Feature flags

New or restructured behavior ships behind a flag so the host can fall back to the original behavior at once,
without a deploy. Flags are temporary: each one is removed, with its legacy code, once it has proven itself.

## How a flag works

- Flags are defined in `packages/core/src/featureFlags.ts` (`FEATURE_FLAGS`). Each has an `id`, a one-line
  `description` the host reads, a `status`, and a `since` date.
- The server keeps the setting per venue (`apps/server/src/venue-feature-flags.ts`, file `venue-feature-flags.json` in
  the data directory). The host changes it from **More > Labs (new features and safe mode)**.
- A change is **requested** first and becomes **active** when the next hand starts (or after a server restart), so a
  hand never changes behavior halfway through. The Labs panel shows "Applies next hand" while a change is waiting.
- **Safe mode** turns every flag off at the next hand, so the original path runs everywhere. Turning it off returns the
  flags to what was requested.
- Server code asks `isFeatureActive(venue, 'flag-id')`. The web apps read the `active` value from the
  `hostFeatureFlags` event. Pure `@qhe/core` functions take the value as a parameter, never read it themselves.

## Status

| Status | Meaning | Default |
| --- | --- | --- |
| `new` | Just added. Legacy path is the default. | off |
| `default-on` | Proven. New path is the default; legacy is still there as a fallback. | on |
| `retire` | The owner has approved deleting the legacy path and then this flag. | on |

Only the owner moves a flag to `retire`. Agents never do it on their own.

## Adding a flag

1. Add the entry to `FEATURE_FLAGS` with status `new`.
2. Keep the legacy code path unchanged and put the new path beside it, chosen by the flag. Do not edit the legacy
   path except to fix a bug, and fix the bug in both.
3. Add a test that runs both paths on the same input and checks the observable result is the same (or differs only
   where the change intends it to).
4. State the rollback in the PR: "Host: More > Labs > off, or Safe mode."

## Retiring a flag (directive for agents)

Do this only when the flag's status is `retire`. Otherwise stop and ask.

1. Search the repo for the flag id (`grep -rn "flag-id"`) and for `isFeatureActive`/the `active` value it feeds.
2. In every place, keep the **new** path and delete the legacy path and the condition around it.
3. Delete any code that only the legacy path used (unused functions, imports, fixtures, tests of the legacy path).
   Keep the tests of the new path.
4. Remove the entry from `FEATURE_FLAGS`. Stored values for an unknown flag are ignored, so no data migration is needed.
5. Run `npm run typecheck`, `npm run lint`, `npm run test:all` and `npm run build`. Do not push a failure.
6. One PR per flag. In it, list the deleted files and functions.
7. Update the `AGENTS.md` of any folder whose file list changed.
