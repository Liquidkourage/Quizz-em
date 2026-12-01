import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FeatureFlagDef } from '@qhe/core'
import {
  featureFlagView,
  isFeatureActive,
  loadVenueFeatureFlagsFromDisk,
  noteFeatureFlagHandBoundary,
  promoteFeatureFlags,
  resetVenueFeatureFlagsForTests,
  setFeatureFlagRequested,
  setFeatureSafeModeRequested,
} from './venue-feature-flags'

const defs: FeatureFlagDef[] = [
  { id: 'split-core', description: 'Use the split core modules', status: 'new', since: '2026-12-01' },
  { id: 'proven', description: 'Proven path', status: 'default-on', since: '2026-12-01' },
]

let dir = ''
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qhe-flags-'))
  process.env.QHE_DATA_DIR = dir
  resetVenueFeatureFlagsForTests()
})
afterEach(() => {
  delete process.env.QHE_DATA_DIR
  fs.rmSync(dir, { recursive: true, force: true })
})

describe('feature flag changes', () => {
  it('start from each flag default', () => {
    expect(isFeatureActive('V1', 'split-core', defs)).toBe(false)
    expect(isFeatureActive('V1', 'proven', defs)).toBe(true)
  })

  it('wait for the next hand before they take effect', () => {
    setFeatureFlagRequested('V1', 'split-core', true, defs)
    expect(isFeatureActive('V1', 'split-core', defs)).toBe(false)
    const view = featureFlagView('V1', defs)
    expect(view.flags.find((f) => f.id === 'split-core')).toMatchObject({ requested: true, active: false })
    promoteFeatureFlags('V1', defs)
    expect(isFeatureActive('V1', 'split-core', defs)).toBe(true)
  })

  it('apply when a hand starts, not while it is running', () => {
    noteFeatureFlagHandBoundary('V1', true, defs)
    setFeatureFlagRequested('V1', 'split-core', true, defs)
    noteFeatureFlagHandBoundary('V1', true, defs)
    expect(isFeatureActive('V1', 'split-core', defs)).toBe(false)
    noteFeatureFlagHandBoundary('V1', false, defs)
    noteFeatureFlagHandBoundary('V1', true, defs)
    expect(isFeatureActive('V1', 'split-core', defs)).toBe(true)
  })

  it('rejects a flag id that does not exist', () => {
    expect(setFeatureFlagRequested('V1', 'nope', true, defs)).toBe(false)
  })

  it('keeps venues apart and ignores code case', () => {
    setFeatureFlagRequested('v1', 'split-core', true, defs)
    promoteFeatureFlags('V1', defs)
    expect(isFeatureActive('V1', 'split-core', defs)).toBe(true)
    expect(isFeatureActive('V2', 'split-core', defs)).toBe(false)
  })
})

describe('safe mode', () => {
  it('turns every flag off at the next hand, then back to the requests when cleared', () => {
    setFeatureFlagRequested('V1', 'split-core', true, defs)
    promoteFeatureFlags('V1', defs)
    setFeatureSafeModeRequested('V1', true, defs)
    expect(isFeatureActive('V1', 'split-core', defs)).toBe(true)
    promoteFeatureFlags('V1', defs)
    expect(isFeatureActive('V1', 'split-core', defs)).toBe(false)
    expect(isFeatureActive('V1', 'proven', defs)).toBe(false)
    expect(featureFlagView('V1', defs).safeMode).toEqual({ requested: true, active: true })
    setFeatureSafeModeRequested('V1', false, defs)
    promoteFeatureFlags('V1', defs)
    expect(isFeatureActive('V1', 'split-core', defs)).toBe(true)
  })
})

describe('restart', () => {
  it('keeps requests, and a restart counts as the next hand', () => {
    setFeatureFlagRequested('V1', 'split-core', true, defs)
    setFeatureSafeModeRequested('V1', false, defs)
    resetVenueFeatureFlagsForTests()
    loadVenueFeatureFlagsFromDisk(defs)
    expect(isFeatureActive('V1', 'split-core', defs)).toBe(true)
  })

  it('starts clean when the file is missing or damaged', () => {
    loadVenueFeatureFlagsFromDisk(defs)
    expect(isFeatureActive('V1', 'proven', defs)).toBe(true)
    fs.writeFileSync(path.join(dir, 'venue-feature-flags.json'), '{not json')
    resetVenueFeatureFlagsForTests()
    loadVenueFeatureFlagsFromDisk(defs)
    expect(isFeatureActive('V1', 'split-core', defs)).toBe(false)
  })
})
