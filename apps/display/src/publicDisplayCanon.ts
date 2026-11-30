/** The public picture is authored at 1920×1080. Every other screen shows that same picture, scaled to fit. */
export const PUBLIC_DISPLAY_WIDTH = 1920
export const PUBLIC_DISPLAY_HEIGHT = 1080

export type PublicDisplayCanonFit = {
  scale: number
  left: number
  top: number
}

/** Fit the authored picture inside a monitor. Bars keep the shape; the picture is never stretched. */
export function publicDisplayCanonFit(widthPx: number, heightPx: number): PublicDisplayCanonFit {
  if (!(widthPx > 0) || !(heightPx > 0)) return { scale: 1, left: 0, top: 0 }
  const scale = Math.min(widthPx / PUBLIC_DISPLAY_WIDTH, heightPx / PUBLIC_DISPLAY_HEIGHT)
  return {
    scale,
    left: (widthPx - PUBLIC_DISPLAY_WIDTH * scale) / 2,
    top: (heightPx - PUBLIC_DISPLAY_HEIGHT * scale) / 2,
  }
}
