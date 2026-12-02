import type { GameState } from '@qhe/core'
import {
  planReDeal,
  publicSeatInitials,
  reDealShowMs,
  seatReentry,
  type ReDealShow,
} from '@qhe/core'

const showing = new Map<string, ReDealShow>()
const drawCount = new Map<string, number>()

export function currentReDeal(venueCode: string, now = Date.now()): ReDealShow | null {
  const vn = venueCode.trim().toUpperCase()
  const row = showing.get(vn)
  if (!row) return null
  if (now - row.atMs > reDealShowMs(row.winnerPlayerId != null) + 1_200) {
    showing.delete(vn)
    return null
  }
  return row
}

export function clearReDeal(venueCode: string): void {
  showing.delete(venueCode.trim().toUpperCase())
}

export function rememberReDeal(venueCode: string, show: ReDealShow): void {
  showing.set(venueCode.trim().toUpperCase(), show)
}

export function nextReDealNumber(venueCode: string): number {
  const vn = venueCode.trim().toUpperCase()
  const next = (drawCount.get(vn) ?? 0) + 1
  drawCount.set(vn, next)
  return next
}

/** Build the draw and the seating change. The caller writes the tables back. */
export function composeVenueReDeal(input: {
  venueCode: string
  questionNumber: number
  bigBlind: number
  tables: readonly { tableNum: number; players: GameState['players'] }[]
  connected: (playerId: string) => boolean
  now?: number
}): { show: ReDealShow; tables: { tableNum: number; players: GameState['players'] }[] } {
  const now = input.now ?? Date.now()
  const players = input.tables.flatMap((table) =>
    table.players
      .filter((player) => player.pointsOnly === true && player.name.trim() !== '' && !player.id.startsWith('vp:'))
      .map((player) => ({
        playerId: player.id,
        displayName: player.name.trim(),
        triviaPoints: player.answerPoints ?? 0,
        connected: input.connected(player.id),
        initials: publicSeatInitials(player.name),
      })),
  )
  const plan = planReDeal({
    players,
    random01: Math.random(),
    drawNumber: nextReDealNumber(input.venueCode),
    triggeredAfterQuestion: input.questionNumber,
    bigBlind: input.bigBlind,
  })
  let tables = input.tables.map((table) => ({ tableNum: table.tableNum, players: [...table.players] }))
  let winnerSeat: ReDealShow['winnerSeat'] = null
  let notice: string | null = plan.winnerPlayerId == null ? 'No eligible players for this draw' : null
  const winner = plan.eligiblePlayers.find((row) => row.playerId === plan.winnerPlayerId) ?? null
  if (winner && !input.connected(winner.playerId)) {
    notice = 'The drawn player left before they could sit.'
  } else if (winner) {
    const seated = seatReentry(tables, winner.playerId, plan.reentryStackChips)
    if (!seated) {
      notice = 'Every table is full, so the draw could not seat a player.'
    } else {
      tables = seated.tables
      winnerSeat = { tableNum: seated.tableNum, seatIndex: seated.seatIndex }
      notice = `${winner.displayName} returns to table ${seated.tableNum} with ${plan.reentryStackChips.toLocaleString('en-US')} chips`
    }
  }
  const show: ReDealShow = {
    ...plan,
    atMs: now,
    winnerName: winner?.displayName ?? null,
    winnerSeat,
    notice,
  }
  rememberReDeal(input.venueCode, show)
  console.log(
    JSON.stringify({
      reDeal: true,
      venue: input.venueCode.trim().toUpperCase(),
      question: input.questionNumber,
      roll: plan.roll,
      totalEntries: plan.totalEntries,
      winnerPlayerId: plan.winnerPlayerId,
      table: winnerSeat?.tableNum ?? null,
      entries: plan.eligiblePlayers.map((row) => ({ id: row.playerId, entries: row.entries, odds: Number(row.odds.toFixed(4)) })),
    }),
  )
  return { show, tables }
}
