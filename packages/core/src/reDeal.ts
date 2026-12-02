import { balancedPhysicalSeats } from './balancedSeats'

export const RE_DEAL_EVERY_QUESTIONS = 5
export const RE_DEAL_STACK_BB = 5
export const RE_DEAL_FLAG_ID = 're-deal'

export type ReDealPlayer = {
  playerId: string
  displayName: string
  initials: string
  triviaPoints: number
  entries: number
  odds: number
  connected: boolean
}

export type ReDealSeat = {
  tableNum: number
  seatIndex: number
}

export type ReDealPlan = {
  drawNumber: number
  triggeredAfterQuestion: number
  bigBlind: number
  reentryStackChips: number
  reentryStackBB: number
  eligiblePlayers: ReDealPlayer[]
  totalEntries: number
  winnerPlayerId: string | null
  /** The unit interval used for the draw. Logged so the result can be checked. */
  roll: number
}

export type ReDealShow = ReDealPlan & {
  atMs: number
  winnerName: string | null
  winnerSeat: ReDealSeat | null
  notice: string | null
}

export type ReDealCandidate = {
  playerId: string
  displayName: string
  triviaPoints: number
  connected: boolean
  initials?: string
}

const INTRO_MS = 2_200
const ROSTER_MS = 3_200
const POOL_MS = 2_800
const DRAW_MS = 4_000
const WINNER_MS = 3_600
const RETURN_MS = 2_400
const EMPTY_MS = 4_000

export type ReDealPhase = 'intro' | 'roster' | 'pool' | 'draw' | 'winner' | 'return' | 'empty' | 'done'

export function reDealShouldRun(questionNumber: number, every = RE_DEAL_EVERY_QUESTIONS): boolean {
  const n = Math.floor(questionNumber)
  const step = Math.floor(every)
  if (n < 1 || step < 1) return false
  return n % step === 0
}

/** One entry at zero points, then one entry per whole trivia point. */
export function reDealEntries(triviaPoints: number): number {
  if (!Number.isFinite(triviaPoints) || triviaPoints <= 0) return 1
  return Math.max(1, Math.round(triviaPoints))
}

function initialsOf(name: string, given?: string): string {
  if (given && given.trim()) return given.trim().slice(0, 2).toUpperCase()
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return parts
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function planReDeal(input: {
  players: readonly ReDealCandidate[]
  random01: number
  drawNumber: number
  triggeredAfterQuestion: number
  bigBlind: number
}): ReDealPlan {
  const bigBlind = Math.max(1, Math.round(input.bigBlind))
  const eligible = input.players
    .filter((player) => player.connected && player.displayName.trim() !== '')
    .map((player) => ({
      playerId: player.playerId,
      displayName: player.displayName.trim(),
      initials: initialsOf(player.displayName, player.initials),
      triviaPoints: Math.max(0, player.triviaPoints),
      entries: reDealEntries(player.triviaPoints),
      odds: 0,
      connected: true,
    }))
  const totalEntries = eligible.reduce((sum, player) => sum + player.entries, 0)
  for (const player of eligible) {
    player.odds = totalEntries > 0 ? player.entries / totalEntries : 0
  }
  const roll = Math.min(0.999999, Math.max(0, input.random01))
  return {
    drawNumber: input.drawNumber,
    triggeredAfterQuestion: input.triggeredAfterQuestion,
    bigBlind,
    reentryStackChips: bigBlind * RE_DEAL_STACK_BB,
    reentryStackBB: RE_DEAL_STACK_BB,
    eligiblePlayers: eligible,
    totalEntries,
    winnerPlayerId: pickWeighted(eligible, roll),
    roll,
  }
}

function pickWeighted(players: readonly ReDealPlayer[], random01: number): string | null {
  const total = players.reduce((sum, player) => sum + player.entries, 0)
  if (total <= 0 || players.length === 0) return null
  let ticket = Math.floor(random01 * total)
  if (ticket >= total) ticket = total - 1
  for (const player of players) {
    if (ticket < player.entries) return player.playerId
    ticket -= player.entries
  }
  return players[players.length - 1]?.playerId ?? null
}

export function reDealPhaseAt(elapsedMs: number, hasWinner: boolean): { phase: ReDealPhase; into: number } {
  const elapsed = Math.max(0, elapsedMs)
  if (!hasWinner) {
    if (elapsed < INTRO_MS) return { phase: 'intro', into: elapsed }
    if (elapsed < INTRO_MS + EMPTY_MS) return { phase: 'empty', into: elapsed - INTRO_MS }
    return { phase: 'done', into: elapsed }
  }
  const marks: { phase: ReDealPhase; start: number; end: number }[] = [
    { phase: 'intro', start: 0, end: INTRO_MS },
    { phase: 'roster', start: INTRO_MS, end: INTRO_MS + ROSTER_MS },
    { phase: 'pool', start: INTRO_MS + ROSTER_MS, end: INTRO_MS + ROSTER_MS + POOL_MS },
    { phase: 'draw', start: INTRO_MS + ROSTER_MS + POOL_MS, end: INTRO_MS + ROSTER_MS + POOL_MS + DRAW_MS },
    { phase: 'winner', start: INTRO_MS + ROSTER_MS + POOL_MS + DRAW_MS, end: INTRO_MS + ROSTER_MS + POOL_MS + DRAW_MS + WINNER_MS },
    {
      phase: 'return',
      start: INTRO_MS + ROSTER_MS + POOL_MS + DRAW_MS + WINNER_MS,
      end: INTRO_MS + ROSTER_MS + POOL_MS + DRAW_MS + WINNER_MS + RETURN_MS,
    },
  ]
  for (const mark of marks) {
    if (elapsed < mark.end) return { phase: mark.phase, into: elapsed - mark.start }
  }
  return { phase: 'done', into: elapsed }
}

export function reDealShowMs(hasWinner: boolean): number {
  if (!hasWinner) return INTRO_MS + EMPTY_MS
  return INTRO_MS + ROSTER_MS + POOL_MS + DRAW_MS + WINNER_MS + RETURN_MS
}

type ReentryPlayer = {
  id: string
  name: string
  pointsOnly?: boolean
  bankroll: number
  ghostHostId?: string
}

/** Put a points-only player back into the chip game at the shortest table that has a chair. */
export function seatReentry<T extends ReentryPlayer>(
  tables: readonly { tableNum: number; players: readonly T[] }[],
  playerId: string,
  stack: number,
): { tableNum: number; seatIndex: number; tables: { tableNum: number; players: T[] }[] } | null {
  const home = tables.find((table) => table.players.some((player) => player.id === playerId))
  const player = home?.players.find((row) => row.id === playerId)
  if (!home || !player) return null
  const open = tables
    .map((table) => ({
      tableNum: table.tableNum,
      chips: table.players.filter((row) => row.id !== playerId && row.pointsOnly !== true && row.name.trim() !== '').length,
    }))
    .filter((table) => table.chips < 8)
    .sort((a, b) => a.chips - b.chips || a.tableNum - b.tableNum)
  const dest = open[0]
  if (!dest) return null
  const revived = {
    ...player,
    pointsOnly: false,
    bankroll: stack,
    ghostHostId: undefined,
    hasFolded: false,
    isAllIn: false,
    hand: [],
  } as T
  const next = tables.map((table) => {
    const without = table.players.filter((row) => row.id !== playerId)
    if (table.tableNum !== dest.tableNum) return { tableNum: table.tableNum, players: [...without] }
    const chips = without.filter((row) => row.pointsOnly !== true)
    const ghosts = without.filter((row) => row.pointsOnly === true)
    return { tableNum: table.tableNum, players: [...chips, revived, ...ghosts] }
  })
  const seated = next.find((table) => table.tableNum === dest.tableNum)
  const rosterIndex = seated?.players.findIndex((row) => row.id === playerId) ?? 0
  const chairs = balancedPhysicalSeats(seated?.players.length ?? 0, 8)
  const seatIndex = chairs[rosterIndex] ?? rosterIndex
  return { tableNum: dest.tableNum, seatIndex, tables: next }
}

export const RE_DEAL_PAGE_SIZE = 8
export const RE_DEAL_PAGE_MS = 1_600

/** Page through a long points board. A short list stays on page one. */
export function reDealRosterPage(
  intoMs: number,
  count: number,
  pageSize = RE_DEAL_PAGE_SIZE,
  pageMs = RE_DEAL_PAGE_MS,
): { page: number; pages: number; start: number } {
  const size = Math.max(1, Math.floor(pageSize))
  const pages = Math.max(1, Math.ceil(Math.max(0, count) / size))
  const page = pages <= 1 ? 0 : Math.floor(Math.max(0, intoMs) / Math.max(1, pageMs)) % pages
  return { page, pages, start: page * size }
}

/** Highlight index during the draw. Lands on the winner as the motion finishes. */
export function reDealHighlightIndex(progress: number, count: number, winnerIndex: number): number {
  if (count <= 1) return 0
  const t = Math.min(1, Math.max(0, progress))
  const winner = ((winnerIndex % count) + count) % count
  if (t >= 0.82) return winner
  const steps = count * 4
  return Math.floor((t / 0.82) * steps) % count
}
