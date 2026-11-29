import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function svgFor(digit: 6 | 9): string {
  return readFileSync(new URL(`./assets/card-faces/digit-${digit}.svg`, import.meta.url), 'utf8')
}

function underlineYs(digit: 6 | 9): number[] {
  return [...svgFor(digit).matchAll(/data-digit-underline="1"[^>]*y="([\d.]+)"/g)].map((match) =>
    Number(match[1]),
  )
}

describe('card digit underlines', () => {
  it('marks a six and a nine so a turned card still reads', () => {
    expect(underlineYs(6)).toHaveLength(3)
    expect(underlineYs(9)).toHaveLength(3)
  })

  it('puts the upside-down corner line above that pip, not under the loop', () => {
    expect(Math.max(...underlineYs(6))).toBeLessThan(360)
    expect(Math.max(...underlineYs(9))).toBeLessThan(360)
  })
})
