import { describe, expect, it } from 'vitest'
import { shouldPrefillJoinName } from './lkAccount'

describe('shared account name', () => {
  it('fills a blank join form and leaves a name the player already has', () => {
    expect(shouldPrefillJoinName({ firstName: '', lastInitial: '', nameFromUrl: false })).toBe(true)
    expect(shouldPrefillJoinName({ firstName: 'Jay', lastInitial: '', nameFromUrl: false })).toBe(false)
    expect(shouldPrefillJoinName({ firstName: '', lastInitial: 'L', nameFromUrl: false })).toBe(false)
    expect(shouldPrefillJoinName({ firstName: '', lastInitial: '', nameFromUrl: true })).toBe(false)
  })
})
