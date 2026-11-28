import { MOSAIC_FELT_CENTER_UV, imageNormToWrapperPct, mosaicStadiumCupUV } from '@qhe/ui'

/** Camera elevation above the tabletop. Forty degrees is inside the 38–42 brief. */
export const PUBLIC_FELT_ELEVATION_DEG = 40

/** Shared with the table artwork so seat percentages land on this drawing. */
const VIEW_W = 1262
const VIEW_H = 643
const CAM_DISTANCE = 4.05
const PAD = 18
/** The artwork lies on the table. Depth matches the camera the room already accepted. */
const PLANE_D = 2
const PLANE_W = PLANE_D * (VIEW_W / VIEW_H)

/** Cards lie back with the felt, still tall enough to read. */
export const PUBLIC_FELT_CARD_LIE = 0.86

type XY = { x: number; y: number }
type Screen = { scale: number; originX: number; originY: number }

export type FeltWarpQuad = {
  src: [XY, XY, XY, XY]
  dst: [XY, XY, XY, XY]
}

export type PublicFeltPoint = { leftPct: number; topPct: number }

export type PublicFeltLocate = {
  dot: (seat: number, count: number, w: number, h: number) => PublicFeltPoint
  center: (w: number, h: number) => PublicFeltPoint
  hole: (
    seat: number,
    count: number,
    w: number,
    h: number,
    inward?: number,
  ) => PublicFeltPoint & { rotateDeg: number }
}

type Frame = { screen: Screen }

function cameraBasis(): { height: number; dist: number; fy: number; fz: number } {
  const elev = (PUBLIC_FELT_ELEVATION_DEG * Math.PI) / 180
  const height = Math.tan(elev) * CAM_DISTANCE
  const len = Math.hypot(height, CAM_DISTANCE)
  return { height, dist: CAM_DISTANCE, fy: -height / len, fz: -CAM_DISTANCE / len }
}

/** Project a table point. +x is to the right, +z is toward the camera, y is up. */
function project(x: number, y: number, z: number): XY {
  const cam = cameraBasis()
  const vy = y - cam.height
  const vz = z - cam.dist
  const depth = -(vy * cam.fy + vz * cam.fz)
  const sy = vy * cam.fz - vz * cam.fy
  return { x: -x / depth, y: -sy / depth }
}

function fit(points: XY[]): Screen {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const point of points) {
    minX = Math.min(minX, point.x)
    maxX = Math.max(maxX, point.x)
    minY = Math.min(minY, point.y)
    maxY = Math.max(maxY, point.y)
  }
  const spanX = Math.max(0.001, maxX - minX)
  const spanY = Math.max(0.001, maxY - minY)
  const scale = Math.min((VIEW_W - PAD * 2) / spanX, (VIEW_H - PAD * 2) / spanY)
  return {
    scale,
    originX: (VIEW_W - spanX * scale) / 2 - minX * scale,
    originY: (VIEW_H - spanY * scale) / 2 - minY * scale,
  }
}

function place(point: XY, screen: Screen): XY {
  return { x: screen.originX + point.x * screen.scale, y: screen.originY + point.y * screen.scale }
}

let frameCache: Frame | null = null

function frame(): Frame {
  if (frameCache) return frameCache
  const corners = [0, 1].flatMap((v) => [0, 1].map((u) => projectPlane(u, v)))
  frameCache = { screen: fit(corners) }
  return frameCache
}

/** Artwork pixel (u, v) on the table, before the camera fit. */
function projectPlane(u: number, v: number): XY {
  const x = (u - 0.5) * PLANE_W
  const z = (v - 0.5) * PLANE_D
  return project(x, 0, z)
}

function artworkToView(u: number, v: number): XY {
  return place(projectPlane(u, v), frame().screen)
}

function viewToUV(point: XY): { u: number; v: number } {
  return { u: point.x / VIEW_W, v: point.y / VIEW_H }
}

/** Where one point of the painted table lands in the view. */
export function publicFeltProjectUV(u: number, v: number): { u: number; v: number } {
  return viewToUV(artworkToView(u, v))
}

export function publicFeltCenterUV(): { u: number; v: number } {
  return publicFeltProjectUV(MOSAIC_FELT_CENTER_UV.u, MOSAIC_FELT_CENTER_UV.v)
}

export function publicFeltCupUV(seatIndex: number): { u: number; v: number } {
  const cup = mosaicStadiumCupUV(seatIndex)
  return publicFeltProjectUV(cup.u, cup.v)
}

function span(a: XY, b: XY): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** Width of the artwork's far edge and near edge after the camera. */
export function publicFeltMetrics(): { farWidth: number; nearWidth: number } {
  return {
    farWidth: span(artworkToView(0, 0), artworkToView(1, 0)),
    nearWidth: span(artworkToView(0, 1), artworkToView(1, 1)),
  }
}

/** Quads that paint the real table picture through the same camera as the seats. */
export function publicFeltWarpGrid(cols = 24, rows = 12): FeltWarpQuad[] {
  const quads: FeltWarpQuad[] = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const u0 = col / cols
      const u1 = (col + 1) / cols
      const v0 = row / rows
      const v1 = (row + 1) / rows
      quads.push({
        src: [
          { x: u0 * VIEW_W, y: v0 * VIEW_H },
          { x: u1 * VIEW_W, y: v0 * VIEW_H },
          { x: u1 * VIEW_W, y: v1 * VIEW_H },
          { x: u0 * VIEW_W, y: v1 * VIEW_H },
        ],
        dst: [artworkToView(u0, v0), artworkToView(u1, v0), artworkToView(u1, v1), artworkToView(u0, v1)],
      })
    }
  }
  return quads
}

function anchorPct(u: number, v: number, w: number, h: number): PublicFeltPoint {
  return imageNormToWrapperPct(u, v, w, h, VIEW_W / VIEW_H)
}

export function publicFeltCenterPct(w: number, h: number): PublicFeltPoint {
  const center = publicFeltCenterUV()
  return anchorPct(center.u, center.v, w, h)
}

export function publicFeltSeatPct(seat: number, _count: number, w: number, h: number): PublicFeltPoint {
  const cup = publicFeltCupUV(seat)
  return anchorPct(cup.u, cup.v, w, h)
}

function holeRotate(cup: PublicFeltPoint, center: PublicFeltPoint): number {
  const outX = cup.leftPct - center.leftPct
  const outY = cup.topPct - center.topPct
  const len = Math.hypot(outX, outY) || 1
  return (Math.atan2(outY / len, outX / len) * 180) / Math.PI + 90
}

export function publicFeltHoleLayout(
  seat: number,
  count: number,
  w: number,
  h: number,
  inward = 0.22,
): PublicFeltPoint & { rotateDeg: number } {
  const cupUV = publicFeltCupUV(seat)
  const centerUV = publicFeltCenterUV()
  const hole = {
    u: cupUV.u + (centerUV.u - cupUV.u) * inward,
    v: cupUV.v + (centerUV.v - cupUV.v) * inward,
  }
  const cup = publicFeltSeatPct(seat, count, w, h)
  const center = publicFeltCenterPct(w, h)
  return { ...anchorPct(hole.u, hole.v, w, h), rotateDeg: holeRotate(cup, center) }
}

export function publicFeltLabelPct(seat: number, w: number, h: number, outwardPx: number): PublicFeltPoint {
  const cup = publicFeltSeatPct(seat, 8, w, h)
  if (!(w > 0 && h > 0) || outwardPx === 0) return cup
  const center = publicFeltCenterPct(w, h)
  const cupX = (cup.leftPct / 100) * w
  const cupY = (cup.topPct / 100) * h
  const dx = cupX - (center.leftPct / 100) * w
  const dy = cupY - (center.topPct / 100) * h
  const len = Math.hypot(dx, dy) || 1
  return {
    leftPct: ((cupX + (dx / len) * outwardPx) / w) * 100,
    topPct: ((cupY + (dy / len) * outwardPx) / h) * 100,
  }
}

/** Far seats read a little smaller. One is the near rail. */
export function publicFeltCardScale(seatIndex: number): number {
  return 0.9 + 0.1 * mosaicStadiumCupUV(seatIndex).v
}

export function publicFeltLocate(): PublicFeltLocate {
  return { dot: publicFeltSeatPct, center: publicFeltCenterPct, hole: publicFeltHoleLayout }
}
