import { useEffect, useRef } from 'react'
import pokerTableImg from '../../../packages/ui/src/assets/poker-table.svg'
import { publicFeltNearLip, publicFeltWarpGrid, type FeltWarpQuad } from './perspectiveFelt'

type XY = { x: number; y: number }

/** Paint one triangle of the real table picture into the perspective view. */
function paintTriangle(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  src: [XY, XY, XY],
  dst: [XY, XY, XY],
) {
  const [s0, s1, s2] = src
  const [d0, d1, d2] = dst
  const midX = (d0.x + d1.x + d2.x) / 3
  const midY = (d0.y + d1.y + d2.y) / 3
  const grow = (point: XY): XY => {
    const dx = point.x - midX
    const dy = point.y - midY
    const len = Math.hypot(dx, dy) || 1
    return { x: point.x + (dx / len) * 1.5, y: point.y + (dy / len) * 1.5 }
  }
  const clip = [grow(d0), grow(d1), grow(d2)]
  const denom = s0.x * (s1.y - s2.y) + s1.x * (s2.y - s0.y) + s2.x * (s0.y - s1.y)
  if (!(Math.abs(denom) > 0.001)) return
  const xa = (d0.x * (s1.y - s2.y) + d1.x * (s2.y - s0.y) + d2.x * (s0.y - s1.y)) / denom
  const xb = (d0.x * (s2.x - s1.x) + d1.x * (s0.x - s2.x) + d2.x * (s1.x - s0.x)) / denom
  const xc =
    (d0.x * (s1.x * s2.y - s2.x * s1.y) + d1.x * (s2.x * s0.y - s0.x * s2.y) + d2.x * (s0.x * s1.y - s1.x * s0.y)) /
    denom
  const ya = (d0.y * (s1.y - s2.y) + d1.y * (s2.y - s0.y) + d2.y * (s0.y - s1.y)) / denom
  const yb = (d0.y * (s2.x - s1.x) + d1.y * (s0.x - s2.x) + d2.y * (s1.x - s0.x)) / denom
  const yc =
    (d0.y * (s1.x * s2.y - s2.x * s1.y) + d1.y * (s2.x * s0.y - s0.x * s2.y) + d2.y * (s0.x * s1.y - s1.x * s0.y)) /
    denom
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(clip[0]!.x, clip[0]!.y)
  ctx.lineTo(clip[1]!.x, clip[1]!.y)
  ctx.lineTo(clip[2]!.x, clip[2]!.y)
  ctx.closePath()
  ctx.clip()
  ctx.transform(xa, ya, xb, yb, xc, yc)
  ctx.drawImage(img, 0, 0)
  ctx.restore()
}

function paintNearLip(ctx: CanvasRenderingContext2D) {
  const lip = publicFeltNearLip()
  const first = lip[0]
  if (!first || lip.length < 2) return
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(first.x, first.y)
  for (const point of lip.slice(1)) ctx.lineTo(point.x, point.y)
  ctx.strokeStyle = 'rgba(12, 8, 4, 0.5)'
  ctx.lineWidth = 7
  ctx.lineCap = 'round'
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)'
  ctx.shadowBlur = 8
  ctx.shadowOffsetY = 6
  ctx.stroke()
  ctx.restore()
}

function paintQuad(ctx: CanvasRenderingContext2D, img: CanvasImageSource, quad: FeltWarpQuad) {
  const [s0, s1, s2, s3] = quad.src
  const [d0, d1, d2, d3] = quad.dst
  paintTriangle(ctx, img, [s0, s1, s2], [d0, d1, d2])
  paintTriangle(ctx, img, [s0, s2, s3], [d0, d2, d3])
}

/** The original table picture, seen through the public-room camera. */
export function PerspectiveFelt({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const img = new Image()
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.imageSmoothingEnabled = true
      for (const quad of publicFeltWarpGrid(40, 24)) paintQuad(ctx, img, quad)
      paintNearLip(ctx)
    }
    img.src = pokerTableImg
  }, [])
  return (
    <div className={className}>
      <canvas
        ref={canvasRef}
        width={1262}
        height={643}
        className="h-full w-full object-contain"
        style={{ filter: 'drop-shadow(0 16px 14px rgba(0,0,0,0.5))' }}
        aria-hidden
      />
    </div>
  )
}
