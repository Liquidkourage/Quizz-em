import { mosaicStadiumCupUV } from '@qhe/ui'
import { describe, expect, it } from 'vitest'
import {
  PUBLIC_FELT_ELEVATION_DEG,
  publicFeltCardScale,
  publicFeltCenterUV,
  publicFeltCupUV,
  publicFeltMetrics,
  publicFeltProjectUV,
} from './perspectiveFelt'

describe('public felt perspective', () => {
  it('sits about 40 degrees above the felt, with no side yaw', () => {
    const center = publicFeltCenterUV()
    const far = publicFeltCupUV(0)
    const near = publicFeltCupUV(4)
    expect(PUBLIC_FELT_ELEVATION_DEG).toBeGreaterThanOrEqual(38)
    expect(PUBLIC_FELT_ELEVATION_DEG).toBeLessThanOrEqual(42)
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
    expect(metrics.nearWidth).toBeGreaterThan(metrics.farWidth * 1.12)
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

  it('makes far cards a little smaller than near cards', () => {
    expect(publicFeltCardScale(0)).toBeLessThan(publicFeltCardScale(4))
    expect(publicFeltCardScale(2)).toBeCloseTo(publicFeltCardScale(6), 2)
  })
})
