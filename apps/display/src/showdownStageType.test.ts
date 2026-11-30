import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function stageCountCss(tableCount: number): string {
  const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')
  const marker = `[data-stage-table-count='${tableCount}']`
  const start = css.indexOf(marker)
  const next = css.indexOf(`[data-stage-table-count='${tableCount + 1}']`)
  return css.slice(start, next > start ? next : start + marker.length)
}

describe('winner laurel type', () => {
  it('lets a one-table winner grow with the laurel', () => {
    const css = stageCountCss(1)
    expect(css).not.toMatch(/--vfd-stage-(name|pot|diff|ledger)-size:[^;]*rem/)
  })

  it('leaves two, three, and four tables on the shared laurel scale', () => {
    for (const tableCount of [2, 3, 4]) {
      expect(stageCountCss(tableCount)).not.toMatch(/--vfd-stage-name-size:[^;]*rem/)
    }
  })
})
