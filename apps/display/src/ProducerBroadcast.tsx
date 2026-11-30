import { useEffect, useMemo, useState } from 'react'
import type { DisplayVenueTileSnapshot } from '@qhe/net'
import { venueTileActingSeatIndex } from '@qhe/core'
import { produceFeature, type ProducerMode } from './broadcastProducer'
import './producerBroadcast.css'

function chips(amount: number): string {
  return `$${Math.max(0, Math.round(amount)).toLocaleString('en-US')}`
}

function seatRows(tile: DisplayVenueTileSnapshot) {
  const acting = venueTileActingSeatIndex(tile)
  return tile.seatNames
    .map((name, index) => ({
      name: name.trim(),
      index,
      stack: tile.seatBankrolls?.[index] ?? 0,
      folded: tile.seatFolded?.[index] === true,
      allIn: tile.seatLastBettingAction?.[index] === 'allIn',
      acting: acting === index,
    }))
    .filter((seat) => seat.name !== '')
}

function FieldList({ tiles, featured }: { tiles: readonly DisplayVenueTileSnapshot[]; featured: number | null }) {
  const rows = [...tiles].filter((tile) => tile.seated > 0).sort((a, b) => b.pot - a.pot || a.tableNum - b.tableNum)
  return (
    <aside className="vfd-producer-field" aria-label="Every table">
      <p className="vfd-producer-kicker">Field</p>
      {rows.map((tile) => (
        <div
          key={tile.tableNum}
          className={`vfd-producer-row${
            tile.tableNum === featured ? ' is-acting' : tile.isBettingOpen === true ? '' : ' is-quiet'
          }`}
        >
          <span className="vfd-producer-row-num">{tile.tableNum}</span>
          <span>{chips(tile.pot)}</span>
        </div>
      ))}
    </aside>
  )
}

function Roster({ tile }: { tile: DisplayVenueTileSnapshot }) {
  const seats = seatRows(tile)
  return (
    <aside className="vfd-producer-roster" aria-label={`Table ${tile.tableNum} players`}>
      <p className="vfd-producer-kicker">Players</p>
      {seats.map((seat) => (
        <div
          key={seat.index}
          className={`vfd-producer-seat${seat.acting ? ' is-acting' : ''}${seat.folded ? ' is-folded' : ''}`}
        >
          <span className="vfd-producer-seat-name">{seat.name}</span>
          <span>{seat.folded ? 'Fold' : seat.allIn ? 'All in' : chips(seat.stack)}</span>
        </div>
      ))}
    </aside>
  )
}

function Arena({ tile, cutting }: { tile: DisplayVenueTileSnapshot; cutting: boolean }) {
  const seats = seatRows(tile)
  const actor = seats.find((seat) => seat.acting) ?? null
  const board = (tile.communityDigits ?? []).filter((digit) => digit >= 0 && digit <= 9).slice(0, 5)
  const slots = Array.from({ length: 5 }, (_, index) => board[index])
  const allIn = seats.some((seat) => seat.allIn)
  return (
    <div className={`vfd-producer-arena${cutting ? ' is-cut' : ''}`}>
      <div className="vfd-producer-bug">Table {tile.tableNum}</div>
      <div className="vfd-producer-pot">{chips(tile.pot + (tile.sidePot ?? 0))}</div>
      <div className="vfd-producer-board" aria-label="Public cards">
        {slots.map((digit, index) =>
          digit == null ? (
            <div key={index} className="vfd-producer-digit-slot" />
          ) : (
            <div key={index} className="vfd-producer-digit">
              {digit}
            </div>
          ),
        )}
      </div>
      {allIn ? <div className="vfd-producer-allin">All in</div> : null}
      <div className="vfd-producer-actor">
        {actor ? (
          <>
            <div className="vfd-producer-actor-name">{actor.name}</div>
            {tile.actingCallAmount != null && tile.actingCallAmount > 0 ? (
              <div className="vfd-producer-call">Call {chips(tile.actingCallAmount)}</div>
            ) : (
              <div className="vfd-producer-call">To act</div>
            )}
          </>
        ) : (
          <div className="vfd-producer-actor-name">Bets are in</div>
        )}
      </div>
    </div>
  )
}

function lockCount(tiles: readonly DisplayVenueTileSnapshot[]): { locked: number; playing: number } {
  let locked = 0
  let playing = 0
  for (const tile of tiles) {
    tile.seatNames.forEach((name, index) => {
      if (!name.trim() || tile.seatFolded?.[index] === true) return
      playing += 1
      if (tile.seatAnswerLocked?.[index] === true) locked += 1
    })
  }
  return { locked, playing }
}

function phaseLabel(mode: Exclude<ProducerMode, 'floor'>): string {
  if (mode === 'question') return 'The question'
  if (mode === 'answering') return 'Answering'
  return 'Wagering'
}

function useFeaturedTable(
  mode: Exclude<ProducerMode, 'floor'>,
  tiles: readonly DisplayVenueTileSnapshot[],
  hostTable: number | null,
) {
  const [stayTable, setStayTable] = useState<number | null>(null)
  const [cutting, setCutting] = useState(false)
  const cut = useMemo(
    () => (mode === 'betting' ? produceFeature(tiles, { hostTable, stayTable }) : null),
    [mode, tiles, hostTable, stayTable],
  )

  useEffect(() => {
    if (cut == null || cut.tableNum === stayTable) return
    setStayTable(cut.tableNum)
  }, [cut, stayTable])

  useEffect(() => {
    if (cut == null) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setCutting(true)
    const id = window.setTimeout(() => setCutting(false), 450)
    return () => window.clearTimeout(id)
  }, [cut?.tableNum])

  const featured = tiles.find((tile) => tile.tableNum === cut?.tableNum) ?? null
  return { featured, cutting }
}

function Splash({
  mode,
  question,
  seconds,
  locks,
  tableCount,
}: {
  mode: Exclude<ProducerMode, 'floor'>
  question: string | null
  seconds: number | null
  locks: { locked: number; playing: number }
  tableCount: number
}) {
  return (
    <div className="vfd-producer-splash">
      <div className="vfd-producer-kicker">{phaseLabel(mode)}</div>
      <div className="vfd-producer-splash-question">{question?.trim() || 'Get ready'}</div>
      {mode === 'answering' && seconds != null ? <div className="vfd-producer-clock">{seconds}</div> : null}
      {mode === 'answering' ? (
        <div className="vfd-producer-lock">
          {locks.locked} of {locks.playing} locked
        </div>
      ) : (
        <div className="vfd-producer-lock">{tableCount} tables</div>
      )}
    </div>
  )
}
export function ProducerBroadcast({
  mode,
  tiles,
  question,
  deadlineMs,
  hostTable,
}: {
  mode: Exclude<ProducerMode, 'floor'>
  tiles: readonly DisplayVenueTileSnapshot[]
  question: string | null
  deadlineMs: number | null
  hostTable: number | null
}) {
  const { featured, cutting } = useFeaturedTable(mode, tiles, hostTable)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (mode !== 'answering' || deadlineMs == null) return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [mode, deadlineMs])
  const seconds = deadlineMs != null ? Math.max(0, Math.ceil((deadlineMs - now) / 1000)) : null
  const locks = lockCount(tiles)
  const betting = mode === 'betting' && featured != null

  return (
    <section className="vfd-producer" aria-label="Broadcast">
      <header className="vfd-producer-top">
        <span className="vfd-producer-brand">Quizz'em</span>
        <span className="vfd-producer-phase">{phaseLabel(mode)}</span>
        <span className="vfd-producer-live">Live</span>
      </header>
      {betting && featured ? (
        <div className="vfd-producer-stage">
          <Roster tile={featured} />
          <Arena tile={featured} cutting={cutting} />
          <FieldList tiles={tiles} featured={featured.tableNum} />
        </div>
      ) : (
        <Splash
          mode={mode}
          question={question}
          seconds={seconds}
          locks={locks}
          tableCount={tiles.filter((tile) => tile.seated > 0).length}
        />
      )}
      {betting && question ? <footer className="vfd-producer-foot">{question}</footer> : null}
    </section>
  )
}
