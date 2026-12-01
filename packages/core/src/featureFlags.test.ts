import { describe, expect, it } from 'vitest'
import { FEATURE_FLAGS, flagDefault, resolveFeatureFlags, type FeatureFlagDef } from './featureFlags'

const defs: FeatureFlagDef[] = [
  { id: 'a', description: 'new thing', status: 'new', since: '2026-12-01' },
  { id: 'b', description: 'proven thing', status: 'default-on', since: '2026-12-01' },
  { id: 'c', description: 'ready to delete legacy', status: 'retire', since: '2026-12-01' },
]

describe('flagDefault', () => {
  it('is off for new flags and on once the flag has proven itself', () => {
    expect(flagDefault(defs[0]!)).toBe(false)
    expect(flagDefault(defs[1]!)).toBe(true)
    expect(flagDefault(defs[2]!)).toBe(true)
  })
})

describe('resolveFeatureFlags', () => {
  it('uses each default when nothing is requested', () => {
    expect(resolveFeatureFlags(defs, {}, false)).toEqual({ a: false, b: true, c: true })
  })

  it('lets a request override the default either way', () => {
    expect(resolveFeatureFlags(defs, { a: true, b: false }, false)).toEqual({ a: true, b: false, c: true })
  })

  it('turns every flag off in safe mode, whatever was requested', () => {
    expect(resolveFeatureFlags(defs, { a: true }, true)).toEqual({ a: false, b: false, c: false })
  })

  it('ignores requests for flags that no longer exist', () => {
    expect(resolveFeatureFlags(defs, { gone: true }, false)).toEqual({ a: false, b: true, c: true })
  })
})

describe('FEATURE_FLAGS registry', () => {
  it('has unique ids and a description for each flag', () => {
    const ids = FEATURE_FLAGS.map((f) => f.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const f of FEATURE_FLAGS) {
      expect(f.description.trim()).not.toBe('')
      expect(['new', 'default-on', 'retire']).toContain(f.status)
    }
  })
})
