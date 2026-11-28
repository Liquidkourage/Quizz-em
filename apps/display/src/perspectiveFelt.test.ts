import { mosaicStadiumCupUV } from '@qhe/ui'
import { describe, expect, it } from 'vitest'
import {
  PUBLIC_FELT_ELEVATION_DEG,
  publicFeltCardLayout,
  publicFeltCardScale,
  publicFeltCenterPct,
  publicFeltCenterUV,
  publicFeltCupUV,
  publicFeltLocate,
  publicFeltMetrics,
  publicFeltNamePct,
  publicFeltOccupiedSeats,
  publicFeltProjectUV,
  publicFeltSeatPct,
  publicFeltWagerPct,
} from './perspectiveFelt'

describe('public felt perspective', () => {
  it('sits 55 degrees above the felt, with no side yaw', () => {
    const center = publicFeltCenterUV()
    const far = publicFeltCupUV(0)
    const near = publicFeltCupUV(4)
    expect(PUBLIC_FELT_ELEVATION_DEG).toBe(55)
    expect(center.u).toBeCloseTo(0.5, 2)
    expect(far.u).toBeCloseTo(0.5, 2)
    expect(near.u).toBeCloseTo(0.5, 2)
    expect(far.v).toBeLessThan(center.v)
    expect(near.v).toBeGreaterThan(center.v)
  })

  it('keeps the eight seats mirrored, with a wider heavier near rail', () => {
    const metrics = publicFeltMetrics()
    const right = publicFeltCupUV(2)
    const left = publicFeltCupUV(6)
    expect(right.u).toBeCloseTo(1 - left.u, 2)
    expect(right.v).toBeCloseTo(left.v, 2)
    expect(publicFeltCupUV(1).u).toBeCloseTo(1 - publicFeltCupUV(7).u, 2)
    expect(publicFeltCupUV(3).u).toBeCloseTo(1 - publicFeltCupUV(5).u, 2)
    expect(metrics.nearWidth).toBeGreaterThan(metrics.farWidth * 1.06)
    const artwork = mosaicStadiumCupUV(0)
    const projected = publicFeltProjectUV(artwork.u, artwork.v)
    expect(publicFeltCupUV(0).u).toBeCloseTo(projected.u, 4)
    expect(publicFeltCupUV(0).v).toBeCloseTo(projected.v, 4)
    for (let seat = 0; seat < 8; seat++) {
      const cup = publicFeltCupUV(seat)
      expect(cup.u).toBeGreaterThan(0.02)
      expect(cup.u).toBeLessThan(0.98)
      expect(cup.v).toBeGreaterThan(0.02)
      expect(cup.v).toBeLessThan(0.98)
    }
  })

  it('puts names outside the rail and cards on the felt', () => {
    const w = 1000
    const h = 520
    const center = publicFeltCenterPct(w, h)
    const dist = (point: { leftPct: number; topPct: number }) =>
      Math.hypot(point.leftPct - center.leftPct, point.topPct - center.topPct)
    for (const seat of [0, 2, 4, 6]) {
      const cup = publicFeltSeatPct(seat, 8, w, h)
      const name = publicFeltNamePct(seat, w, h, 40)
      const card = publicFeltCardLayout(seat, w, h)
      expect(dist(name)).toBeGreaterThan(dist(cup))
      expect(dist(card)).toBeLessThan(dist(cup))
      expect(dist(card)).toBeGreaterThan(dist(cup) * 0.75)
    }
    const right = publicFeltNamePct(2, w, h, 40)
    const left = publicFeltNamePct(6, w, h, 40)
    expect(right.leftPct).toBeGreaterThan(50)
    expect(left.leftPct).toBeLessThan(50)
  })

  it('makes far cards a little smaller than near cards', () => {
    expect(publicFeltCardScale(0)).toBeLessThan(publicFeltCardScale(4))
    expect(publicFeltCardScale(2)).toBeCloseTo(publicFeltCardScale(6), 2)
  })

  it('spaces whoever is seated around the whole stadium', () => {
    const names = ['Ann', 'Bea', 'Cal', 'Dee', 'Eve', 'Fay', '', '']
    const folded = [false, true, false, false, false, false, false, false]
    const occupied = publicFeltOccupiedSeats(names)
    expect(occupied).toEqual([0, 1, 2, 3, 4, 5])
    expect(publicFeltOccupiedSeats(names, [false, false, false, false, false, false, false, false])).toEqual(occupied)
    expect(publicFeltOccupiedSeats(names)).toEqual(publicFeltOccupiedSeats(names.map((name, index) => (folded[index] ? name : name))))
    const busted = publicFeltOccupiedSeats(names, [false, false, true, false, false, false, false, false])
    expect(busted).toEqual([0, 1, 3, 4, 5])

    const w = 1000
    const h = 520
    const scene = publicFeltLocate(occupied)
    const seats = occupied.map((seat) => scene.dot(seat, occupied.length, w, h))
    expect(Math.min(...seats.map((seat) => seat.leftPct))).toBeLessThan(28)
    expect(Math.max(...seats.map((seat) => seat.leftPct))).toBeGreaterThan(72)
    const center = publicFeltCenterPct(w, h)
    const dist = (point: { leftPct: number; topPct: number }) =>
      Math.hypot(point.leftPct - center.leftPct, point.topPct - center.topPct)
    for (const seat of occupied) {
      const rail = scene.dot(seat, occupied.length, w, h)
      const name = scene.name(seat, w, h, 36)
      const card = scene.hole(seat, occupied.length, w, h)
      const wager = scene.wager(seat, w, h)
      expect(dist(name)).toBeGreaterThan(dist(rail))
      expect(dist(card)).toBeLessThan(dist(rail))
      expect(dist(wager)).toBeLessThan(dist(card))
    }
    const pair = publicFeltLocate([0, 4])
    const top = pair.dot(0, 2, w, h)
    const bottom = pair.dot(4, 2, w, h)
    expect(top.topPct).toBeLessThan(center.topPct)
    expect(bottom.topPct).toBeGreaterThan(center.topPct)
    expect(top.leftPct).toBeCloseTo(bottom.leftPct, 0)
    expect(publicFeltWagerPct(0, w, h, occupied).topPct).toBeGreaterThan(publicFeltCardLayout(0, w, h, occupied).topPct)
  })
})
