import { describe, expect, it } from 'vitest'
import {
  planReDeal,
  reDealEntries,
  reDealHighlightIndex,
  reDealPhaseAt,
  reDealRosterPage,
  reDealShouldRun,
  seatReentry,
  RE_DEAL_EVERY_QUESTIONS,
  RE_DEAL_STACK_BB,
} from './reDeal'

describe('reDealShouldRun', () => {
  it('runs after every 5th question', () => {
    expect(reDealShouldRun(4)).toBe(false)
    expect(reDealShouldRun(5)).toBe(true)
    expect(reDealShouldRun(10)).toBe(true)
    expect(reDealShouldRun(0)).toBe(false)
  })

  it('uses a configurable interval', () => {
    expect(reDealShouldRun(6, 3)).toBe(true)
    expect(reDealShouldRun(5, 3)).toBe(false)
  })
})

describe('reDealEntries', () => {
  it('gives every eligible player at least one entry and more entries for more points', () => {
    expect(reDealEntries(0)).toBe(1)
    expect(reDealEntries(10)).toBe(10)
    expect(reDealEntries(10.4)).toBe(10)
    expect(reDealEntries(99.6)).toBe(100)
  })
})

describe('planReDeal', () => {
  const players = [
    { playerId: 'a', displayName: 'Ada', triviaPoints: 10, connected: true },
    { playerId: 'b', displayName: 'Bo', triviaPoints: 30, connected: true },
    { playerId: 'c', displayName: 'Cy', triviaPoints: 0, connected: false },
  ]

  it('leaves disconnected players out and weights the rest by points', () => {
    const plan = planReDeal({
      players,
      random01: 0,
      drawNumber: 1,
      triggeredAfterQuestion: 5,
      bigBlind: 100,
    })
    expect(plan.eligiblePlayers.map((row) => row.playerId)).toEqual(['a', 'b'])
    expect(plan.eligiblePlayers.map((row) => row.entries)).toEqual([10, 30])
    expect(plan.totalEntries).toBe(40)
    expect(plan.eligiblePlayers[1]?.odds).toBeCloseTo(0.75)
    expect(plan.winnerPlayerId).toBe('a')
    expect(plan.reentryStackChips).toBe(5 * 100)
    expect(plan.reentryStackBB).toBe(RE_DEAL_STACK_BB)
  })

  it('picks the heavier player when the roll falls in their share', () => {
    const plan = planReDeal({
      players,
      random01: 0.5,
      drawNumber: 2,
      triggeredAfterQuestion: 10,
      bigBlind: 200,
    })
    expect(plan.winnerPlayerId).toBe('b')
    expect(plan.reentryStackChips).toBe(1000)
  })

  it('skips the draw when nobody is eligible', () => {
    const plan = planReDeal({
      players: [{ playerId: 'c', displayName: 'Cy', triviaPoints: 40, connected: false }],
      random01: 0,
      drawNumber: 1,
      triggeredAfterQuestion: RE_DEAL_EVERY_QUESTIONS,
      bigBlind: 20,
    })
    expect(plan.winnerPlayerId).toBeNull()
    expect(plan.eligiblePlayers).toEqual([])
    expect(plan.totalEntries).toBe(0)
  })

  it('draws the only eligible player', () => {
    const plan = planReDeal({
      players: [{ playerId: 'a', displayName: 'Ada', triviaPoints: 4, connected: true }],
      random01: 0.99,
      drawNumber: 1,
      triggeredAfterQuestion: 5,
      bigBlind: 50,
    })
    expect(plan.winnerPlayerId).toBe('a')
    expect(plan.eligiblePlayers[0]?.odds).toBe(1)
  })
})

describe('reDealPhaseAt', () => {
  it('walks intro, roster, pool, draw, winner, then back', () => {
    expect(reDealPhaseAt(0, true).phase).toBe('intro')
    expect(reDealPhaseAt(2_500, true).phase).toBe('roster')
    expect(reDealPhaseAt(6_000, true).phase).toBe('pool')
    expect(reDealPhaseAt(9_000, true).phase).toBe('draw')
    expect(reDealPhaseAt(13_500, true).phase).toBe('winner')
    expect(reDealPhaseAt(17_000, true).phase).toBe('return')
    expect(reDealPhaseAt(30_000, true).phase).toBe('done')
  })

  it('keeps a short message when nobody is eligible', () => {
    expect(reDealPhaseAt(0, false).phase).toBe('intro')
    expect(reDealPhaseAt(4_000, false).phase).toBe('empty')
    expect(reDealPhaseAt(8_000, false).phase).toBe('done')
  })
})

describe('reDealRosterPage', () => {
  it('keeps a short list on one page and walks a long list', () => {
    expect(reDealRosterPage(0, 6)).toEqual({ page: 0, pages: 1, start: 0 })
    expect(reDealRosterPage(0, 12)).toEqual({ page: 0, pages: 2, start: 0 })
    expect(reDealRosterPage(1_600, 12)).toEqual({ page: 1, pages: 2, start: 8 })
    expect(reDealRosterPage(3_200, 12).page).toBe(0)
  })
})
describe('reDealHighlightIndex', () => {
  it('lands on the winner by the end of the draw', () => {
    expect(reDealHighlightIndex(1, 6, 4)).toBe(4)
    expect(reDealHighlightIndex(0, 6, 4)).toBeGreaterThanOrEqual(0)
  })
})

describe('seatReentry', () => {
  it('moves a points-only player onto the shortest table that has a chair', () => {
    const chip = (id: string) => ({ id, name: id, pointsOnly: false, bankroll: 500, hand: [] as unknown[], hasFolded: false, isAllIn: false })
    const ghost = { id: 'back', name: 'Bea', pointsOnly: true, bankroll: 0, ghostHostId: 'a', hand: [] as unknown[], hasFolded: false, isAllIn: false }
    const full = Array.from({ length: 8 }, (_, i) => chip(`t1-${i}`))
    const short = [chip('a'), chip('b'), chip('c')]
    const seated = seatReentry(
      [
        { tableNum: 1, players: [...full, ghost] },
        { tableNum: 2, players: short },
      ],
      'back',
      1500,
    )
    expect(seated?.tableNum).toBe(2)
    const moved = seated?.tables.find((table) => table.tableNum === 2)?.players.find((player) => player.id === 'back')
    expect(moved).toMatchObject({ pointsOnly: false, bankroll: 1500, ghostHostId: undefined })
    expect(seated?.tables.find((table) => table.tableNum === 1)?.players.some((player) => player.id === 'back')).toBe(false)
  })
})
