import { useId } from 'react'
import { publicFeltPaths } from './perspectiveFelt'

/** Public-table felt drawn in three-quarter view. Seats use the same projection. */
export function PerspectiveFelt({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  const paths = publicFeltPaths()
  const felt = `qhe-felt-${id}`
  const apron = `qhe-apron-${id}`
  const lip = `qhe-lip-${id}`
  const shadow = `qhe-shadow-${id}`
  return (
    <svg viewBox="0 0 1262 643" preserveAspectRatio="xMidYMid meet" className={className} aria-hidden>
      <defs>
        <linearGradient id={apron} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3a2416" />
          <stop offset="40%" stopColor="#1a0e08" />
          <stop offset="100%" stopColor="#070301" />
        </linearGradient>
        <linearGradient id={lip} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e2c08a" />
          <stop offset="100%" stopColor="#8a5a32" />
        </linearGradient>
        <linearGradient id={felt} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5ed484" />
          <stop offset="28%" stopColor="#1f9450" />
          <stop offset="100%" stopColor="#0a4e28" />
        </linearGradient>
        <filter id={shadow} x="-20%" y="-20%" width="140%" height="160%">
          <feGaussianBlur stdDeviation="12" />
        </filter>
      </defs>
      <path d={paths.apron} transform="translate(0 16)" fill="#000" opacity="0.4" filter={`url(#${shadow})`} />
      <path d={paths.apron} fill={`url(#${apron})`} stroke="#140c08" strokeWidth="2.5" />
      <path d={paths.railTop} fill={`url(#${lip})`} stroke="#f3ddb0" strokeWidth="2" />
      <path d={paths.felt} fill={`url(#${felt})`} />
      <path d={paths.felt} fill="none" stroke="#e6c27a" strokeWidth="3" />
      <path d={paths.farLight} fill="none" stroke="#f6e4b8" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}
