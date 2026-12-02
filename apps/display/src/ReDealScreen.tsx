import { useEffect, useState } from 'react'
import {
  reDealHighlightIndex,
  reDealPhaseAt,
  reDealRosterPage,
  type ReDealPhase,
  type ReDealPlayer,
  type ReDealShow,
} from '@qhe/core'
import './reDealScreen.css'

function percent(odds: number): string {
  return `${Math.max(1, Math.round(odds * 100))}%`
}

function points(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function chips(amount: number): string {
  return amount.toLocaleString('en-US')
}

function Roster({
  players,
  hotId,
  winnerId,
  fill,
  page,
  pages,
}: {
  players: readonly ReDealPlayer[]
  hotId?: string | null
  winnerId?: string | null
  fill: number
  page: number
  pages: number
}) {
  const max = Math.max(1, ...players.map((player) => player.entries))
  return (
    <>
      <div className="redeal-grid">
        {players.map((player) => (
          <article
            key={player.playerId}
            className={`redeal-card${player.playerId === hotId ? ' is-hot' : ''}${player.playerId === winnerId ? ' is-winner' : ''}`}
          >
            <div className="redeal-initials">{player.initials}</div>
            <div>
              <div className="redeal-name">{player.displayName}</div>
              <div className="redeal-meta">
                {points(player.triviaPoints)} pts · {player.entries} {player.entries === 1 ? 'entry' : 'entries'} · {percent(player.odds)}
              </div>
              <div className="redeal-bar" aria-hidden="true">
                <span style={{ width: `${Math.max(8, (player.entries / max) * 100 * fill)}%` }} />
              </div>
            </div>
          </article>
        ))}
      </div>
      {pages > 1 ? <p className="redeal-page">Page {page + 1} of {pages}</p> : null}
    </>
  )
}

export function ReDealScreen({
  draw,
  nowMs,
  frozenPhase,
}: {
  draw: ReDealShow
  nowMs: number
  frozenPhase?: ReDealPhase | null
}) {
  const live = reDealPhaseAt(nowMs - draw.atMs, draw.winnerPlayerId != null)
  const phase = frozenPhase ?? live.phase
  const into = frozenPhase ? (phase === 'draw' ? 2_200 : phase === 'pool' ? 1_400 : 900) : live.into
  if (phase === 'done') return null

  const winner = draw.eligiblePlayers.find((player) => player.playerId === draw.winnerPlayerId) ?? null
  const winnerIndex = Math.max(0, draw.eligiblePlayers.findIndex((player) => player.playerId === draw.winnerPlayerId))
  const spinning = phase === 'draw'
    ? draw.eligiblePlayers[reDealHighlightIndex(Math.min(1, into / 4_000), draw.eligiblePlayers.length, winnerIndex)]
    : null
  const spinIndex = spinning ? draw.eligiblePlayers.findIndex((player) => player.playerId === spinning.playerId) : -1
  const timed = reDealRosterPage(into, draw.eligiblePlayers.length)
  const page = phase === 'draw' && spinIndex >= 0
    ? { page: Math.floor(spinIndex / 8), pages: timed.pages, start: Math.floor(spinIndex / 8) * 8 }
    : timed
  const visible = draw.eligiblePlayers.slice(page.start, page.start + 8)
  const fill = phase === 'pool' ? Math.min(1, into / 2_200) : 1
  const pooled = Math.round(draw.totalEntries * fill)

  return (
    <section className={`redeal redeal--${phase}`} aria-label="Quizz'em re-deal">
      <p className="redeal-kicker">Quizz'em re-deal</p>
      {phase === 'intro' || phase === 'empty' ? (
        <div className="redeal-intro">
          <h2 className="redeal-title">One player earns another shot</h2>
          <p className="redeal-sub">
            Every 5 questions, one player from the points board is drawn back into poker with 5 big blinds. More points means more entries. The draw is weighted, not a reward for first place.
          </p>
          {phase === 'empty' ? <p className="redeal-empty">No eligible players for this draw.</p> : null}
          <p className="redeal-after">After question {draw.triggeredAfterQuestion}</p>
        </div>
      ) : null}

      {phase === 'roster' || phase === 'pool' ? (
        <div className="redeal-body">
          <h2 className="redeal-title redeal-title--small">In the draw</h2>
          <p className="redeal-sub">
            {pooled.toLocaleString('en-US')} of {draw.totalEntries.toLocaleString('en-US')} entries in the pool.
          </p>
          <Roster players={visible} fill={fill} page={page.page} pages={page.pages} />
        </div>
      ) : null}

      {phase === 'draw' ? (
        <div className="redeal-body">
          <h2 className="redeal-title redeal-title--small">Drawing</h2>
          <div className="redeal-drum" aria-live="polite">
            <span>{spinning?.displayName ?? '…'}</span>
          </div>
          <Roster players={visible} hotId={spinning?.playerId} fill={1} page={page.page} pages={page.pages} />
        </div>
      ) : null}

      {phase === 'winner' && winner ? (
        <div className="redeal-winner">
          <p className="redeal-kicker">Drawn</p>
          <div className="redeal-initials redeal-initials--hero">{winner.initials}</div>
          <div className="redeal-winner-name">{winner.displayName}</div>
          <div className="redeal-prize">Re-entering with 5 BB</div>
          <div className="redeal-where">
            {draw.winnerSeat
              ? `${chips(draw.reentryStackChips)} chips · Table ${draw.winnerSeat.tableNum}`
              : draw.notice}
          </div>
        </div>
      ) : null}

      {phase === 'return' ? (
        <div className="redeal-intro">
          <h2 className="redeal-title redeal-title--return">{draw.notice ?? 'Back to the tables'}</h2>
          <p className="redeal-sub">The next question is coming up.</p>
        </div>
      ) : null}
    </section>
  )
}

export function reDealFromPayload(raw: unknown): ReDealShow | null {
  if (raw == null || typeof raw !== 'object') return null
  const row = raw as ReDealShow
  if (typeof row.atMs !== 'number' || !Array.isArray(row.eligiblePlayers)) return null
  return row
}

export function reDealPreview(phase: ReDealPhase): ReDealShow {
  const rows: [string, number][] = [
    ['Ada Lane', 42],
    ['Bo Kent', 18],
    ['Cy Moss', 70],
    ['Dee Park', 9],
    ['Eve Shaw', 33],
    ['Fay Orth', 4],
    ['Gia North', 22],
    ['Hal Quinn', 15],
    ['Ivy Ross', 28],
    ['Jed Cole', 11],
  ]
  const total = rows.reduce((sum, row) => sum + row[1], 0)
  const players = rows.map(([name, score], index) => ({
    playerId: `p${index}`,
    displayName: name,
    initials: name.split(' ').map((part) => part[0]).join('').slice(0, 2),
    triviaPoints: score,
    entries: score,
    odds: score / total,
    connected: true,
  }))
  const empty = phase === 'empty'
  return {
    drawNumber: 2,
    triggeredAfterQuestion: 10,
    bigBlind: 200,
    reentryStackChips: 1000,
    reentryStackBB: 5,
    eligiblePlayers: empty ? [] : players,
    totalEntries: empty ? 0 : total,
    winnerPlayerId: empty ? null : 'p2',
    roll: 0.4,
    atMs: Date.now(),
    winnerName: empty ? null : 'Cy Moss',
    winnerSeat: empty ? null : { tableNum: 2, seatIndex: 3 },
    notice: empty ? 'No eligible players for this draw' : 'Cy Moss returns to table 2 with 1,000 chips',
  }
}

export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => setNow(Date.now()), 80)
    return () => window.clearInterval(id)
  }, [active])
  return now
}
