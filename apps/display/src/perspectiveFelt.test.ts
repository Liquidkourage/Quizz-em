import { mosaicStadiumCupUV } from '@qhe/ui'
import { describe, expect, it } from 'vitest'
import {
  PUBLIC_FELT_ELEVATION_DEG,
  publicFeltCardLayout,
  publicFeltCardScale,
  publicFeltCenterPct,
  publicFeltCenterUV,
  publicFeltCupUV,
  publicFeltMetrics,
  publicFeltNamePct,
  publicFeltProjectUV,
  publicFeltSeatPct,
} from './perspectiveFelt'

describe('public felt perspective', () => {
  it('sits about 52 degrees above the felt, with no side yaw', () => {
    const center = publicFeltCenterUV()
    const far = publicFeltCupUV(0)
    const near = publicFeltCupUV(4)
    expect(PUBLIC_FELT_ELEVATION_DEG).toBeGreaterThanOrEqual(50)
    expect(PUBLIC_FELT_ELEVATION_DEG).toBeLessThanOrEqual(55)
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
})
