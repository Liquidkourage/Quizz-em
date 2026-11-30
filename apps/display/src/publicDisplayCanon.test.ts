import { describe, expect, it } from 'vitest'
import {
  PUBLIC_DISPLAY_HEIGHT,
  PUBLIC_DISPLAY_WIDTH,
  publicDisplayCanonFit,
} from './publicDisplayCanon'

describe('public display canon fit', () => {
  it('keeps a 1920×1080 screen at the authored size', () => {
    expect(publicDisplayCanonFit(1920, 1080)).toEqual({ scale: 1, left: 0, top: 0 })
  })

  it('shows a 4K screen as that same picture, twice as big', () => {
    expect(publicDisplayCanonFit(3840, 2160)).toEqual({ scale: 2, left: 0, top: 0 })
  })

  it('shows a 720p screen as that same picture, smaller', () => {
    expect(publicDisplayCanonFit(1280, 720)).toEqual({
      scale: 1280 / 1920,
      left: 0,
      top: 0,
    })
  })

  it('pads an ultrawide screen instead of stretching the picture', () => {
    const fit = publicDisplayCanonFit(3440, 1440)
    expect(fit.scale).toBeCloseTo(1440 / PUBLIC_DISPLAY_HEIGHT)
    expect(fit.left).toBeCloseTo((3440 - PUBLIC_DISPLAY_WIDTH * fit.scale) / 2)
    expect(fit.top).toBe(0)
  })

  it('pads a taller screen instead of stretching the picture', () => {
    const fit = publicDisplayCanonFit(1920, 1200)
    expect(fit.scale).toBe(1)
    expect(fit.left).toBe(0)
    expect(fit.top).toBe((1200 - PUBLIC_DISPLAY_HEIGHT) / 2)
  })
})
