/**
 * Feature flags. Each flag guards a new code path next to the legacy one it replaces.
 *
 * Lifecycle (see docs/feature-flags.md):
 *   new         off unless the host turns it on
 *   default-on  on unless the host turns it off; legacy code is still present
 *   retire      the owner has approved deleting the legacy path and then this entry
 *
 * To add a flag: append an entry here, then branch on it where the behavior differs.
 * Pure: the server decides which value applies and passes it in.
 */
export type FeatureFlagStatus = 'new' | 'default-on' | 'retire'

export type FeatureFlagDef = {
  /** Stable key. Lowercase words joined with dashes. */
  id: string
  /** One line the host reads in the Labs panel. */
  description: string
  status: FeatureFlagStatus
  /** Date the flag was added (YYYY-MM-DD). */
  since: string
}

export type FeatureFlagValues = Record<string, boolean>

export const FEATURE_FLAGS: readonly FeatureFlagDef[] = [
  {
    id: 're-deal',
    description: 'Every 5 questions, draw one points-only player back in with 5 big blinds. Applies immediately.',
    status: 'default-on',
    since: '2026-12-01',
  },
]

export function flagDefault(def: FeatureFlagDef): boolean {
  return def.status !== 'new'
}

/** Safe mode forces every flag off so the legacy path runs everywhere. */
export function resolveFeatureFlags(
  defs: readonly FeatureFlagDef[],
  requested: Readonly<Record<string, boolean>>,
  safeMode: boolean,
): FeatureFlagValues {
  const out: FeatureFlagValues = {}
  for (const def of defs) {
    out[def.id] = safeMode ? false : (requested[def.id] ?? flagDefault(def))
  }
  return out
}
