import fs from 'fs'
import path from 'path'
import { FEATURE_FLAGS, flagDefault, resolveFeatureFlags, type FeatureFlagDef, type FeatureFlagValues } from '@qhe/core'
import { dataFile } from './data-dir'

/**
 * Per-venue feature flags. The host asks for a change; it takes effect when the next hand starts
 * (or after a restart), so a hand never changes behavior halfway through. Safe mode forces every
 * flag off, so the legacy path runs everywhere.
 */

type VenueFlags = {
  requested: Record<string, boolean>
  requestedSafeMode: boolean
  active: FeatureFlagValues
  activeSafeMode: boolean
  handInProgress: boolean
}

type StoreShape = Record<string, { requested?: Record<string, boolean>; safeMode?: boolean }>

export type FeatureFlagViewRow = {
  id: string
  description: string
  status: FeatureFlagDef['status']
  requested: boolean
  active: boolean
}

export type FeatureFlagView = {
  safeMode: { requested: boolean; active: boolean }
  flags: FeatureFlagViewRow[]
}

const venues = new Map<string, VenueFlags>()

const settingsFile = () => dataFile('venue-feature-flags.json')

function normalizeVenueKey(venue: string): string {
  return String(venue ?? '')
    .trim()
    .toUpperCase()
}

function resolve(defs: readonly FeatureFlagDef[], v: Pick<VenueFlags, 'requested' | 'requestedSafeMode'>) {
  return resolveFeatureFlags(defs, v.requested, v.requestedSafeMode)
}

function venueFlags(vn: string, defs: readonly FeatureFlagDef[]): VenueFlags {
  const existing = venues.get(vn)
  if (existing) return existing
  const fresh: VenueFlags = {
    requested: {},
    requestedSafeMode: false,
    active: resolveFeatureFlags(defs, {}, false),
    activeSafeMode: false,
    handInProgress: false,
  }
  venues.set(vn, fresh)
  return fresh
}

function persistToDisk(): void {
  const obj: StoreShape = {}
  for (const [vn, v] of venues) obj[vn] = { requested: v.requested, safeMode: v.requestedSafeMode }
  const file = settingsFile()
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, `${JSON.stringify(obj, null, 2)}\n`, 'utf8')
  } catch (e) {
    console.error('Failed to persist venue feature flags:', e)
  }
}

/** Boot: read the saved requests. A restart is a boundary, so they become active immediately. */
export function loadVenueFeatureFlagsFromDisk(defs: readonly FeatureFlagDef[] = FEATURE_FLAGS): void {
  venues.clear()
  try {
    const obj = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) as StoreShape
    if (!obj || typeof obj !== 'object') return
    for (const [key, raw] of Object.entries(obj)) {
      const vn = normalizeVenueKey(key)
      if (!vn || !raw || typeof raw !== 'object') continue
      const requested: Record<string, boolean> = {}
      for (const [id, on] of Object.entries(raw.requested ?? {})) if (typeof on === 'boolean') requested[id] = on
      const requestedSafeMode = raw.safeMode === true
      venues.set(vn, {
        requested,
        requestedSafeMode,
        active: resolve(defs, { requested, requestedSafeMode }),
        activeSafeMode: requestedSafeMode,
        handInProgress: false,
      })
    }
  } catch {
    /* missing or damaged file: start from defaults */
  }
}

export function resetVenueFeatureFlagsForTests(): void {
  venues.clear()
}

export function setFeatureFlagRequested(
  venueCode: string,
  id: string,
  on: boolean,
  defs: readonly FeatureFlagDef[] = FEATURE_FLAGS,
): boolean {
  if (!defs.some((d) => d.id === id)) return false
  const v = venueFlags(normalizeVenueKey(venueCode), defs)
  v.requested[id] = on === true
  persistToDisk()
  return true
}

export function setFeatureSafeModeRequested(
  venueCode: string,
  on: boolean,
  defs: readonly FeatureFlagDef[] = FEATURE_FLAGS,
): void {
  venueFlags(normalizeVenueKey(venueCode), defs).requestedSafeMode = on === true
  persistToDisk()
}

/** The host's latest request, including safe mode, without waiting for the next hand. */
export function isFeatureRequestedNow(
  venueCode: string,
  id: string,
  defs: readonly FeatureFlagDef[] = FEATURE_FLAGS,
): boolean {
  const def = defs.find((row) => row.id === id)
  if (!def) return false
  const v = venueFlags(normalizeVenueKey(venueCode), defs)
  if (v.requestedSafeMode) return false
  return v.requested[id] ?? flagDefault(def)
}

/** Make the requested values the active ones. Called when a hand starts. */
export function promoteFeatureFlags(venueCode: string, defs: readonly FeatureFlagDef[] = FEATURE_FLAGS): void {
  const v = venueFlags(normalizeVenueKey(venueCode), defs)
  v.active = resolve(defs, v)
  v.activeSafeMode = v.requestedSafeMode
}

/** Call with whether any table is mid-hand. A change of "no hand" to "hand" promotes the requests. */
export function noteFeatureFlagHandBoundary(
  venueCode: string,
  handInProgress: boolean,
  defs: readonly FeatureFlagDef[] = FEATURE_FLAGS,
): void {
  const vn = normalizeVenueKey(venueCode)
  const v = venueFlags(vn, defs)
  if (handInProgress && !v.handInProgress) promoteFeatureFlags(vn, defs)
  v.handInProgress = handInProgress
}

/** The value code should branch on. Unknown ids are off. */
export function isFeatureActive(
  venueCode: string,
  id: string,
  defs: readonly FeatureFlagDef[] = FEATURE_FLAGS,
): boolean {
  return venueFlags(normalizeVenueKey(venueCode), defs).active[id] === true
}

export function featureFlagView(venueCode: string, defs: readonly FeatureFlagDef[] = FEATURE_FLAGS): FeatureFlagView {
  const v = venueFlags(normalizeVenueKey(venueCode), defs)
  const requested = resolve(defs, { requested: v.requested, requestedSafeMode: false })
  return {
    safeMode: { requested: v.requestedSafeMode, active: v.activeSafeMode },
    flags: defs.map((d) => ({
      id: d.id,
      description: d.description,
      status: d.status,
      requested: requested[d.id] === true,
      active: v.active[d.id] === true,
    })),
  }
}
