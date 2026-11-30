import { useLayoutEffect, useRef, useState } from 'react'
import { PUBLIC_DISPLAY_HEIGHT, PUBLIC_DISPLAY_WIDTH, publicDisplayCanonFit } from './publicDisplayCanon'

/** The framed page lays the picture out at 1920×1080. This shell only scales that frame. */
export const PUBLIC_DISPLAY_CANON_FRAME = 'qhe-canon'

export function PublicDisplayCanonFrame() {
  const hostRef = useRef<HTMLDivElement>(null)
  const [src] = useState(() => window.location.href)
  const [fit, setFit] = useState(() => publicDisplayCanonFit(window.innerWidth, window.innerHeight))

  useLayoutEffect(() => {
    const host = hostRef.current
    if (!host) return
    const apply = () => {
      const next = publicDisplayCanonFit(host.clientWidth, host.clientHeight)
      setFit((prev) =>
        prev.scale === next.scale && prev.left === next.left && prev.top === next.top ? prev : next,
      )
    }
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={hostRef} style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#050806' }}>
      <iframe
        title="Quizz'em"
        name={PUBLIC_DISPLAY_CANON_FRAME}
        src={src}
        style={{
          position: 'absolute',
          width: PUBLIC_DISPLAY_WIDTH,
          height: PUBLIC_DISPLAY_HEIGHT,
          border: 0,
          background: '#050806',
          left: fit.left,
          top: fit.top,
          transform: `scale(${fit.scale})`,
          transformOrigin: 'top left',
        }}
      />
    </div>
  )
}
