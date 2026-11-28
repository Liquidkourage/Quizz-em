import { imageNormToWrapperPct } from '@qhe/ui'

/** Camera elevation above the tabletop. Forty degrees is inside the 38–42 brief. */
export const PUBLIC_FELT_ELEVATION_DEG = 40

/** Shared with the table artwork so seat percentages land on this drawing. */
const VIEW_W = 1262
const VIEW_H = 643
const CAM_DISTANCE = 4.05
const CAP_R = 1
const FLAT = 0.42
const RAIL_W = 0.1
const APRON_H = 0.28
const PAD = 18
const CORNER_ARC = (15 * Math.PI) / 180

/** Cards lie back with the felt, still tall enough to read. */
export const PUBLIC_FELT_CARD_LIE = 0.86

type XZ = { x: number; z: number; nx: number; nz: number }
type XY = { x: number; y: number }
type Screen = { scale: number; originX: number; originY: number }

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

type Frame = {
  screen: Screen
  felt: XY[]
  outerTop: XY[]
  apron: XY[]
  samples: XZ[]
}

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

function feltRim(): XZ[] {
  const pts: XZ[] = []
  const flatSteps = 8
  const arcSteps = 18
  for (let i = 0; i <= flatSteps; i++) {
    const x = -FLAT + (2 * FLAT * i) / flatSteps
    pts.push({ x, z: -CAP_R, nx: 0, nz: -1 })
  }
  for (let i = 1; i <= arcSteps; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / arcSteps
    pts.push(capPoint(FLAT, a))
  }
  for (let i = 1; i <= flatSteps; i++) {
    const x = FLAT - (2 * FLAT * i) / flatSteps
    pts.push({ x, z: CAP_R, nx: 0, nz: 1 })
  }
  for (let i = 1; i < arcSteps; i++) {
    const a = Math.PI / 2 + (Math.PI * i) / arcSteps
    pts.push(capPoint(-FLAT, a))
  }
  return pts
}

function capPoint(cx: number, angle: number): XZ {
  const nx = Math.cos(angle)
  const nz = Math.sin(angle)
  return { x: cx + CAP_R * nx, z: CAP_R * nz, nx, nz }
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

function apronDrop(nz: number): number {
  return APRON_H * Math.pow(Math.max(0, nz), 1.2)
}

let frameCache: Frame | null = null

function frame(): Frame {
  if (frameCache) return frameCache
  const samples = feltRim()
  const projected = samples.map((sample) => {
    const felt = project(sample.x, 0, sample.z)
    const ox = sample.x + sample.nx * RAIL_W
    const oz = sample.z + sample.nz * RAIL_W
    return {
      sample,
      felt,
      outerTop: project(ox, 0, oz),
      apron: project(ox, -apronDrop(sample.nz), oz),
    }
  })
  const screen = fit(projected.flatMap((row) => [row.outerTop, row.apron]))
  frameCache = {
    screen,
    samples,
    felt: projected.map((row) => place(row.felt, screen)),
    outerTop: projected.map((row) => place(row.outerTop, screen)),
    apron: projected.map((row) => place(row.apron, screen)),
  }
  return frameCache
}

function seatOnFelt(seatIndex: number): { x: number; z: number } {
  const seat = ((Math.floor(seatIndex) % 8) + 8) % 8
  const side = Math.sin(CORNER_ARC)
  const along = Math.cos(CORNER_ARC)
  if (seat === 0) return { x: 0, z: -CAP_R }
  if (seat === 4) return { x: 0, z: CAP_R }
  if (seat === 2) return { x: FLAT + CAP_R, z: 0 }
  if (seat === 6) return { x: -(FLAT + CAP_R), z: 0 }
  if (seat === 1) return { x: FLAT + CAP_R * side, z: -CAP_R * along }
  if (seat === 3) return { x: FLAT + CAP_R * side, z: CAP_R * along }
  if (seat === 5) return { x: -(FLAT + CAP_R * side), z: CAP_R * along }
  return { x: -(FLAT + CAP_R * side), z: -CAP_R * along }
}

function tableToView(x: number, z: number, y = 0): XY {
  return place(project(x, y, z), frame().screen)
}

function viewToUV(point: XY): { u: number; v: number } {
  return { u: point.x / VIEW_W, v: point.y / VIEW_H }
}

function pathOf(points: XY[]): string {
  const [first, ...rest] = points
  if (!first) return ''
  const head = `M ${first.x.toFixed(1)} ${first.y.toFixed(1)}`
  const body = rest.map((point) => `L ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ')
  return `${head} ${body} Z`
}

export function publicFeltCenterUV(): { u: number; v: number } {
  return viewToUV(tableToView(0, 0))
}

export function publicFeltCupUV(seatIndex: number): { u: number; v: number } {
  const seat = seatOnFelt(seatIndex)
  return viewToUV(tableToView(seat.x, seat.z))
}

function span(a: XY, b: XY): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** Far lip, near apron, and the felt widths the drawing actually uses. */
export function publicFeltMetrics(): {
  farLip: number
  nearApron: number
  farWidth: number
  nearWidth: number
} {
  const drawn = frame()
  const far = drawn.samples.findIndex((sample) => Math.abs(sample.x) < 0.001 && sample.z < 0)
  const near = drawn.samples.findIndex((sample) => Math.abs(sample.x) < 0.001 && sample.z > 0)
  const farEnd = tableToView(FLAT + CAP_R, -CAP_R)
  const farStart = tableToView(-(FLAT + CAP_R), -CAP_R)
  const nearEnd = tableToView(FLAT + CAP_R, CAP_R)
  const nearStart = tableToView(-(FLAT + CAP_R), CAP_R)
  return {
    farLip: span(drawn.felt[far] ?? drawn.felt[0]!, drawn.outerTop[far] ?? drawn.outerTop[0]!),
    nearApron: span(drawn.felt[near] ?? drawn.felt[0]!, drawn.apron[near] ?? drawn.apron[0]!),
    farWidth: span(farStart, farEnd),
    nearWidth: span(nearStart, nearEnd),
  }
}

export function publicFeltPaths(): { apron: string; railTop: string; felt: string; farLight: string } {
  const drawn = frame()
  const far = drawn.felt.filter((_, index) => (drawn.samples[index]?.z ?? 0) < -0.72)
  const [first, ...rest] = far
  const farLight = first
    ? `M ${first.x.toFixed(1)} ${first.y.toFixed(1)} ${rest.map((point) => `L ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ')}`
    : ''
  return {
    apron: pathOf(drawn.apron),
    railTop: pathOf(drawn.outerTop),
    felt: pathOf(drawn.felt),
    farLight,
  }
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
  const depth = (seatOnFelt(seatIndex).z + CAP_R) / (2 * CAP_R)
  return 0.9 + 0.1 * depth
}

export function publicFeltLocate(): PublicFeltLocate {
  return { dot: publicFeltSeatPct, center: publicFeltCenterPct, hole: publicFeltHoleLayout }
}
