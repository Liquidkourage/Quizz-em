import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { DisplayLayoutPayload, DisplayVenueWallSnapshot } from '@qhe/net'
import {
  connect,
  onDisplayLayout,
  onDisplayMosaicPreview,
  onDisplayReleased,
  onDisplayVenueAssigned,
  onDisplayVenueSnapshot,
  onSocketConnectionStatus,
  getSocketConnectionStatus,
  startDisplayConnectionKeepalive,
  subscribeDisplayLayoutLocal,
  type SocketConnectionStatus,
} from '@qhe/net'
import { VENUE_NUMBERED_TABLE_MAX } from '@qhe/core'
import { displayScreenLabel, persistDisplayVenue } from './displaySession'
import { readUrlLayoutBootstrap } from './displayUrlParams'
import AudienceWelcomeWall from './AudienceWelcomeWall.tsx'
import VenueEightTablesPreview from './VenueEightTablesPreview.tsx'
import VenueSeatingChart from './VenueSeatingChart.tsx'
import VenueLeaderboardWall from './VenueLeaderboardWall.tsx'
import VenueSeatingRulesWall from './VenueSeatingRulesWall.tsx'
import EventOverviewWall from './EventOverviewWall.tsx'
import { buildVenueWallTileRows, venueWallHasLiveTiles, venueWallShowSeatingChart } from './venueWallModel.ts'
import { recordServerClockSample } from './serverClock'
import { useVenueWallAutoView } from './useVenueWallAutoView'
import { hostPinnedAudienceView, hostWantsJoinWall, questionCoversTheFloor, resolveAudienceWallView, venueWallFloorIsLive } from './venueWallAutoView.ts'
import { PublicQuestionScreen } from './PublicQuestionScreen.tsx'
import { ProducerBroadcast } from './ProducerBroadcast.tsx'
import { producerMode } from './broadcastProducer.ts'
import VenueBustAnnouncement from './VenueBustAnnouncement.tsx'
import VenueBlindChange, { blindChangeFromPayload, questionYieldsToBlinds } from './VenueBlindChange.tsx'
import VenueSeatingAnnouncement from './VenueSeatingAnnouncement.tsx'
import { useVenueBustAnnouncement } from './useVenueBustAnnouncement'
import { venueWallScoreLists } from './venueLeaderboard'
import {
  normalizeLastHandSeating,
  payoutBustsShareTheSeatingCard,
  useVenueSeatingAnnouncement,
} from './useVenueSeatingAnnouncement'
import { useVenueAnswerReveal } from './useVenueAnswerReveal'
import VenueAnswerRevealOverlay from './VenueAnswerRevealOverlay.tsx'
import VenueEndgameCard from './VenueEndgameCard.tsx'
import { endgameCoversFloor, endgameScoreRows, endgameWinnerFields, venueEndgameTriviaTop, venueEndgameWinner } from './venueEndgame'
import { mosaicCosmeticWall, mosaicPreviewCountFromSearch } from './mosaicCosmeticPreview'

function normalizeVenueWallTiles(
  tiles: DisplayVenueWallSnapshot['tiles'] | undefined
): DisplayVenueWallSnapshot['tiles'] | null {
  if (tiles === undefined) return null
  if (!Array.isArray(tiles)) return null
  if (tiles.length === 0) return []
  const byNum = new Map<number, DisplayVenueWallSnapshot['tiles'][number]>()
  for (const t of tiles) {
    if (
      t != null &&
      typeof t.tableNum === 'number' &&
      Number.isInteger(t.tableNum) &&
      t.tableNum >= 1 &&
      t.tableNum <= VENUE_NUMBERED_TABLE_MAX
    ) {
      byNum.set(t.tableNum, t)
    }
  }
  return [...byNum.keys()].sort((a, b) => a - b).map((n) => byNum.get(n)!)
}

function venueOverviewFocusOff(l: DisplayLayoutPayload) {
  return l.focusTable == null
}

type DisplayRouterProps = {
  venueCode: string
  /** Pairing already joined DISPLAY:{venue} on this tab's socket — first connect skips teardown */
  pairingBootstrap?: boolean
  /** Host sent this TV back to the pairing screen. */
  onReleased?: () => void
  /** Host set a new room code. This screen follows it. */
  onVenueCode?: (venueCode: string) => void
}

/**
 * Host-driven `displayLayout` plus venue snapshot. **`VenueEightTablesPreview`** — aerial floor grid of all
 * populated tables and a stacks leaderboard strip (no single-table hero).
 */
export default function DisplayRouter({
  venueCode,
  pairingBootstrap = false,
  onReleased,
  onVenueCode,
}: DisplayRouterProps) {
  const [layout, setLayout] = useState<DisplayLayoutPayload>(() => {
    if (pairingBootstrap) {
      return { layout: 'venueWall', focusTable: null, wallView: 'floor' }
    }
    return typeof window !== 'undefined'
      ? readUrlLayoutBootstrap()
      : ({ layout: 'venueWall', focusTable: null, wallView: 'floor' } satisfies DisplayLayoutPayload)
  })

  const layoutRef = useRef(layout)
  layoutRef.current = layout

  const [venueWall, setVenueWall] = useState<DisplayVenueWallSnapshot | null>(null)
  const [mosaicPreviewCount, setMosaicPreviewCount] = useState<number | null>(() =>
    import.meta.env.DEV && typeof window !== 'undefined'
      ? mosaicPreviewCountFromSearch(window.location.search)
      : null,
  )
  const mosaicPreviewWall = useMemo(
    () => (mosaicPreviewCount == null ? null : mosaicCosmeticWall(mosaicPreviewCount)),
    [mosaicPreviewCount],
  )
  const [mosaicForcedByHost, setMosaicForcedByHost] = useState(false)
  const venueMosaicWasShownRef = useRef(false)
  const prevAudienceWelcomeRef = useRef<boolean | undefined>(undefined)

  /** All layouts are venue wall; legacy `singleTable` payloads are normalized server-side. */
  const onVenueWallLayout = true
  const tileRows = useMemo(() => buildVenueWallTileRows(venueWall), [venueWall])
  const hasFloorTables = venueWallHasLiveTiles(venueWall)
  /** Hide join hero once the floor is live (tile phase or server headline — keeps every TV in sync). */
  const venueFloorIsLive = useMemo(
    () => hasFloorTables && venueWallFloorIsLive(tileRows, venueWall?.headlinePhase ?? null),
    [hasFloorTables, tileRows, venueWall?.headlinePhase],
  )
  const hostWallView = layout.wallView ?? 'floor'
  const hostLesson = hostWallView === 'rules' || hostWallView === 'event' ? hostWallView : null
  const hostPinnedRules = onVenueWallLayout && hostLesson != null
  /**
   * Until the first venue snapshot arrives, `venueWall` is null — treat that as briefing so we never
   * flash `VenueEightTablesPreview` rehearsal tiles before `AudienceWelcomeWall` (TV pair / cold load).
   * Stay on the QR welcome screen until the server sends populated table tiles — never show an empty floor.
   */
  const audienceBriefing =
    onVenueWallLayout &&
    !hostPinnedRules &&
    (hostWantsJoinWall(hostWallView) ||
      venueWall === null ||
      !hasFloorTables ||
      (venueWall.showAudienceWelcome !== false && !mosaicForcedByHost && !venueFloorIsLive))

  const autoWallView = useVenueWallAutoView(hostPinnedRules ? null : venueWall)
  const wallView = resolveAudienceWallView(hostWallView, autoWallView)
  const hostWantsSeatingChart = hostWallView === 'seating-chart'
  const lastHandBusts = venueWall?.lastHandBusts ?? []
  const showHostBusts =
    onVenueWallLayout && hostWallView === 'busts' && lastHandBusts.length > 0
  const isLeaderboardView = wallView === 'leaderboard' || wallView === 'leaderboard-trivia'
  const autoSeatingChart =
    !hostPinnedAudienceView(hostWallView) &&
    !mosaicForcedByHost &&
    !isLeaderboardView &&
    wallView !== 'rules' &&
    wallView !== 'event' &&
    venueWallShowSeatingChart(venueWall, tileRows, venueWall?.serverNowMs ?? Date.now())
  const questionFullScreen =
    venueWall != null && questionCoversTheFloor(venueWall.tiles, venueWall.headlineQuestionText)
  const showQuestionScreen =
    questionFullScreen && !hostPinnedAudienceView(hostWallView) && !audienceBriefing && !showHostBusts
  const showSeatingChart =
    onVenueWallLayout &&
    !audienceBriefing &&
    !showHostBusts &&
    !showQuestionScreen &&
    hasFloorTables &&
    (hostWantsSeatingChart || autoSeatingChart)
  const showRules = onVenueWallLayout && !showHostBusts && hostWallView === 'rules'
  const showEvent = onVenueWallLayout && !showHostBusts && hostWallView === 'event'
  const showLeaderboard =
    onVenueWallLayout &&
    !audienceBriefing &&
    !showSeatingChart &&
    !showHostBusts &&
    !showRules &&
    !showEvent &&
    hasFloorTables &&
    isLeaderboardView &&
    venueWall != null
  const leaderboardTrophyMode =
    hostWallView === 'leaderboard-trivia'
      ? ('trivia' as const)
      : hostWallView === 'leaderboard'
        ? ('chips' as const)
        : ('dual' as const)

  /** Reconnect only when venue or host spotlight changes — not when toggling floor ↔ leaderboard. */
  const connectFingerprint = `${venueCode}:focus:${layout.focusTable ?? 'none'}`
  const [connectionStatus, setConnectionStatus] = useState<SocketConnectionStatus>(() =>
    getSocketConnectionStatus(),
  )

  useEffect(() => onSocketConnectionStatus(setConnectionStatus), [])

  useEffect(() => {
    persistDisplayVenue(venueCode)
  }, [venueCode])

  useEffect(() => {
    if (!onReleased) return
    return onDisplayReleased(onReleased)
  }, [onReleased])

  useEffect(() => {
    return onDisplayVenueAssigned(({ venueCode: next }) => {
      const code = next.trim().toUpperCase()
      if (!code || code === venueCode.trim().toUpperCase()) return
      onVenueCode?.(code)
    })
  }, [onVenueCode, venueCode])

  useEffect(() => {
    const hostFocus = layout.focusTable
    /** Socket table id is legacy; venue wall mode does not pin a felt unless the host spotlighted one. */
    const tableForHello = '1'

    function handleDisplayLayout(next: DisplayLayoutPayload) {
      const merged: DisplayLayoutPayload = {
        ...next,
        wallView: next.wallView ?? layoutRef.current.wallView ?? 'floor',
      }
      layoutRef.current = merged
      setLayout(merged)
    }

    function handleLocalLayoutRelay(next: DisplayLayoutPayload) {
      handleDisplayLayout(next)
      if (venueOverviewFocusOff(next)) setMosaicForcedByHost(true)
    }

    const disconnectSock = connect('display', displayScreenLabel(), venueCode, tableForHello, {
      displayVenueWall: true,
      /** Only explicit host spotlight — never auto-derived hottest table (avoids sticky table 1). */
      displayFocusTable: hostFocus,
    })

    const offDisplay = onDisplayLayout(handleDisplayLayout)
    const offLocal = subscribeDisplayLayoutLocal(handleLocalLayoutRelay)
    const stopKeepalive = startDisplayConnectionKeepalive()

    return () => {
      stopKeepalive()
      offDisplay()
      offLocal()
      disconnectSock()
    }
  }, [connectFingerprint, venueCode])

  useEffect(() => {
    if (!venueWall) {
      prevAudienceWelcomeRef.current = undefined
      return
    }
    const show = venueWall.showAudienceWelcome !== false
    const prev = prevAudienceWelcomeRef.current
    if (prev === false && show === true) {
      setMosaicForcedByHost(false)
    }
    prevAudienceWelcomeRef.current = show
  }, [venueWall])

  useEffect(() => {
    const unsub = onDisplayVenueSnapshot((payload) => {
      const tiles = normalizeVenueWallTiles(payload?.tiles)
      if (tiles == null) return
      const p = payload as Partial<DisplayVenueWallSnapshot>
      /** Latch server-time skew first so the countdown reads the correct anchor on the very next render. */
      recordServerClockSample(p.serverNowMs ?? null)
      const scores = venueWallScoreLists(p)
      const next: DisplayVenueWallSnapshot = {
        tiles,
        pointsStandings: scores.pointsStandings,
        triviaField: scores.triviaField,
        chipLeaders: scores.chipLeaders,
        restLeaders: scores.restLeaders,
        ...endgameWinnerFields(payload),
        headlineQuestionText: p.headlineQuestionText ?? null,
        headlineQuestionAnswer:
          typeof p.headlineQuestionAnswer === 'number' && Number.isFinite(p.headlineQuestionAnswer)
            ? p.headlineQuestionAnswer
            : null,
        headlineAnswerComposition: Array.isArray(p.headlineAnswerComposition)
          ? p.headlineAnswerComposition
          : null,
        answerDeadlineMs: p.answerDeadlineMs ?? null,
        answerSubmitCount:
          typeof p.answerSubmitCount === 'number' && Number.isFinite(p.answerSubmitCount)
            ? Math.max(0, Math.floor(p.answerSubmitCount))
            : null,
        answerEligibleCount:
          typeof p.answerEligibleCount === 'number' && Number.isFinite(p.answerEligibleCount)
            ? Math.max(0, Math.floor(p.answerEligibleCount))
            : null,
        headlineTableNum:
          typeof p.headlineTableNum === 'number' && Number.isFinite(p.headlineTableNum)
            ? Math.floor(p.headlineTableNum)
            : null,
        headlinePhase: typeof p.headlinePhase === 'string' ? p.headlinePhase : null,
        setlistCueNumber:
          typeof p.setlistCueNumber === 'number' && Number.isFinite(p.setlistCueNumber)
            ? Math.floor(p.setlistCueNumber)
            : null,
        setlistCueTotal:
          typeof p.setlistCueTotal === 'number' && Number.isFinite(p.setlistCueTotal)
            ? Math.floor(p.setlistCueTotal)
            : null,
        venueSmallBlind:
          typeof p.venueSmallBlind === 'number' && Number.isFinite(p.venueSmallBlind)
            ? Math.floor(p.venueSmallBlind)
            : null,
        venueBigBlind:
          typeof p.venueBigBlind === 'number' && Number.isFinite(p.venueBigBlind)
            ? Math.floor(p.venueBigBlind)
            : null,
        blindLevelNumber:
          typeof p.blindLevelNumber === 'number' && Number.isFinite(p.blindLevelNumber)
            ? Math.floor(p.blindLevelNumber)
            : null,
        blindLevelCount:
          typeof p.blindLevelCount === 'number' && Number.isFinite(p.blindLevelCount)
            ? Math.floor(p.blindLevelCount)
            : null,
        handsUntilNextBlindLevel:
          typeof p.handsUntilNextBlindLevel === 'number' && Number.isFinite(p.handsUntilNextBlindLevel)
            ? Math.floor(p.handsUntilNextBlindLevel)
            : null,
        serverNowMs: typeof p.serverNowMs === 'number' ? p.serverNowMs : undefined,
        lobbyPlayerCount:
          typeof p.lobbyPlayerCount === 'number' ? p.lobbyPlayerCount : 0,
        totalSeatedAtTables:
          typeof p.totalSeatedAtTables === 'number' ? p.totalSeatedAtTables : 0,
        venueLiveTableCount:
          typeof p.venueLiveTableCount === 'number' && Number.isFinite(p.venueLiveTableCount)
            ? Math.floor(p.venueLiveTableCount)
            : null,
        venueChipSurvivorCount:
          typeof p.venueChipSurvivorCount === 'number' && Number.isFinite(p.venueChipSurvivorCount)
            ? Math.floor(p.venueChipSurvivorCount)
            : null,
        venueHandsUntilShuffle:
          typeof p.venueHandsUntilShuffle === 'number' && Number.isFinite(p.venueHandsUntilShuffle)
            ? Math.floor(p.venueHandsUntilShuffle)
            : null,
        venueShuffleEveryHands:
          typeof p.venueShuffleEveryHands === 'number' && Number.isFinite(p.venueShuffleEveryHands)
            ? Math.floor(p.venueShuffleEveryHands)
            : null,
        venueHeld: p.venueHeld === true,
        venueShuffleHeld: p.venueShuffleHeld === true,
        /** Older servers never sent this — keep briefing until reconnect to a newer build. */
        showAudienceWelcome: p.showAudienceWelcome !== false,
        seatingChartPinnedUntilMs:
          typeof p.seatingChartPinnedUntilMs === 'number' && Number.isFinite(p.seatingChartPinnedUntilMs)
            ? Math.floor(p.seatingChartPinnedUntilMs)
            : null,
        lastHandBusts: Array.isArray(p.lastHandBusts) ? p.lastHandBusts : undefined,
        lastHandEndMs:
          typeof p.lastHandEndMs === 'number' && Number.isFinite(p.lastHandEndMs)
            ? Math.floor(p.lastHandEndMs)
            : null,
        venueHandsCompleted:
          typeof p.venueHandsCompleted === 'number' && Number.isFinite(p.venueHandsCompleted)
            ? Math.max(0, Math.floor(p.venueHandsCompleted))
            : null,
        lastHandSeating: normalizeLastHandSeating(p.lastHandSeating),
        blindChange: blindChangeFromPayload(p.blindChange),
      }
      setVenueWall(next)
    })
    return () => unsub()
  }, [connectFingerprint])

  useEffect(() => {
    return onDisplayMosaicPreview((payload) => {
      const count = payload?.tableCount
      setMosaicPreviewCount(typeof count === 'number' ? count : null)
    })
  }, [])

  useEffect(() => {
    if (onVenueWallLayout && !audienceBriefing && !showSeatingChart && !showLeaderboard && venueWall != null) {
      venueMosaicWasShownRef.current = true
    }
  }, [onVenueWallLayout, audienceBriefing, showSeatingChart, showLeaderboard, venueWall])

  const showBriefingHero = audienceBriefing
  const showVenueMosaicShell =
    onVenueWallLayout &&
    hasFloorTables &&
    !audienceBriefing &&
    !showSeatingChart &&
    !showLeaderboard &&
    !showRules &&
    !showEvent &&
    !showQuestionScreen

  const producerTiles = mosaicPreviewWall?.tiles ?? tileRows
  const producerHeadline = mosaicPreviewWall?.headlinePhase ?? venueWall?.headlinePhase ?? null
  const broadcastMode = producerMode({ headlinePhase: producerHeadline, tiles: producerTiles })
  const showProducer =
    broadcastMode !== 'floor' &&
    !showSeatingChart &&
    !showLeaderboard &&
    !showRules &&
    !showEvent &&
    !showHostBusts &&
    producerTiles.some((tile) => tile.seated > 0) &&
    (mosaicPreviewWall != null || !audienceBriefing)

  const answerReveal = useVenueAnswerReveal(
    showVenueMosaicShell && !showHostBusts ? venueWall : null,
  )
  const audienceWall = audienceBriefing ? null : venueWall
  const payoutMoves = useVenueSeatingAnnouncement(audienceWall)
  const payoutBusts = useVenueBustAnnouncement(
    audienceWall,
    payoutBustsShareTheSeatingCard(audienceWall?.lastHandSeating),
  )
  const endgameWinner = venueEndgameWinner(audienceWall)
  const endgameScores = venueEndgameTriviaTop(endgameScoreRows(audienceWall))
  const showEndgame = endgameCoversFloor(endgameWinner, {
    elimination: showHostBusts || payoutBusts.visible || payoutMoves.visible,
    answer: answerReveal.visible,
    scores: hostWallView === 'leaderboard-trivia',
  })

  const showConnBadge = connectionStatus !== 'connected'
  const blindAt = venueWall?.blindChange?.atMs ?? null
  const [blindFinishedAt, setBlindFinishedAt] = useState<number | null>(null)
  const finishBlinds = useCallback((atMs: number) => setBlindFinishedAt(atMs), [])
  const showQuestionNow = showQuestionScreen && !questionYieldsToBlinds(showQuestionScreen, blindAt, blindFinishedAt)

  return (
    <>
    <VenueBlindChange notice={venueWall?.blindChange ?? null} onFinished={finishBlinds} />
    <AnimatePresence>
      {showHostBusts ? (
        <VenueBustAnnouncement key="venue-bust-announcement" busts={lastHandBusts} />
      ) : null}
      {payoutBusts.visible && !showHostBusts ? (
        <VenueBustAnnouncement key="payout-busts" busts={payoutBusts.busts} timed />
      ) : null}
      {payoutMoves.visible && payoutMoves.seating ? (
        <VenueSeatingAnnouncement
          key="payout-moves"
          seating={payoutMoves.seating}
          busts={payoutMoves.busts}
        />
      ) : null}
      {answerReveal.visible && answerReveal.payload ? (
        <VenueAnswerRevealOverlay
          key={`answer-reveal-${answerReveal.payload.answer}`}
          payload={answerReveal.payload}
        />
      ) : null}
      {showEndgame && endgameWinner ? (
        <VenueEndgameCard key="venue-endgame" winner={endgameWinner} scores={endgameScores} />
      ) : null}
    </AnimatePresence>
    {showConnBadge ? (
      <div
        className="pointer-events-none fixed left-1/2 top-3 z-[100] -translate-x-1/2 rounded-md border border-amber-400/40 bg-black/80 px-4 py-2 text-sm font-semibold tracking-wide text-amber-100 shadow-lg"
        role="status"
        aria-live="polite"
      >
        {connectionStatus === 'reconnecting' ? 'Reconnecting display…' : 'Display disconnected — retrying…'}
      </div>
    ) : null}
    {venueWall?.venueHeld === true && !showBriefingHero && !showSeatingChart ? (
      <div
        className="pointer-events-none fixed inset-0 z-[80] flex items-center justify-center bg-black/55"
        role="status"
        aria-live="polite"
      >
        <div className="rounded-2xl border border-amber-300/50 bg-black/80 px-10 py-8 text-center shadow-2xl">
          <p className="text-sm font-bold uppercase tracking-[0.22em] text-amber-200/80">Hold</p>
          <p className="mt-2 text-5xl font-black text-white">We'll resume</p>
        </div>
      </div>
    ) : null}
    <AnimatePresence mode="sync">
      {showBriefingHero && (
        <motion.div
          key="venue-join-hero"
          className="relative z-10 min-h-screen w-full"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <AudienceWelcomeWall venueCode={venueCode} wall={venueWall} />
        </motion.div>
      )}
      {showSeatingChart && (
        <motion.div
          key="venue-seating-chart"
          className="relative z-10 min-h-screen w-full"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <VenueSeatingChart wall={venueWall} skipMountIntro={venueMosaicWasShownRef.current} />
        </motion.div>
      )}
      {showLeaderboard && (
        <motion.div
          key="venue-leaderboard"
          className="relative z-10 min-h-screen w-full"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <VenueLeaderboardWall
            wall={venueWall}
            skipMountIntro={venueMosaicWasShownRef.current}
            trophyMode={leaderboardTrophyMode}
          />
        </motion.div>
      )}
      {showEvent && (
        <motion.div
          key="venue-event-overview"
          className="relative z-10 min-h-screen w-full"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <EventOverviewWall venueCode={venueCode} step={layout.lessonStep} />
        </motion.div>
      )}
      {showQuestionNow && venueWall?.headlineQuestionText ? (
        <motion.div
          key="venue-question"
          className="relative z-10 min-h-screen w-full"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <PublicQuestionScreen
            text={venueWall.headlineQuestionText}
            cueNumber={venueWall.setlistCueNumber}
            cueTotal={venueWall.setlistCueTotal}
          />
        </motion.div>
      ) : null}
      {showRules && (
        <motion.div
          key="venue-seating-rules"
          className="relative z-10 min-h-screen w-full"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <VenueSeatingRulesWall
            venueCode={venueCode}
            step={layout.lessonStep}
            paused={layout.lessonPaused === true}
          />
        </motion.div>
      )}
      {showVenueMosaicShell && (
        <motion.div
          key="venue-wall-shell"
          className="relative z-10 min-h-screen w-full bg-[#050806]"
          role="presentation"
          initial={venueMosaicWasShownRef.current ? false : { opacity: 0, scale: 1.02 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: venueMosaicWasShownRef.current ? 0 : 0.38, ease: [0.22, 1, 0.36, 1] }}
        >
          <VenueEightTablesPreview
            wall={venueWall}
            skipMountIntro={venueMosaicWasShownRef.current}
            hostFocusTable={layout.focusTable}
          />
        </motion.div>
      )}
    </AnimatePresence>
    {mosaicPreviewWall ? (
      <div className="fixed inset-0 z-[220] bg-[#050806]">
        <VenueEightTablesPreview wall={mosaicPreviewWall} skipMountIntro />
      </div>
    ) : null}
    {showProducer ? (
      <ProducerBroadcast
        mode={broadcastMode}
        tiles={producerTiles}
        question={mosaicPreviewWall?.headlineQuestionText ?? venueWall?.headlineQuestionText ?? null}
        deadlineMs={venueWall?.answerDeadlineMs ?? null}
        hostTable={layout.focusTable}
      />
    ) : null}
    </>
  )
}
