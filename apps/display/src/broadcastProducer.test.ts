import { describe, expect, it } from 'vitest'
import type { DisplayVenueTileSnapshot } from '@qhe/net'
import { produceFeature, producerMode } from './broadcastProducer'

function tile(patch: Partial<DisplayVenueTileSnapshot> & Pick<DisplayVenueTileSnapshot, 'tableNum' | 'pot'>): DisplayVenueTileSnapshot {
  return {
    seated: 6,
    phase: 'betting',
    seatNames: ['Ada', 'Bo', 'Cy', 'Di', 'Ed', 'Fay'],
    isBettingOpen: true,
    ...patch,
  }
}

describe('producerMode', () => {
  it('directs the question, the betting, and the answering', () => {
    const tables = [tile({ tableNum: 1, pot: 100, phase: 'question', isBettingOpen: false })]
    expect(producerMode({ headlinePhase: 'question', tiles: tables })).toBe('question')
    expect(producerMode({ headlinePhase: 'betting', tiles: [tile({ tableNum: 1, pot: 100 })] })).toBe('betting')
    expect(producerMode({ headlinePhase: 'answering', tiles: [tile({ tableNum: 1, pot: 100, phase: 'answering' })] })).toBe('answering')
  })

  it('gets out of the way when winners are revealed together', () => {
    const tables = [
      tile({ tableNum: 1, pot: 500, phase: 'showdown', isBettingOpen: false }),
      tile({ tableNum: 2, pot: 900, phase: 'betting' }),
    ]
    expect(producerMode({ headlinePhase: 'betting', tiles: tables })).toBe('floor')
    expect(producerMode({ headlinePhase: 'reveal', tiles: [tile({ tableNum: 1, pot: 100, phase: 'reveal' })] })).toBe('floor')
  })
})

describe('produceFeature', () => {
  const room = [
    tile({ tableNum: 1, pot: 400 }),
    tile({ tableNum: 2, pot: 1200 }),
    tile({ tableNum: 3, pot: 200, seatLastBettingAction: ['allIn', null, null, null, null, null] }),
  ]

  it('opens on an all-in, and otherwise on the biggest pot', () => {
    expect(produceFeature(room, { hostTable: null, stayTable: null })?.tableNum).toBe(3)
    const quiet = [tile({ tableNum: 1, pot: 400 }), tile({ tableNum: 2, pot: 1200 })]
    expect(produceFeature(quiet, { hostTable: null, stayTable: null })?.tableNum).toBe(2)
  })

  it('stays with a table until the pot elsewhere is clearly larger', () => {
    const close = [tile({ tableNum: 1, pot: 1000 }), tile({ tableNum: 2, pot: 1200 })]
    expect(produceFeature(close, { hostTable: null, stayTable: 1 })?.tableNum).toBe(1)
    const leap = [tile({ tableNum: 1, pot: 1000 }), tile({ tableNum: 2, pot: 2000 })]
    expect(produceFeature(leap, { hostTable: null, stayTable: 1 })?.reason).toBe('pot')
    expect(produceFeature(leap, { hostTable: null, stayTable: 1 })?.tableNum).toBe(2)
  })

  it('leaves a quiet table for an all-in', () => {
    const cut = produceFeature(room, { hostTable: null, stayTable: 2 })
    expect(cut?.tableNum).toBe(3)
    expect(cut?.reason).toBe('all-in')
  })

  it('follows the host when they point at a table', () => {
    expect(produceFeature(room, { hostTable: 1, stayTable: 3 })?.tableNum).toBe(1)
  })

  it('holds the table it was on once every street has closed', () => {
    const closed = room.map((row) => ({ ...row, isBettingOpen: false }))
    expect(produceFeature(closed, { hostTable: null, stayTable: 2 })?.tableNum).toBe(2)
    expect(produceFeature(closed, { hostTable: null, stayTable: 2 })?.reason).toBe('holding')
  })
})
