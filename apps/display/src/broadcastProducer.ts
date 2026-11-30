import type { DisplayVenueTileSnapshot } from '@qhe/net'
import { isVenueTileWageringPaused } from '@qhe/core'

/** The producer runs from the question until the answer is revealed. Winners stay on the floor. */
export type ProducerMode = 'question' | 'betting' | 'answering' | 'floor'

export type FeatureReason = 'host' | 'all-in' | 'pot' | 'stay' | 'open' | 'holding'

export type ProducerCut = {
  tableNum: number
  reason: FeatureReason
}

const REVEALED = new Set(['showdown', 'reveal', 'payout'])

/** Another table takes the screen when its pot is at least this much larger. */
const POT_LEAP = 1.5

function phaseOf(phase: string | null | undefined): string {
  return String(phase ?? '').trim().toLowerCase()
}

export function producerMode(input: {
  headlinePhase: string | null | undefined
  tiles: readonly { phase: string; seated: number }[]
}): ProducerMode {
  const live = input.tiles.filter((tile) => tile.seated > 0 && phaseOf(tile.phase) !== 'lobby')
  if (live.some((tile) => REVEALED.has(phaseOf(tile.phase)))) return 'floor'
  const headline = phaseOf(input.headlinePhase)
  if (headline === 'question' || headline === 'betting' || headline === 'answering') return headline
  if (live.length === 0) return 'floor'
  if (live.every((tile) => phaseOf(tile.phase) === 'question')) return 'question'
  if (live.every((tile) => phaseOf(tile.phase) === 'answering')) return 'answering'
  if (live.some((tile) => phaseOf(tile.phase) === 'betting')) return 'betting'
  return 'floor'
}

function tileHasAllIn(tile: DisplayVenueTileSnapshot): boolean {
  return (tile.seatLastBettingAction ?? []).some((action) => action === 'allIn')
}

function isOpenBetting(tile: DisplayVenueTileSnapshot): boolean {
  return phaseOf(tile.phase) === 'betting' && tile.seated > 0 && !isVenueTileWageringPaused(tile)
}

function richest(tiles: readonly DisplayVenueTileSnapshot[]): DisplayVenueTileSnapshot | null {
  let best: DisplayVenueTileSnapshot | null = null
  for (const tile of tiles) {
    if (!best || tile.pot > best.pot || (tile.pot === best.pot && tile.tableNum < best.tableNum)) best = tile
  }
  return best
}

function followStay(
  stay: DisplayVenueTileSnapshot,
  bestAllIn: DisplayVenueTileSnapshot | null,
  best: DisplayVenueTileSnapshot | null,
): ProducerCut {
  if (bestAllIn && !tileHasAllIn(stay) && bestAllIn.tableNum !== stay.tableNum) {
    return { tableNum: bestAllIn.tableNum, reason: 'all-in' }
  }
  if (best && best.tableNum !== stay.tableNum && best.pot >= stay.pot * POT_LEAP && !tileHasAllIn(stay)) {
    return { tableNum: best.tableNum, reason: 'pot' }
  }
  return { tableNum: stay.tableNum, reason: 'stay' }
}

function holdClosed(
  tiles: readonly DisplayVenueTileSnapshot[],
  stayTable: number | null,
): ProducerCut | null {
  const held = tiles.find((tile) => tile.tableNum === stayTable && tile.seated > 0)
  if (held) return { tableNum: held.tableNum, reason: 'holding' }
  const parked = richest(tiles.filter((tile) => tile.seated > 0 && phaseOf(tile.phase) === 'betting'))
  return parked ? { tableNum: parked.tableNum, reason: 'holding' } : null
}

/** Which table the broadcast stays with. Null when there is nothing to follow. */
export function produceFeature(
  tiles: readonly DisplayVenueTileSnapshot[],
  opts: { hostTable: number | null; stayTable: number | null },
): ProducerCut | null {
  if (opts.hostTable != null && tiles.some((tile) => tile.tableNum === opts.hostTable && tile.seated > 0)) {
    return { tableNum: opts.hostTable, reason: 'host' }
  }

  const open = tiles.filter(isOpenBetting)
  if (open.length === 0) return holdClosed(tiles, opts.stayTable)

  const stay = open.find((tile) => tile.tableNum === opts.stayTable)
  const bestAllIn = richest(open.filter(tileHasAllIn))
  const best = richest(open)
  if (stay) return followStay(stay, bestAllIn, best)
  if (bestAllIn) return { tableNum: bestAllIn.tableNum, reason: 'all-in' }
  if (best) return { tableNum: best.tableNum, reason: 'open' }
  return null
}
