import { MOSAIC_FELT_CENTER_UV, imageNormToWrapperPct, mosaicStadiumCupUV } from '@qhe/ui'
import { capsuleOuterBoundaryHitPx } from '../../../packages/ui/src/tableRimGeometry'

/** Camera elevation above the tabletop. Fifty-five degrees opens the cloth. */
export const PUBLIC_FELT_ELEVATION_DEG = 55

/** Shared with the table artwork so seat percentages land on this drawing. */
const VIEW_W = 1262
const VIEW_H = 643
const CAM_DISTANCE = 3.8
const PAD = 56
/** Extra scale after the camera fit. Kept near 1 so side names stay outside the rail. */
const FILL = 1.08
/** The felt is a little narrower than the current picture. Height stays put. */
const WIDTH_SCALE = 0.92
/** The artwork lies on the table. Depth matches the camera the room already accepted. */
const PLANE_D = 2
const PLANE_W = PLANE_D * (VIEW_W / VIEW_H)

/** Cards lie on the felt. This is the foreshortening of a flat card at the camera. */
export const PUBLIC_FELT_CARD_LIE = 0.82

/** Stadium rail in the artwork. Wider than it is deep, with round ends. */
const RAIL_CX = MOSAIC_FELT_CENTER_UV.u * VIEW_W
const RAIL_CY = MOSAIC_FELT_CENTER_UV.v * VIEW_H
const RAIL_HALF_W = 564.5
const RAIL_HALF_H = 262
/** Painted bumper beyond the cup line, then the letters step out in screen pixels. */
const RAIL_BUMPER_PX = 58
/** Card backs sit on the cloth, just inside the rail. */
const CARD_INWARD = 0.035
/** A wager stays on the same ray, just past the cards. */
const WAGER_INWARD = 0.16
/** Names sit this fraction of the old air gap outside the bumper. */
const NAME_GAP_SCALE = 0.7
const ALL_SEATS = [0, 1, 2, 3, 4, 5, 6, 7] as const

type XY = { x: number; y: number }
type Screen = { scale: number; originX: number; originY: number }

export type FeltWarpQuad = {
  src: [XY, XY, XY, XY]
  dst: [XY, XY, XY, XY]
}

export type PublicFeltPoint = { leftPct: number; topPct: number }

export type PublicFeltLocate = {
  /** Named players still in the chip contest, in clockwise seat order. */
  occupied: readonly number[]
  dot: (seat: number, count: number, w: number, h: number) => PublicFeltPoint
  center: (w: number, h: number) => PublicFeltPoint
  hole: (
    seat: number,
    count: number,
    w: number,
    h: number,
    inward?: number,
  ) => PublicFeltPoint & { rotateDeg: number }
  name: (seat: number, w: number, h: number, fontPx: number) => PublicFeltPoint
  wager: (seat: number, w: number, h: number) => PublicFeltPoint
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
  const x = screen.originX + point.x * screen.scale
  const y = screen.originY + point.y * screen.scale
  const cx = VIEW_W / 2
  const cy = VIEW_H / 2
  return { x: cx + (x - cx) * FILL * WIDTH_SCALE, y: cy + (y - cy) * FILL }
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

/** Drop the near edge of the picture so the bumper reads as a front face. */
function frontFace(point: XY, v: number): XY {
  const t = Math.max(0, (v - 0.88) / 0.12)
  return { x: point.x, y: point.y + t * t * 14 }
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
        dst: [
          frontFace(artworkToView(u0, v0), v0),
          frontFace(artworkToView(u1, v0), v0),
          frontFace(artworkToView(u1, v1), v1),
          frontFace(artworkToView(u0, v1), v1),
        ],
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

function seatSlot(seat: number): number {
  return ((Math.floor(seat) % 8) + 8) % 8
}

/** Players with a name who are still in the chip contest. A fold keeps the chair. */
export function publicFeltOccupiedSeats(
  names: readonly string[],
  pointsOnly?: readonly boolean[],
): number[] {
  const seats: number[] = []
  const limit = Math.min(8, names.length)
  for (let seat = 0; seat < limit; seat += 1) {
    if (!(names[seat]?.trim())) continue
    if (pointsOnly?.[seat] === true) continue
    seats.push(seat)
  }
  return seats
}

function orderedSeats(occupied?: readonly number[]): number[] {
  const source = occupied && occupied.length > 0 ? occupied : ALL_SEATS
  const unique = [...new Set(source.map((seat) => seatSlot(seat)))]
  unique.sort((a, b) => a - b)
  return unique
}

/** Even arc around the stadium, clockwise from the far rail. */
function arcFor(seat: number, occupied?: readonly number[]): number {
  const seats = orderedSeats(occupied)
  const index = seats.indexOf(seatSlot(seat))
  if (index < 0) return seatSlot(seat) / 8
  if (seats.length <= 1) return 0
  return index / seats.length
}

type RailPoint = { x: number; y: number }

function railHit(dx: number, dy: number): RailPoint {
  const hit = capsuleOuterBoundaryHitPx(RAIL_CX, RAIL_CY, RAIL_HALF_W, RAIL_HALF_H, dx, dy)
  if (!hit) return { x: RAIL_CX, y: RAIL_CY - RAIL_HALF_H }
  return { x: hit.x, y: hit.y }
}

let railSamples: RailPoint[] | null = null
let railArc: number[] | null = null

function ensureRail(): { samples: RailPoint[]; arc: number[]; total: number } {
  if (railSamples && railArc) {
    const last = railArc[railArc.length - 1] ?? 0
    return { samples: railSamples, arc: railArc, total: last }
  }
  const steps = 720
  const samples: RailPoint[] = []
  for (let i = 0; i < steps; i += 1) {
    const theta = -Math.PI / 2 + (i / steps) * Math.PI * 2
    samples.push(railHit(Math.cos(theta), Math.sin(theta)))
  }
  const arc = [0]
  for (let i = 1; i < samples.length; i += 1) {
    const prev = samples[i - 1]!
    const cur = samples[i]!
    arc.push((arc[i - 1] ?? 0) + Math.hypot(cur.x - prev.x, cur.y - prev.y))
  }
  const first = samples[0]!
  const lastPoint = samples[samples.length - 1]!
  const closing = Math.hypot(first.x - lastPoint.x, first.y - lastPoint.y)
  arc[arc.length - 1] = (arc[arc.length - 1] ?? 0) + closing
  railSamples = samples
  railArc = arc
  return { samples, arc, total: arc[arc.length - 1] ?? 1 }
}

function railAt(t: number): RailPoint {
  const { samples, arc, total } = ensureRail()
  const target = (((t % 1) + 1) % 1) * total
  let lo = 0
  let hi = arc.length - 1
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if ((arc[mid] ?? 0) < target) lo = mid
    else hi = mid - 1
  }
  return samples[lo] ?? samples[0]!
}

function inwardOf(point: RailPoint, frac: number): RailPoint {
  return {
    x: point.x + (RAIL_CX - point.x) * frac,
    y: point.y + (RAIL_CY - point.y) * frac,
  }
}

function outwardOf(point: RailPoint, px: number): RailPoint {
  const dx = point.x - RAIL_CX
  const dy = point.y - RAIL_CY
  const len = Math.hypot(dx, dy) || 1
  return { x: point.x + (dx / len) * px, y: point.y + (dy / len) * px }
}

function projectArtwork(point: RailPoint): { u: number; v: number } {
  return publicFeltProjectUV(point.x / VIEW_W, point.y / VIEW_H)
}

function seatRail(seat: number, occupied?: readonly number[]): RailPoint {
  return railAt(arcFor(seat, occupied))
}

export function publicFeltSeatPct(
  seat: number,
  _count: number,
  w: number,
  h: number,
  occupied?: readonly number[],
): PublicFeltPoint {
  const at = projectArtwork(seatRail(seat, occupied))
  return anchorPct(at.u, at.v, w, h)
}

function stepOutward(from: PublicFeltPoint, w: number, h: number, px: number): PublicFeltPoint {
  const center = publicFeltCenterPct(w, h)
  const x = (from.leftPct / 100) * w
  const y = (from.topPct / 100) * h
  const dx = x - (center.leftPct / 100) * w
  const dy = y - (center.topPct / 100) * h
  const len = Math.hypot(dx, dy) || 1
  return {
    leftPct: ((x + (dx / len) * px) / w) * 100,
    topPct: ((y + (dy / len) * px) / h) * 100,
  }
}

/** Player mark just outside the painted table. The letters stay upright. */
export function publicFeltNamePct(
  seat: number,
  w: number,
  h: number,
  fontPx: number,
  occupied?: readonly number[],
): PublicFeltPoint {
  const rail = seatRail(seat, occupied)
  const dx = rail.x - RAIL_CX
  const dy = rail.y - RAIL_CY
  const len = Math.hypot(dx, dy) || 1
  const side = Math.abs(dx / len)
  const vertical = Math.abs(dy / len)
  const diag = Math.min(side, vertical) * 2
  const bumper = RAIL_BUMPER_PX * (1 - 0.14 * diag)
  const rim = projectArtwork(outwardOf(rail, bumper))
  const atRim = anchorPct(rim.u, rim.v, w, h)
  if (!(w > 0 && h > 0)) return atRim
  const font = Math.max(0, fontPx)
  const letters = font * 0.72 + 4
  const air = Math.max(0, font * 0.62 + 8 - letters) * NAME_GAP_SCALE
  const hug = 1 - 0.34 * diag
  return keepInsidePanel(stepOutward(atRim, w, h, Math.max(6, (letters + air) * hug)), w, h, font)
}

/** Sixteen pixels at a three-table card on a 1920-wide screen, smaller on a smaller card. */
const REFERENCE_CARD_W = 760

export function publicFeltEdgeClearancePx(cardW: number): number {
  if (!(cardW > 0)) return 16
  return (16 * cardW) / REFERENCE_CARD_W
}

function keepInsidePanel(point: PublicFeltPoint, w: number, h: number, fontPx: number): PublicFeltPoint {
  const clear = publicFeltEdgeClearancePx(w)
  const halfW = Math.max(8, fontPx * 0.9)
  const halfH = Math.max(6, fontPx * 0.55)
  const minX = clear + halfW
  const maxX = Math.max(minX, w - clear - halfW)
  const minY = clear + halfH
  const maxY = Math.max(minY, h - clear - halfH)
  const rawY = (point.topPct / 100) * h
  const below = rawY > h * 0.78 ? fontPx * 0.8 : 0
  const y = Math.min(Math.max(minY, maxY - below), Math.max(minY, rawY))
  const x = Math.min(maxX, Math.max(minX, (point.leftPct / 100) * w))
  return { leftPct: (x / w) * 100, topPct: (y / h) * 100 }
}

/** Hole cards on the felt, inward from the seat, turned toward that player. */
export function publicFeltCardLayout(
  seat: number,
  w: number,
  h: number,
  occupied?: readonly number[],
): PublicFeltPoint & { rotateDeg: number } {
  const at = projectArtwork(inwardOf(seatRail(seat, occupied), CARD_INWARD))
  return {
    ...anchorPct(at.u, at.v, w, h),
    rotateDeg: holeRotate(publicFeltSeatPct(seat, 8, w, h, occupied), publicFeltCenterPct(w, h)),
  }
}

/** Wager between the cards and the pot, on the same ray. */
export function publicFeltWagerPct(
  seat: number,
  w: number,
  h: number,
  occupied?: readonly number[],
): PublicFeltPoint {
  const at = projectArtwork(inwardOf(seatRail(seat, occupied), WAGER_INWARD))
  return anchorPct(at.u, at.v, w, h)
}

function holeRotate(cup: PublicFeltPoint, center: PublicFeltPoint): number {
  const outX = cup.leftPct - center.leftPct
  const outY = cup.topPct - center.topPct
  const len = Math.hypot(outX, outY) || 1
  return (Math.atan2(outY / len, outX / len) * 180) / Math.PI + 270
}

export function publicFeltHoleLayout(
  seat: number,
  _count: number,
  w: number,
  h: number,
  _inward?: number,
  occupied?: readonly number[],
): PublicFeltPoint & { rotateDeg: number } {
  return publicFeltCardLayout(seat, w, h, occupied)
}

export function publicFeltLabelPct(
  seat: number,
  w: number,
  h: number,
  outwardPx: number,
  occupied?: readonly number[],
): PublicFeltPoint {
  const cup = publicFeltSeatPct(seat, 8, w, h, occupied)
  if (!(w > 0 && h > 0) || outwardPx === 0) return cup
  return stepOutward(cup, w, h, outwardPx)
}

/** Far seats read a little smaller. One is the near rail. */
export function publicFeltCardScale(seatIndex: number, occupied?: readonly number[]): number {
  const rail = seatRail(seatIndex, occupied)
  return 0.86 + 0.14 * (rail.y / VIEW_H)
}

export function publicFeltLocate(occupied: readonly number[] = [...ALL_SEATS]): PublicFeltLocate {
  const seated = orderedSeats(occupied)
  const dot = (seat: number, count: number, w: number, h: number) =>
    publicFeltSeatPct(seat, count, w, h, seated)
  const hole = (seat: number, count: number, w: number, h: number, inward?: number) =>
    publicFeltHoleLayout(seat, count, w, h, inward, seated)
  return {
    occupied: seated,
    dot,
    center: publicFeltCenterPct,
    hole,
    name: (seat, w, h, fontPx) => publicFeltNamePct(seat, w, h, fontPx, seated),
    wager: (seat, w, h) => publicFeltWagerPct(seat, w, h, seated),
  }
}
