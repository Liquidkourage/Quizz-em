import type { HostFeatureFlagsPayload } from '@qhe/net'

/**
 * Labs: switch new behavior on or off. Changes apply when the next hand starts, so a hand never
 * changes halfway through. Safe mode turns every flag off at once (the legacy path everywhere).
 */
export function HostFeatureFlagsPanel({
  payload,
  onFlag,
  onSafeMode,
  onSkipDraw,
}: {
  payload: HostFeatureFlagsPayload | null
  onFlag: (id: string, on: boolean) => void
  onSafeMode: (on: boolean) => void
  onSkipDraw?: () => void
}) {
  if (!payload) return <p className="text-sm text-white/60">Waiting for the server.</p>
  const { safeMode, flags } = payload
  const safeLabel = safeMode.requested
    ? safeMode.active
      ? 'Safe mode is on'
      : 'Safe mode turns on next hand'
    : safeMode.active
      ? 'Safe mode turns off next hand'
      : 'Safe mode'

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-white/15 p-3">
        <div>
          <p className="text-base font-semibold text-white">{safeLabel}</p>
          <p className="text-sm text-white/60">Use the original behavior everywhere. Applies next hand.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={safeMode.requested}
          aria-label="Safe mode"
          className="min-h-10 min-w-[4.5rem] rounded-lg border border-white/25 px-3 text-base font-semibold text-white hover:bg-white/10"
          onClick={() => onSafeMode(!safeMode.requested)}
        >
          {safeMode.requested ? 'On' : 'Off'}
        </button>
      </div>

      {flags.length === 0 ? (
        <p className="text-sm text-white/60">No experimental features right now.</p>
      ) : (
        <ul className="space-y-2">
          {flags.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 p-3">
              <div>
                <p className="text-base font-medium text-white">{f.description}</p>
                <p className="text-sm text-white/50">
                  {f.id}
                  {f.id === 're-deal' ? ' · Applies now' : f.requested !== f.active ? ' · Applies next hand' : ''}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={f.requested}
                aria-label={f.description}
                className="min-h-10 min-w-[4.5rem] rounded-lg border border-white/25 px-3 text-base font-semibold text-white hover:bg-white/10"
                onClick={() => onFlag(f.id, !f.requested)}
              >
                {f.requested ? 'On' : 'Off'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {onSkipDraw ? (
        <button
          type="button"
          className="min-h-10 rounded-lg border border-white/25 px-3 text-base font-semibold text-white hover:bg-white/10"
          onClick={onSkipDraw}
        >
          Dismiss the re-deal
        </button>
      ) : null}
    </div>
  )
}
