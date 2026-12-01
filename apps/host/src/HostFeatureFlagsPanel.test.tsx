import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { HostFeatureFlagsPayload } from '@qhe/net'
import { HostFeatureFlagsPanel } from './HostFeatureFlagsPanel'

const noop = () => {}

function payload(over: Partial<HostFeatureFlagsPayload> = {}): HostFeatureFlagsPayload {
  return {
    safeMode: { requested: false, active: false },
    flags: [
      { id: 'split-core', description: 'Use the split core modules', status: 'new', requested: true, active: false },
      { id: 'proven', description: 'Proven path', status: 'default-on', requested: true, active: true },
    ],
    ...over,
  }
}

const html = (p: HostFeatureFlagsPayload | null) =>
  renderToStaticMarkup(<HostFeatureFlagsPanel payload={p} onFlag={noop} onSafeMode={noop} />)

describe('HostFeatureFlagsPanel', () => {
  it('says nothing is experimental when there are no flags', () => {
    expect(html(payload({ flags: [] }))).toContain('No experimental features')
  })

  it('shows nothing until the server has sent the flags', () => {
    expect(html(null)).toContain('Waiting for the server')
  })

  it('lists each flag with what it does', () => {
    const out = html(payload())
    expect(out).toContain('Use the split core modules')
    expect(out).toContain('Proven path')
  })

  it('says a change waits for the next hand', () => {
    const out = html(payload())
    // Only the flag that is waiting says so; the safe-mode row has its own wording.
    expect(out.match(/· Applies next hand/g)).toHaveLength(1)
  })

  it('shows safe mode and its pending state', () => {
    expect(html(payload())).toContain('Safe mode')
    const pending = html(payload({ safeMode: { requested: true, active: false } }))
    expect(pending).toContain('Safe mode turns on next hand')
    const on = html(payload({ safeMode: { requested: true, active: true } }))
    expect(on).toContain('Safe mode is on')
  })
})
