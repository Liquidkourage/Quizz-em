import { useEffect, useState, useRef, type FormEvent } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChipText, NeonButton } from '@qhe/ui'
import {
  connect,
  onState,
  onToast,
  onHostLibrary,
  onHostBoundTable,
  onHostVenueGameplayHints,
  onHostVenueFeltBeat,
  onHostVenueFloorBrief,
  onHostFeatureFlags,
  setFeatureFlag,
  setFeatureSafeMode,
  skipReDeal,
  useSocket,
  onSocketConnectionStatus,
  getSocketConnectionStatus,
  startConnectionKeepalive,
  type SocketConnectionStatus,
  startAnswering,
  adminAdvanceTurn,
  adminCloseBetting,
  setTablePhase,
  nudgeActingPlayers,
  lastCallForBets,
  nudgeOpenGuesses,
  addVirtualPlayers,
  clearVirtualPlayers,
  seedRehearsalVenue,
  rehearsalPreviewWinnerScreen,
  rehearsalSkipToShowdown,
  assignTablesFromLobby,
  movePlayerToTable,
  undoPlayerBet,
  replacePlayerGuess,
  excusePlayerGuess,
  handSeatToPhone,
  removePlayer as removePlayerFromEvent,
  setVenueHold,
  setVenueShuffleEvery,
  setVenueSkipNextShuffle,
  shuffleTablesNow,
  displaySetLayout,
  displayMosaicPreview,
  onDisplayMosaicPreview,
  showPlayerPhasePreview,
  onPlayerPhasePreview,
  onHostDisplays,
  pairDisplayWithHost,
  moveDisplaysToRoom,
  releaseDisplay,
  setVenueBlinds,
  setQuestion as pushQuestionToVenue,
  questionBankAdd,
  questionBankUpdate,
  nextQuestionFromSetlist,
  selectTriviaSetlist,
  setlistSave,
  lessonBeatMs,
  lessonStepAfter,
} from '@qhe/net'
import type { BlindLevelEstimate, GameState, PlayerPhasePreviewId, Question } from '@qhe/core'
import { HostBlindCall, acceptedNightMinutes, readNightMinutes, rememberNightMinutes } from './HostBlindCall'
import HostBlindPaceNotice, { showBlindPaceNotice } from './HostBlindPaceNotice'
import type {
  HostDisplayRoster,
  HostFeatureFlagsPayload,
  HostVenueFeltBeatRow,
  HostVenueFloorBriefPayload,
} from '@qhe/net'
import { formatTriviaNumber, LOBBY_TABLE_ID, rosterMaxPlayers, shownTriviaNumber, VENUE_NUMBERED_TABLE_MAX, winnerScreensPayoutHint } from '@qhe/core'
import { hostEndgameHeadline, hostEndgameWinnerName } from './hostEndgame'
import {
  closeBettingConfirm,
  actingPlayerCount,
  nudgeSlowPlayersLabel,
  slowActionPlayerCount,
} from './HostShowClocks'
import { nowOnServerClock, recordServerClockSample } from './serverClock'
import { hostContestReasonLabel, hostContestStatus } from './hostContestStatus'
import { readHostVenueCode, rememberHostVenueCode } from './hostVenueCode'
import { HostRoomCodeControl } from './HostRoomCodeControl'
import {
  HostCollapsible,
  HostBlindsControls,
  HostVenueFloorBriefPanel,
  publicDisplaySoloTable,
  HostVenueMoveLogPanel,
  HostContestBadge,
  HostLiveQuestionCard,
  buildHostPhaseDockItems,
  formatVenueBlindsSummary,
  hostDeskStateWithLiveQuestion,
  hostFloorLockstepMisaligned,
  hostHeaderPhaseDisplay,
} from './hostDeskLayout'
import { suggestHostMode, type HostMode } from './hostMode'
import { HostModeNav } from './HostModeNav'
import { HostDeskShell } from './HostDeskShell'
import { hostDeskFrameStyle } from './hostDeskScale'
import { HostMoreMenu } from './HostMoreMenu'
import { HostFeatureFlagsPanel } from './HostFeatureFlagsPanel'
import { HostMosaicPreviewPanel } from './HostMosaicPreviewPanel'
import { HostPlayerPhasePreviewPanel } from './HostPlayerPhasePreviewPanel'
import { HostConnectedDisplays } from './HostConnectedDisplays'
import { HostPlayersPanel } from './HostPlayersPanel'
import { HostHoleDeal } from './HostHoleDeal'
import { HostPaceMode } from './HostPaceMode'
import { HostStreetPlan } from './HostStreetPlan'
import { HostPreShowPanel } from './HostPreShowPanel'
import { HostRoomControls } from './HostRoomControls'
import { HostLivePanel } from './HostLivePanel'
import { HostQuestionsPanel } from './HostQuestionsPanel'
import {
  dockForRoomWait,
  hostCloseBettingGate,
  closeBettingRoundLabel,
  lastCallForBetsLabel,
  playersStillAbleToBet,
  roomBettingActions,
  tablesStillBettingCount,
  hostDealCommunityGate,
  nextBandOverride,
  venueRevealAnswerBlockedHint,
  hostStartAnswerGate,
} from './hostVenueActionGates'
import { HOST_VENUE_ALERT_MS, hostVenueAutoAlertFromToast } from './hostVenueAutoAlerts'
import { useHostVenueAutoAlerts } from './useHostVenueAutoAlerts'
import HostVenueAutoAlertBanner from './HostVenueAutoAlertBanner.tsx'
import HostStillGuessingNotice from './HostStillGuessingNotice'
import {
  guessClockCatchUp,
  guessNudgeReady,
  playersStillGuessing,
  revealAnswerConfirm,
  stillGuessingPlayerCount,
  withRevealGuessingWarning,
} from './hostStillGuessing'
import type { HostVenueAutoAlert } from './hostVenueAutoAlerts'
import { suggestNextHostAction } from './hostPacingCopilot'

/** Host UI: "First L." from full name; unchanged for single tokens and CPU seats */
function hostPlayerLabel(raw: string): string {
  const s = String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
  if (!s) return '—'
  const parts = s.split(' ')
  if (parts[0].toUpperCase() === 'CPU' && parts.length >= 2) return s
  if (parts.length === 1) return parts[0]
  const first = parts[0]
  const last = parts[parts.length - 1]
  if (/^[A-Za-z]\.?$/i.test(last)) {
    const L = last.replace(/\./g, '').charAt(0).toUpperCase()
    return `${first} ${L}.`
  }
  const m = last.match(/[A-Za-z]/)
  const L = m ? m[0].toUpperCase() : ''
  return L ? `${first} ${L}.` : first
}

function openVenueWindow(path: 'display' | 'player', roomCode: string) {
  const url = new URL(`/${path}/`, window.location.origin)
  url.searchParams.set('room', roomCode.trim().toUpperCase())
  window.open(url.toString(), `qhe-${path}`)
}

/** Guessing guide. Fixed for the night; the pace line does not retune it. */
const ANSWER_GUIDE_SEC = 45

function lobbyPhone(state: GameState, playerId: string): 'connected' | 'offline' | undefined {
  const online = (state as GameState & { playerOnline?: Record<string, boolean> }).playerOnline
  if (!online) return undefined
  return online[playerId] === false ? 'offline' : 'connected'
}

function HostApp() {
  const [gameState, setGameState] = useState<GameState | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [toastVenueAlert, setToastVenueAlert] = useState<HostVenueAutoAlert | null>(null)
  const [virtualAddCount, setVirtualAddCount] = useState(2)
  const [rehearsalTableCount, setRehearsalTableCount] = useState(VENUE_NUMBERED_TABLE_MAX)
  const [hostVenueCode, setHostVenueCode] = useState(readHostVenueCode)
  const [nightMinutes, setNightMinutes] = useState(readNightMinutes)
  const [hostTableId, setHostTableId] = useState(() =>
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('table') ?? LOBBY_TABLE_ID
      : LOBBY_TABLE_ID
  )
  /** Hello table. Server-side binds (assign, refresh) must not reconnect — that drops live listeners. */
  const [socketTableId] = useState(hostTableId)
  const socket = useSocket()

  const [questionBank, setQuestionBank] = useState<Question[]>([])
  const [setlists, setSetlists] = useState<
    Array<{ id: string; name: string; questionIds: string[] }>
  >([])
  const [activeSetlistId, setActiveSetlistId] = useState<string | null>(null)
  const [activeSetlistNextIndex, setActiveSetlistNextIndex] = useState(0)
  const [setlistDraftId, setSetlistDraftId] = useState<string | null>(null)
  const [qbText, setQbText] = useState('')
  const [qbAnswer, setQbAnswer] = useState('')
  const [qbCategory, setQbCategory] = useState('')
  const [qbDifficulty, setQbDifficulty] = useState('')
  const [editingBankId, setEditingBankId] = useState<string | null>(null)

  const [hostMode, setHostMode] = useState<HostMode>('preshow')
  const [hostModeTouched, setHostModeTouched] = useState(false)
  const selectHostMode = (mode: HostMode) => {
    setHostModeTouched(true)
    setHostMode(mode)
  }
  const importFileRef = useRef<HTMLInputElement>(null)
  const importReplaceRef = useRef(false)
  const [tvPairCode, setTvPairCode] = useState('')
  const [attachedDisplays, setAttachedDisplays] = useState<HostDisplayRoster['displays']>([])
  const [livelyGameplayTableNums, setLivelyGameplayTableNums] = useState<number[]>([])
  const [venueSmallBlind, setVenueSmallBlind] = useState(10)
  const [venueBigBlind, setVenueBigBlind] = useState(20)
  const [shuffleEvery, setShuffleEvery] = useState(5)
  const [blindLevelSummary, setBlindLevelSummary] = useState<string | null>(null)
  const [venueFeltBeat, setVenueFeltBeat] = useState<HostVenueFeltBeatRow[] | null>(null)
  const [venueFloorBrief, setVenueFloorBrief] = useState<HostVenueFloorBriefPayload | null>(null)
  const [winnerScreenNowMs, setWinnerScreenNowMs] = useState(() => nowOnServerClock())
  const [dismissedPaceAt, setDismissedPaceAt] = useState<number | null>(null)
  useEffect(() => {
    const readyAt = venueFloorBrief?.winnerScreensReadyAtMs
    if (readyAt == null) return
    const now = nowOnServerClock()
    setWinnerScreenNowMs(now)
    if (now >= readyAt) return
    const id = window.setInterval(() => setWinnerScreenNowMs(nowOnServerClock()), 1000)
    return () => window.clearInterval(id)
  }, [venueFloorBrief?.winnerScreensReadyAtMs])
  const [guessClockNowMs, setGuessClockNowMs] = useState(() => nowOnServerClock())
  const [actionClockNowMs, setActionClockNowMs] = useState(() => nowOnServerClock())
  const [confirmingClose, setConfirmingClose] = useState(false)
  const [confirmingReveal, setConfirmingReveal] = useState(false)
  const actorsWaiting = (venueFloorBrief?.actionRows ?? []).some(
    (row) => row.phase === 'betting' && row.betsClosed !== true && Boolean(row.actingPlayerName?.trim()),
  )
  useEffect(() => {
    if (!actorsWaiting) return
    setActionClockNowMs(nowOnServerClock())
    const id = window.setInterval(() => setActionClockNowMs(nowOnServerClock()), 1000)
    return () => window.clearInterval(id)
  }, [actorsWaiting])
  useEffect(() => {
    const deadlines = (venueFeltBeat ?? [])
      .filter((row) => row.active && row.seated > 0 && row.phase === 'answering' && row.answerDeadlineMs != null)
      .map((row) => row.answerDeadlineMs as number)
    if (deadlines.length === 0) return
    const soonest = Math.min(...deadlines)
    const now = nowOnServerClock()
    const caughtUp = guessClockCatchUp(deadlines, now, guessClockNowMs)
    if (caughtUp != null) {
      setGuessClockNowMs(caughtUp)
      return
    }
    if (now >= soonest) return
    const id = window.setTimeout(() => setGuessClockNowMs(nowOnServerClock()), Math.max(0, soonest - now))
    return () => window.clearTimeout(id)
  }, [venueFeltBeat, guessClockNowMs])
  const [connectionStatus, setConnectionStatus] = useState<SocketConnectionStatus>(() =>
    getSocketConnectionStatus(),
  )
  const [mosaicPreviewCount, setMosaicPreviewCount] = useState<number | null>(null)
  const [playerPhasePreview, setPlayerPhasePreview] = useState<PlayerPhasePreviewId | null>(null)
  const viteHostSecret =
    typeof import.meta.env.VITE_HOST_SECRET === 'string' ? import.meta.env.VITE_HOST_SECRET.trim() : ''
  /** Matches apps/server LOCAL_DEV_HOST_SECRET. Production builds send only VITE_HOST_SECRET. */
  const effectiveHostSecret = viteHostSecret || (import.meta.env.DEV ? 'quizzem-local-host' : undefined)

  useEffect(() => onSocketConnectionStatus(setConnectionStatus), [])
  useEffect(
    () => onDisplayMosaicPreview((payload) => setMosaicPreviewCount(payload.tableCount)),
    [],
  )
  useEffect(
    () => onPlayerPhasePreview((payload) => setPlayerPhasePreview(payload.scene)),
    [],
  )

  useEffect(() => {
    const cleanup = connect('host', 'HOST', hostVenueCode, socketTableId, {
      hostSecret: effectiveHostSecret,
    })
    const stopKeepalive = startConnectionKeepalive({ syncMs: 30_000 })
    return () => {
      stopKeepalive()
      cleanup()
    }
  }, [hostVenueCode, socketTableId, effectiveHostSecret])

  // Assign / refresh moves this socket on the server. Update the desk label only.
  useEffect(() => {
    const off = onHostBoundTable(({ tableId }) => {
      const next = String(tableId ?? '').trim()
      if (!next) return
      setHostTableId((prev) => (prev === next ? prev : next))
    })
    return off
  }, [])

  useEffect(() => {
    const unsubscribe = onState((newGameState) => {
      recordServerClockSample(newGameState.serverNowMs)
      console.log('🎰 Host: State update received - Phase:', newGameState?.phase)
      console.log('🎰 Host: State update received - Question:', newGameState?.round?.question?.text)
      console.log('🎰 Host: State update received - Question ID:', newGameState?.round?.question?.id)
      setGameState(newGameState)
    })
    return unsubscribe
  }, [])

  // Debug current game state
  useEffect(() => {
    console.log('🎰 Host: Current game state - Phase:', gameState?.phase)
    console.log('🎰 Host: Current game state - Has Question:', !!gameState?.round?.question)
    console.log('🎰 Host: Current game state - Players Count:', gameState?.players?.length)
    console.log('🎰 Host: Current game state - Question Text:', gameState?.round?.question?.text)
  }, [gameState])

  useEffect(() => {
    const unsubscribe = onToast((message) => {
      const venueAlert = hostVenueAutoAlertFromToast(message)
      if (venueAlert) {
        setToastVenueAlert(venueAlert)
        window.setTimeout(() => setToastVenueAlert(null), HOST_VENUE_ALERT_MS)
        return
      }
      setToastMessage(message)
      setTimeout(() => setToastMessage(null), 3000)
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    const off = onHostLibrary((snap) => {
      setQuestionBank(snap.questions)
      setSetlists(snap.setlists)
      setActiveSetlistId(snap.activeSetlistId)
      setActiveSetlistNextIndex(snap.activeSetlistNextIndex)
      if (snap.venueBlinds) {
        setVenueSmallBlind(Math.max(1, Math.floor(snap.venueBlinds.smallBlind)))
        setVenueBigBlind(Math.max(1, Math.floor(snap.venueBlinds.bigBlind)))
        setBlindLevelSummary(formatVenueBlindsSummary(snap.venueBlinds))
      }
    })
    return off
  }, [])

  useEffect(() => {
    const off = onHostVenueGameplayHints((p) => {
      setLivelyGameplayTableNums(p.livelyTableNums)
    })
    return off
  }, [])

  useEffect(() => {
    const off = onHostVenueFeltBeat((p) => {
      setVenueFeltBeat(p.felts)
    })
    return off
  }, [])

  const [featureFlags, setFeatureFlags] = useState<HostFeatureFlagsPayload | null>(null)
  useEffect(() => onHostFeatureFlags(setFeatureFlags), [])

  const shuffleFromServer = useRef<number | null>(null)
  useEffect(() => {
    const off = onHostVenueFloorBrief((p) => {
      recordServerClockSample(p.serverNowMs)
      setVenueFloorBrief(p)
      const n = p.shuffleEveryHands
      if (typeof n !== 'number' || n <= 0 || shuffleFromServer.current === n) return
      shuffleFromServer.current = n
      setShuffleEvery(n)
    })
    return off
  }, [])

  useEffect(() => {
    return onHostDisplays((payload) => {
      setAttachedDisplays(payload.displays ?? [])
    })
  }, [])

  useEffect(() => {
    if (!gameState || hostModeTouched) return
    setHostMode(suggestHostMode(gameState, venueFeltBeat))
  }, [gameState, venueFeltBeat, hostModeTouched])

  useEffect(() => {
    if (tablesStillBettingCount(venueFeltBeat) === 0) setConfirmingClose(false)
  }, [venueFeltBeat])

  useEffect(() => {
    if (stillGuessingPlayerCount(venueFloorBrief?.actionRows) === 0) setConfirmingReveal(false)
  }, [venueFloorBrief])

  const handleStartGame = () => {
    if (socket) {
      socket.emit('action', { type: 'startGame' })
    }
  }

  const handleSetRandomQuestion = () => {
    pushQuestionToVenue()
  }

  const handlePushBankQuestion = (questionId: string) => {
    pushQuestionToVenue({ questionId })
  }

  function resetQuestionDraft() {
    setQbText('')
    setQbAnswer('')
    setQbCategory('')
    setQbDifficulty('')
    setEditingBankId(null)
  }

  function handleSaveBankQuestion(e: FormEvent) {
    e.preventDefault()
    const ans = Number(qbAnswer)
    if (!qbText.trim() || Number.isNaN(ans)) return
    const dt = qbDifficulty.trim()
    const normalizedDiff =
      dt === ''
        ? null
        : (() => {
            const d = Number(dt)
            return !Number.isNaN(d) && d >= 1 && d <= 5 ? d : null
          })()

    if (editingBankId) {
      questionBankUpdate({
        id: editingBankId,
        text: qbText.trim(),
        answer: ans,
        category: qbCategory.trim() === '' ? null : qbCategory.trim(),
        difficulty: dt === '' ? null : normalizedDiff,
      })
    } else {
      questionBankAdd({
        text: qbText.trim(),
        answer: ans,
        category: qbCategory.trim() || undefined,
        ...(normalizedDiff != null ? { difficulty: normalizedDiff } : {}),
      })
    }
    resetQuestionDraft()
  }

  function startEditBankQuestion(q: Question) {
    setEditingBankId(q.id)
    setQbText(q.text)
    setQbAnswer(String(q.answer))
    setQbCategory(q.category ?? '')
    setQbDifficulty(q.difficulty != null ? String(q.difficulty) : '')
  }

  function appendQuestionToSetlist(setlistId: string, questionId: string) {
    const sl = setlists.find((s) => s.id === setlistId)
    if (!sl || sl.questionIds.includes(questionId)) return
    setlistSave({ id: setlistId, questionIds: [...sl.questionIds, questionId] })
  }

  function moveSetlistQuestion(setlistId: string, index: number, dir: 'up' | 'down') {
    const sl = setlists.find((s) => s.id === setlistId)
    if (!sl) return
    const ids = [...sl.questionIds]
    const j = dir === 'up' ? index - 1 : index + 1
    if (j < 0 || j >= ids.length) return
    ;[ids[index], ids[j]] = [ids[j], ids[index]]
    setlistSave({ id: setlistId, questionIds: ids })
  }

  function removeSetlistQuestion(setlistId: string, index: number) {
    const sl = setlists.find((s) => s.id === setlistId)
    if (!sl) return
    setlistSave({
      id: setlistId,
      questionIds: sl.questionIds.filter((_, i) => i !== index),
    })
  }

  function shuffleSetlistQuestions(setlistId: string) {
    const sl = setlists.find((s) => s.id === setlistId)
    if (!sl || sl.questionIds.length < 2) return
    const ids = [...sl.questionIds]
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
    }
    setlistSave({ id: setlistId, questionIds: ids })
  }

  const handleDealCommunityCards = () => {
    if (socket) {
      socket.emit('action', { type: 'dealCommunityCards' })
    }
  }

  const handleVenuePace = (pace: 'sync' | 'async') => {
    if (socket) {
      socket.emit('action', { type: 'setVenuePace', payload: { pace } })
    }
  }

  const handleHoleDeal = (holeDeal: 'host' | 'auto') => {
    if (socket) {
      socket.emit('action', { type: 'setVenueHoleDeal', payload: { holeDeal } })
    }
  }

  const handleStreetPlan = (streets: number[]) => {
    if (socket) {
      socket.emit('action', { type: 'setStreetPlan', payload: { streets } })
    }
  }

  const handleRevealAnswer = () => {
    if (socket) {
      socket.emit('action', { type: 'revealAnswer' })
    }
  }

  const handleStartAnswering = () => {
    startAnswering({ answerWindowSeconds: ANSWER_GUIDE_SEC })
  }

  const handleEndRound = () => {
    if (socket) {
      socket.emit('action', { type: 'endRound' })
    }
  }

  const handleNewGame = () => {
    if (socket) {
      socket.emit('action', { type: 'newGame' })
    }
    setHostModeTouched(false)
    setHostMode('preshow')
  }

  const handleSeatPlayers = (plan?: {
    tableCount: number
    assignments: { playerId: string; tableNum: number }[]
  }) => {
    setHostModeTouched(true)
    setHostMode('live')
    assignTablesFromLobby(plan, (ack) => {
      if (ack.ok) return
      setHostMode('preshow')
    })
  }

  const feltAutoAlert = useHostVenueAutoAlerts(venueFeltBeat)
  const venueAutoAlert = toastVenueAlert ?? feltAutoAlert
  const tvWall = venueFloorBrief?.wallView ?? 'floor'
  const lessonView = tvWall === 'rules' || tvWall === 'event' ? tvWall : null
  const lessonStep = venueFloorBrief?.lessonStep ?? 0
  const lessonPaused = venueFloorBrief?.lessonPaused === true
  useEffect(() => {
    if (lessonView == null || lessonPaused) return undefined
    const id = window.setTimeout(() => {
      displaySetLayout({
        layout: 'venueWall',
        focusTable: null,
        wallView: lessonView,
        lessonStep: lessonStepAfter(lessonView, lessonStep, 1),
        lessonPaused: false,
      })
    }, lessonBeatMs(lessonView, lessonStep))
    return () => window.clearTimeout(id)
  }, [lessonView, lessonStep, lessonPaused])

  if (!gameState) {
    return (
      <div className="host-root host-connect flex min-h-screen items-center justify-center">
        <div className="host-instrument rounded-2xl px-10 py-8 text-center">
          <motion.h1 
            className="mb-2 flex items-center justify-center gap-3 text-5xl font-black tracking-tight text-white"
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <span className="host-mark" aria-hidden />
            {'Quizz\u2019em'}
          </motion.h1>
          <p className="mb-6 text-sm font-bold uppercase tracking-[0.28em] text-casino-gold">Host</p>
          <motion.div 
            className="host-phase-pill inline-flex items-center text-xl text-white/80"
            data-live="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5, duration: 0.8 }}
          >
            Connecting to server...
          </motion.div>
        </div>
      </div>
    )
  }

  const rehearsalCpuOnly =
    gameState.players.length > 0 && gameState.players.every((p) => p.id.startsWith('vp:'))
  const inVenueRehearsalLobby =
    (gameState.tableId ?? '') === LOBBY_TABLE_ID && gameState.phase === 'lobby'
  const showVenueRehearsalPreview = inVenueRehearsalLobby || rehearsalCpuOnly
  const atPlayerCap = gameState.players.length >= rosterMaxPlayers(gameState.tableId)
  const hasVenueFeltBeat =
    venueFeltBeat != null && venueFeltBeat.some((r) => r.active && r.seated > 0)

  const hostControlState = hostDeskStateWithLiveQuestion(gameState, venueFeltBeat)
  const headerPhase = hostHeaderPhaseDisplay(gameState, hostControlState)
  const controlRound = hostControlState.round
  const controlBettingRound = controlRound.bettingRound ?? 0
  const controlCommunityLen = controlRound.communityCards?.length ?? 0

  const dealCommunityGate = hostDealCommunityGate({
    hasVenueBeat: hasVenueFeltBeat,
    venueBeat: venueFeltBeat,
    controlState: hostControlState,
  })
  const closeBettingGate = hostCloseBettingGate({
    hasVenueBeat: hasVenueFeltBeat,
    venueBeat: venueFeltBeat,
    controlState: hostControlState,
  })
  const startAnswerGate = hostStartAnswerGate({
    hasVenueBeat: hasVenueFeltBeat,
    venueBeat: venueFeltBeat,
    controlState: hostControlState,
  })

  const dealCommunityBlocked = dealCommunityGate.blocked
  const dealCommunityHint = dealCommunityGate.hint
  const closeBetBlocked = closeBettingGate.blocked
  const closeBetHint = closeBettingGate.hint
  const startAnswerBlocked = startAnswerGate.blocked
  const startAnswerHint = startAnswerGate.hint
  const revealAnswerHint = hasVenueFeltBeat
    ? venueRevealAnswerBlockedHint(venueFeltBeat, venueFloorBrief?.actionRows, guessClockNowMs)
    : null
  const revealAnswerBlocked = revealAnswerHint != null
  const stillGuessing = playersStillGuessing(venueFloorBrief?.actionRows)
  const answerDeadlines = (venueFeltBeat ?? [])
    .filter((row) => row.active && row.seated > 0 && row.phase === 'answering' && row.answerDeadlineMs != null)
    .map((row) => row.answerDeadlineMs as number)
  const nudgeReady = guessNudgeReady(answerDeadlines, guessClockNowMs)
  const winnerScreensReadyAtMs = venueFloorBrief?.winnerScreensReadyAtMs ?? null
  const payWinnersHint = winnerScreensPayoutHint(winnerScreensReadyAtMs, winnerScreenNowMs)
  const payWinnersBlocked = payWinnersHint != null

  const activeSetlist = activeSetlistId != null ? setlists.find((s) => s.id === activeSetlistId) : undefined
  const hasActiveSetlist =
    activeSetlist != null &&
    activeSetlist.questionIds.length > 0 &&
    activeSetlistNextIndex < activeSetlist.questionIds.length

  const endgameWinner = hostEndgameWinnerName(venueFloorBrief)
  const phaseDockItems = buildHostPhaseDockItems({
    gameState: hostControlState,
    answerWindowSeconds: ANSWER_GUIDE_SEC,
    dealCommunityBlocked,
    closeBetBlocked,
    startAnswerBlocked,
    revealAnswerBlocked,
    payWinnersBlocked,
    communityLen: controlCommunityLen,
    bettingRound: controlBettingRound,
    onStartGame: handleStartGame,
    onAssignFromLobby: handleSeatPlayers,
    onDealCommunity: handleDealCommunityCards,
    onStartAnswering: handleStartAnswering,
    onRevealAnswer: handleRevealAnswer,
    onEndRound: handleEndRound,
    onRandomQuestion: handleSetRandomQuestion,
    onNextSetlist: () => nextQuestionFromSetlist(),
    onNudgeActing: () => nudgeActingPlayers(),
    onRehearsalSkipToShowdown: rehearsalCpuOnly ? () => rehearsalSkipToShowdown() : undefined,
    hasActiveSetlist,
    handsCompleted: venueFloorBrief?.handsCompleted ?? 0,
    nextQuestionBlocked: venueFloorBrief?.scoresBlockNextQuestion === true,
    tournamentOver: endgameWinner != null,
  })
  const roomWait = endgameWinner == null ? nextBandOverride(venueFeltBeat) : null
  const nudgeLabel = nudgeSlowPlayersLabel(
    slowActionPlayerCount(
      venueFloorBrief?.actionRows ?? [],
      venueFloorBrief?.moveLog ?? [],
      venueFloorBrief?.handStartedAtMs ?? null,
      actionClockNowMs,
    ),
  )
  const countedDockItems = phaseDockItems.map((item) =>
    item.id === 'nudge' ? { ...item, label: nudgeLabel } : item,
  )
  const stillBetting = tablesStillBettingCount(venueFeltBeat)
  const askingClose = confirmingClose && stillBetting > 0
  const actionRows = venueFloorBrief?.actionRows ?? []
  const pendingBets = playersStillAbleToBet(actionRows)
  const closeAsk = closeBettingConfirm(pendingBets, actingPlayerCount(actionRows))
  const bettingActions = roomBettingActions({
    stillBetting,
    asking: askingClose,
    roundLabel: closeBettingRoundLabel(venueFeltBeat),
    confirmLabel: closeAsk.label,
    nudgeLabel,
    lastCallLabel: lastCallForBetsLabel(pendingBets),
    onAsk: () => setConfirmingClose(true),
    onConfirm: () => {
      setConfirmingClose(false)
      adminCloseBetting()
    },
    onCancel: () => setConfirmingClose(false),
    onNudge: () => nudgeActingPlayers(),
    onLastCall: () => lastCallForBets(null, true),
  })
  const guessingLeft = stillGuessingPlayerCount(venueFloorBrief?.actionRows)
  const revealAsk = revealAnswerConfirm(guessingLeft)
  const askingReveal = confirmingReveal && revealAsk != null && !revealAnswerBlocked
  const revealDock = withRevealGuessingWarning(
    countedDockItems,
    revealAnswerBlocked ? 0 : guessingLeft,
    askingReveal,
    () => setConfirmingReveal(true),
    () => {
      setConfirmingReveal(false)
      handleRevealAnswer()
    },
    () => setConfirmingReveal(false),
  )
  const nextDockItems = dockForRoomWait(revealDock, roomWait, bettingActions)

  const nextQuestionText =
    hasActiveSetlist && activeSetlist
      ? questionBank.find((q) => q.id === activeSetlist.questionIds[activeSetlistNextIndex])?.text
      : undefined
  const afterPayout = (venueFloorBrief?.handsCompleted ?? 0) > 0
  const pacingSuggestion = suggestNextHostAction(hostControlState, venueFeltBeat, {
    hasActiveSetlist,
    nextQuestionText,
    afterPayout,
  })
  const endgameHeadline = endgameWinner
    ? hostEndgameHeadline(endgameWinner, venueFloorBrief?.endgamePointsNames)
    : null
  const alignedHeadline = {
    title: endgameHeadline?.title ?? pacingSuggestion.title,
    detail: endgameHeadline?.detail ?? pacingSuggestion.detail,
  }
  const runOfShowHeadline = roomWait ? { title: roomWait.title } : alignedHeadline
  const floorLockstepMisaligned = hostFloorLockstepMisaligned(venueFeltBeat)
  const primaryDockId = nextDockItems.find((i) => i.role === 'primary')?.id ?? nextDockItems[0]?.id
  const runBarCueHint = askingClose
    ? closeAsk.cue
    : askingReveal && revealAsk
      ? revealAsk.cue
      : primaryDockId === 'close-bet' && closeBetBlocked
      ? closeBetHint
      : primaryDockId === 'deal-board' && dealCommunityBlocked
        ? dealCommunityHint
        : primaryDockId === 'start-answer' && startAnswerBlocked
          ? startAnswerHint
          : primaryDockId === 'reveal' && revealAnswerBlocked
            ? revealAnswerHint
            : primaryDockId === 'end-round' && payWinnersBlocked
              ? payWinnersHint
              : (primaryDockId === 'setlist' || primaryDockId === 'random') &&
                  venueFloorBrief?.scoresBlockNextQuestion === true
                ? venueFloorBrief.scoresHint ?? null
                : null
  const questionTotal = activeSetlist?.questionIds.length || 25
  const handsLeft = Math.max(0, questionTotal - (venueFloorBrief?.handsCompleted ?? 0))
  const soloPublicTable = publicDisplaySoloTable(venueFloorBrief)
  const applyBlindCall = (estimate: BlindLevelEstimate) => {
    setVenueSmallBlind(estimate.smallBlind)
    setVenueBigBlind(estimate.bigBlind)
    setVenueBlinds(estimate.smallBlind, estimate.bigBlind)
  }
  const saveVenueBlinds = () => {
    setVenueBlinds(Math.max(1, venueSmallBlind), Math.max(venueSmallBlind, venueBigBlind))
  }
  const hostBlindsControlProps = {
    venueSmallBlind,
    venueBigBlind,
    blindLevelSummary,
    onVenueSmallBlindChange: setVenueSmallBlind,
    onVenueBigBlindChange: setVenueBigBlind,
    onSaveVenueBlinds: saveVenueBlinds,
  }

  const showVenueFloorOnTvs = () =>
    displaySetLayout({ layout: 'venueWall', focusTable: null, wallView: 'floor' })
  const showJoinOnTvs = () =>
    displaySetLayout({ layout: 'venueWall', focusTable: null, wallView: 'join' })
  const showLeaderboardOnTvs = () =>
    displaySetLayout({ layout: 'venueWall', focusTable: null, wallView: 'leaderboard' })
  const showTriviaLeaderboardOnTvs = () =>
    displaySetLayout({ layout: 'venueWall', focusTable: null, wallView: 'leaderboard-trivia' })
  const showLessonOnTvs = (wallView: 'rules' | 'event') =>
    displaySetLayout({ layout: 'venueWall', focusTable: null, wallView, lessonStep: 0, lessonPaused: false })
  const showSeatingRulesOnTvs = () => showLessonOnTvs('rules')
  const showEventOverviewOnTvs = () => showLessonOnTvs('event')
  const nudgeLesson = (delta: number) => {
    if (lessonView == null) return
    displaySetLayout({
      layout: 'venueWall',
      focusTable: null,
      wallView: lessonView,
      lessonStep: lessonStepAfter(lessonView, lessonStep, delta),
      lessonPaused,
    })
  }
  const toggleLessonPause = () => {
    if (lessonView == null) return
    displaySetLayout({
      layout: 'venueWall',
      focusTable: null,
      wallView: lessonView,
      lessonStep,
      lessonPaused: !lessonPaused,
    })
  }
  const showSeatingChartOnTvs = () =>
    displaySetLayout({ layout: 'venueWall', focusTable: null, wallView: 'seating-chart' })
  const showEliminationsOnTvs = () =>
    displaySetLayout({ layout: 'venueWall', focusTable: null, wallView: 'busts' })
  const spotlightTableOnTvs = (n: number) =>
    displaySetLayout({ layout: 'venueWall', focusTable: n, wallView: 'floor' })

  const moreMenu = (
    <HostMoreMenu>
              <>
                <div>
                  <p className="text-sm font-bold uppercase tracking-wide text-white/45">Displays</p>
                  <HostConnectedDisplays
                    displays={attachedDisplays}
                    onRelease={(socketId) => releaseDisplay(socketId)}
                  />
                </div>
                <HostMosaicPreviewPanel
                  activeCount={mosaicPreviewCount}
                  onShow={(count) => {
                    setMosaicPreviewCount(count)
                    displayMosaicPreview(count)
                  }}
                />
                <HostPlayerPhasePreviewPanel
                  activeScene={playerPhasePreview}
                  onShow={(scene) => {
                    setPlayerPhasePreview(scene)
                    showPlayerPhasePreview(scene)
                  }}
                />
                <HostRoomControls
                  brief={venueFloorBrief}
                  onShuffleEvery={(every) => setVenueShuffleEvery(every)}
                  onSkipNextShuffle={(skip) => setVenueSkipNextShuffle(skip)}
                  onShuffleNow={() => shuffleTablesNow()}
                />
                <HostVenueMoveLogPanel
                  brief={venueFloorBrief}
                  hostPlayerLabel={hostPlayerLabel}
                  forceOpen={floorLockstepMisaligned}
                />

                {(gameState.phase === 'showdown' || gameState.phase === 'reveal') &&
                gameState.round.question ? (
                  <HostCollapsible summary="Showdown distance table" className="mb-0" defaultOpen={false}>
                    {(() => {
                      const correct = gameState.round.question?.answer
                      const rows = gameState.players
                        .map((p, seatIdx) => {
                          const hasAnswer = typeof p.submittedAnswer === 'number'
                          const distance =
                            hasAnswer && typeof correct === 'number'
                              ? Math.abs((p.submittedAnswer as number) - correct)
                              : Infinity
                          const contest = hostContestStatus(p)
                          return { player: p, seat: seatIdx + 1, hasAnswer, distance, contest }
                        })
                        .sort((a, b) => a.distance - b.distance)
                      const winnerId =
                        rows.length && rows[0].distance !== Infinity ? rows[0].player.id : undefined
                      return (
                        <div className="overflow-x-auto rounded-lg border border-white/10">
                          <table className="min-w-full text-left text-sm text-white/90">
                            <thead>
                              <tr className="text-white/70">
                                <th className="py-2 px-3">Seat</th>
                                <th className="py-2 px-3">Player</th>
                                <th className="py-2 px-3">Contest</th>
                                <th className="py-2 px-3">Submitted</th>
                                <th className="py-2 px-3">Distance</th>
                              </tr>
                            </thead>
                            <tbody>
                              {rows.map(({ player, seat, hasAnswer, distance, contest }) => (
                                <tr
                                  key={player.id}
                                  className={`${player.id === winnerId ? 'bg-white/10' : ''} ${
                                    contest.kind === 'points' ? 'opacity-90' : ''
                                  }`}
                                >
                                  <td className="py-2 px-3 tabular-nums text-white/80">{seat}</td>
                                  <td className="py-2 px-3 font-bold text-casino-emerald">
                                    {hostPlayerLabel(player.name)}
                                  </td>
                                  <td className="py-2 px-3">
                                    <HostContestBadge
                                      kind={contest.kind}
                                      label={contest.label}
                                      reason={hostContestReasonLabel(contest)}
                                      title={contest.detail}
                                    />
                                  </td>
                                  <td className="py-2 px-3">
                                    {hasAnswer ? shownTriviaNumber(player.submittedAnswer, gameState.round.question) : '—'}
                                  </td>
                                  <td className="py-2 px-3">
                                    {hasAnswer && typeof correct === 'number'
                                      ? formatTriviaNumber(distance)
                                      : '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )
                    })()}
                  </HostCollapsible>
                ) : null}

                <HostCollapsible summary="Practice bots & rehearsal" className="mb-0">
                  <section className="space-y-3">
                    {showVenueRehearsalPreview ? (
                      <div className="rounded-lg border border-amber-500/35 bg-amber-950/25 px-3 py-3">
                        <div className="flex flex-wrap items-end gap-3">
                          <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-amber-200/80">
                            Table count
                            <input
                              type="number"
                              min={1}
                              max={VENUE_NUMBERED_TABLE_MAX}
                              value={rehearsalTableCount}
                              onChange={(e) => {
                                const parsed = Number.parseInt(e.target.value, 10)
                                if (!Number.isFinite(parsed)) return
                                setRehearsalTableCount(
                                  Math.max(1, Math.min(VENUE_NUMBERED_TABLE_MAX, parsed)),
                                )
                              }}
                              className="w-[4.5rem] rounded-md border border-amber-500/40 bg-black/50 px-2 py-2 text-center text-base font-bold tabular-nums text-amber-50"
                            />
                          </label>
                          {inVenueRehearsalLobby ? (
                            <NeonButton
                              variant="gold"
                              size="small"
                              onClick={() => seedRehearsalVenue(rehearsalTableCount)}
                            >
                              Seed rehearsal
                            </NeonButton>
                          ) : null}
                          <NeonButton
                            variant="purple"
                            size="small"
                            onClick={() => rehearsalPreviewWinnerScreen(rehearsalTableCount)}
                          >
                            Preview winner screen
                          </NeonButton>
                        </div>
                      </div>
                    ) : null}
                    {rehearsalCpuOnly && gameState.phase !== 'showdown' && gameState.phase !== 'reveal' ? (
                      <NeonButton variant="gold" size="small" onClick={() => rehearsalSkipToShowdown()}>
                        Skip to winner screen
                      </NeonButton>
                    ) : null}
                    <div className="flex flex-wrap gap-2 items-center">
                      <div
                        className="flex flex-wrap gap-1.5 rounded-lg border border-white/20 bg-black/40 p-1"
                        role="group"
                        aria-label="Number of virtual CPUs to add"
                      >
                        {[1, 2, 5, 10, 15, 20].map((n) => (
                          <button
                            key={n}
                            type="button"
                            disabled={atPlayerCap}
                            onClick={() => setVirtualAddCount(n)}
                            className={`min-w-[2.75rem] rounded-md px-2.5 py-2.5 text-center text-base font-bold tabular-nums transition-colors disabled:opacity-40 ${
                              virtualAddCount === n
                                ? 'border border-amber-400/60 bg-amber-500/25 text-amber-100'
                                : 'border border-transparent text-white/75 hover:bg-white/10'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                      <NeonButton
                        variant="gold"
                        size="small"
                        disabled={atPlayerCap}
                        onClick={() => addVirtualPlayers(virtualAddCount)}
                      >
                        Add CPU seats
                      </NeonButton>
                      <NeonButton variant="purple" size="small" onClick={() => clearVirtualPlayers()}>
                        Clear all CPUs
                      </NeonButton>
                    </div>
                  </section>
                </HostCollapsible>

                <HostCollapsible summary="Table pace" className="mb-0">
                  <HostPaceMode pace={gameState.venuePace} onChoose={handleVenuePace} />
                </HostCollapsible>

                <HostCollapsible summary="Hole cards" className="mb-0">
                  <HostHoleDeal holeDeal={gameState.holeDeal} onChoose={handleHoleDeal} />
                </HostCollapsible>

                <HostCollapsible summary="Betting streets" className="mb-0">
                  <HostStreetPlan plan={gameState.streetPlan} onApply={handleStreetPlan} />
                </HostCollapsible>

                <HostCollapsible summary="Labs (new features and safe mode)" className="mb-0" defaultOpen={false}>
                  <HostFeatureFlagsPanel
                    payload={featureFlags}
                    onFlag={(id, on) => setFeatureFlag(id, on)}
                    onSafeMode={(on) => setFeatureSafeMode(on)}
                    onSkipDraw={() => skipReDeal()}
                  />
                </HostCollapsible>

                <HostCollapsible summary="Overrides & hard reset" className="mb-0">
                  <div className="space-y-3">
                    <HostBlindsControls {...hostBlindsControlProps} />
                    <NeonButton variant="gold" size="normal" onClick={handleNewGame} className="w-full">
                      New game (hard reset — clears all tables)
                    </NeonButton>
                  </div>
                </HostCollapsible>

              </>
    </HostMoreMenu>
  )

  return (
    <div
      className="host-root relative flex flex-col overflow-hidden bg-casino-gradient"
      style={hostDeskFrameStyle()}
    >
      {/* Backdrop — static gradient so the desk stays readable during long hosts */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-zinc-900 to-slate-950" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(0,180,120,0.08),transparent_55%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom,_rgba(100,70,160,0.06),transparent_50%)]" />
      </div>

      {showBlindPaceNotice(winnerScreensReadyAtMs, winnerScreenNowMs, dismissedPaceAt) ? (
        <HostBlindPaceNotice
          open
          showStartedAtMs={venueFloorBrief?.showStartedAtMs ?? null}
          handsLeft={handsLeft}
          players={venueFloorBrief?.fieldPlayerCount ?? 0}
          medianStack={venueFloorBrief?.medianStack ?? null}
          smallBlind={venueSmallBlind}
          bigBlind={venueBigBlind}
          nightMinutes={nightMinutes}
          nowMs={winnerScreenNowMs}
          onApply={applyBlindCall}
          onClose={() => setDismissedPaceAt(winnerScreensReadyAtMs)}
        />
      ) : null}

      {connectionStatus !== 'connected' ? (
        <div
          className="fixed left-1/2 top-3 z-[60] -translate-x-1/2 rounded-lg border border-amber-400/50 bg-amber-950/90 px-4 py-2 text-sm font-semibold text-amber-100 shadow-lg"
          role="status"
        >
          {connectionStatus === 'reconnecting'
            ? 'Reconnecting to server… desk will resync automatically.'
            : 'Host disconnected — retrying…'}
        </div>
      ) : null}

      {/* Toast Messages */}
      {stillGuessing.contest.length + stillGuessing.pointsOnly.length > 0 ? (
        <HostStillGuessingNotice
          contest={stillGuessing.contest}
          pointsOnly={stillGuessing.pointsOnly}
          dropped={venueAutoAlert != null}
          nudgeReady={nudgeReady}
          onNudge={
            connectionStatus === 'connected' && nudgeReady ? () => nudgeOpenGuesses() : undefined
          }
        />
      ) : null}
      <AnimatePresence>
        {venueAutoAlert ? (
          <HostVenueAutoAlertBanner key={venueAutoAlert.kind + venueAutoAlert.title} alert={venueAutoAlert} />
        ) : null}
        {toastMessage && (
          <motion.div
            className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl border border-white/20 bg-glass-gradient p-5 text-lg text-white shadow-lg backdrop-blur-md"
            initial={{ opacity: 0, x: 100 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 100 }}
            transition={{ duration: 0.3 }}
          >
            <ChipText text={toastMessage} />
          </motion.div>
        )}
      </AnimatePresence>

      <HostDeskShell
        header={
        <motion.header
          className="host-masthead mb-2 shrink-0 rounded-xl border border-white/10 px-3 py-2 shadow-lg shadow-black/20 backdrop-blur-md sm:px-4"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <div className="flex items-center gap-2">
                <span className="host-mark" aria-hidden />
                <span className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  {'Quizz\u2019em'} <span className="font-normal text-white/40">·</span>{' '}
                  <span className="font-semibold text-casino-gold">Host</span>
                </span>
              </div>
              <span className="hidden h-8 w-px bg-white/15 lg:block" aria-hidden />
              <div className="flex flex-wrap items-center gap-2 text-base">
                <HostRoomCodeControl
                  code={gameState.code}
                  onApply={(next) => {
                    moveDisplaysToRoom(next)
                    rememberHostVenueCode(next)
                    setHostVenueCode(next)
                  }}
                />
                <button
                  type="button"
                  aria-label="Open public display"
                  onClick={() => openVenueWindow('display', gameState.code)}
                  className="rounded-md border border-sky-400/40 bg-sky-950/40 px-3 py-1 text-sm font-bold text-sky-100 hover:bg-sky-900/50"
                >
                  Display
                </button>
                <button
                  type="button"
                  aria-label="Open player"
                  onClick={() => openVenueWindow('player', gameState.code)}
                  className="rounded-md border border-emerald-400/40 bg-emerald-950/40 px-3 py-1 text-sm font-bold text-emerald-100 hover:bg-emerald-900/50"
                >
                  Player
                </button>
                {soloPublicTable != null &&
                String(soloPublicTable) === (gameState.tableId ?? '').trim() ? (
                  <>
                    <span className="text-white/45">Your focus</span>
                    <span className="rounded-full border border-amber-500/35 bg-amber-950/30 px-2.5 py-0.5 font-medium text-casino-gold">
                      Table {gameState.tableId}
                    </span>
                  </>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <span className="text-base uppercase tracking-wider text-white/35">Status</span>
              <div className="flex flex-col items-end gap-0.5">
                <span
                  className="host-phase-pill inline-flex items-center rounded-md border border-casino-emerald/40 bg-casino-emerald/15 px-3.5 py-1.5 text-lg font-bold text-casino-emerald"
                  data-live={venueFloorBrief?.venueHeld ? 'false' : 'true'}
                >
                  {venueFloorBrief?.venueHeld
                    ? 'On hold'
                    : headerPhase.phase === 'lobby'
                    ? 'Waiting room'
                    : headerPhase.phase === 'betting'
                      ? 'Betting'
                      : headerPhase.phase === 'answering'
                        ? 'Guessing'
                        : headerPhase.phase === 'showdown'
                          ? 'Results'
                          : headerPhase.phase === 'question'
                            ? 'Question'
                            : headerPhase.phase === 'reveal'
                              ? 'Answer reveal'
                              : headerPhase.phase}
                </span>
                {headerPhase.floorMirrored ? (
                  <span className="text-xs font-semibold tracking-wide text-white/40">
                    Watching the floor from the waiting room
                  </span>
                ) : null}
              </div>
              {(venueFloorBrief?.roster.length ?? 0) > 0 ? (
                <button
                  type="button"
                  onClick={() => setVenueHold(!(venueFloorBrief?.venueHeld === true))}
                  className={`rounded-md px-3.5 py-1.5 text-base font-bold ${
                    venueFloorBrief?.venueHeld
                      ? 'border border-amber-300/70 bg-amber-400 text-black'
                      : 'border border-amber-400/40 bg-amber-950/40 text-amber-100'
                  }`}
                >
                  {venueFloorBrief?.venueHeld ? 'Resume' : 'Hold'}
                </button>
              ) : null}
            </div>
          </div>

          <HostModeNav
            mode={hostMode}
            onSelect={selectHostMode}
            liveCount={livelyGameplayTableNums.length}
            more={moreMenu}
          />
        </motion.header>
        }
      >

        {hostMode === 'preshow' ? (
          <HostPreShowPanel
            gameState={gameState}
            hostPlayerLabel={hostPlayerLabel}
            tvPairCode={tvPairCode}
            setTvPairCode={setTvPairCode}
            onSeatPlayers={handleSeatPlayers}
            onRemovePlayer={(playerId) => removePlayerFromEvent(playerId)}
            onGoQuestions={() => selectHostMode('questions')}
            onPairTv={(code) => {
              pairDisplayWithHost(code, (ack) => {
                if (ack.ok) setTvPairCode('')
              })
            }}
            attachedDisplays={attachedDisplays}
            onReleaseDisplay={releaseDisplay}
            floorSeated={hasVenueFeltBeat}
          />
        ) : null}

        {hostMode === 'players' ? (
          <HostPlayersPanel
            roster={venueFloorBrief?.roster ?? []}
            tables={(venueFloorBrief?.actionRows ?? []).map((row) => ({
              tableNum: row.tableNum,
              phase: row.phase,
              actingPlayerName: row.actingPlayerName,
              seats: (row.seats ?? []).map((seat) => ({
                name: seat.name,
                offFelt: seat.offFelt,
                seatIndex: seat.seatIndex,
                kind: seat.kind,
                reason: seat.reason,
                bankroll: seat.bankroll,
                invested: seat.invested,
                guess: seat.guess,
                guessLocked: seat.guessLocked,
              })),
            }))}
            moves={venueFloorBrief?.moveLog ?? []}
            correctAnswer={hostControlState.round.question?.answer ?? null}
            waiting={
              (gameState.tableId ?? '') === LOBBY_TABLE_ID
                ? gameState.players.map((player) => ({
                    id: player.id,
                    name: player.name,
                    phone: player.id.startsWith('vp:')
                      ? ('bot' as const)
                      : lobbyPhone(gameState, player.id),
                    triviaPoints: player.answerPoints,
                    allIn: player.isAllIn,
                  }))
                : []
            }
            hostPlayerLabel={hostPlayerLabel}
            onRemove={(playerId) => removePlayerFromEvent(playerId)}
            onMove={(playerId, toTableNum) => movePlayerToTable(playerId, toTableNum)}
            onHandPhone={(playerId, waitingPlayerId) => handSeatToPhone(playerId, waitingPlayerId)}
            onUndoBet={(playerId) => undoPlayerBet(playerId)}
            onReplaceGuess={(playerId, answer) => replacePlayerGuess(playerId, answer)}
            onExcuse={(playerId) => excusePlayerGuess(playerId)}
            handHistory={venueFloorBrief?.handHistory ?? []}
          />
        ) : null}

        {hostMode === 'questions' ? (
          <HostQuestionsPanel
            gameState={gameState}
            questionBank={questionBank}
            setlists={setlists}
            activeSetlistId={activeSetlistId}
            activeSetlistNextIndex={activeSetlistNextIndex}
            onActivateSetlist={(id) => selectTriviaSetlist(id)}
            setlistDraftId={setlistDraftId}
            setSetlistDraftId={setSetlistDraftId}
            qbText={qbText}
            setQbText={setQbText}
            qbAnswer={qbAnswer}
            setQbAnswer={setQbAnswer}
            qbCategory={qbCategory}
            setQbCategory={setQbCategory}
            qbDifficulty={qbDifficulty}
            setQbDifficulty={setQbDifficulty}
            editingBankId={editingBankId}
            importFileRef={importFileRef}
            importReplaceRef={importReplaceRef}
            onImportError={(msg) => {
              setToastMessage(msg)
              setTimeout(() => setToastMessage(null), 4500)
            }}
            handleSaveBankQuestion={handleSaveBankQuestion}
            resetQuestionDraft={resetQuestionDraft}
            startEditBankQuestion={startEditBankQuestion}
            appendQuestionToSetlist={appendQuestionToSetlist}
            moveSetlistQuestion={moveSetlistQuestion}
            removeSetlistQuestion={removeSetlistQuestion}
            shuffleSetlistQuestions={shuffleSetlistQuestions}
            handlePushBankQuestion={handlePushBankQuestion}
          />
        ) : null}

        {hostMode === 'live' ? (
          <HostLivePanel
            gameState={gameState}
            phaseDockItems={nextDockItems}
            runOfShowHeadline={runOfShowHeadline}
            pacingUrgency={roomWait ? 'now' : endgameWinner ? 'ready' : pacingSuggestion.urgency}
            runBarCueHint={runBarCueHint}
            onVenueFloor={showVenueFloorOnTvs}
            onLeaderboard={showLeaderboardOnTvs}
            onTriviaLeaderboard={showTriviaLeaderboardOnTvs}
            onSeatingChart={showSeatingChartOnTvs}
            onJoin={showJoinOnTvs}
            onEliminations={
              (venueFloorBrief?.lastHandBustCount ?? 0) > 0 ? showEliminationsOnTvs : undefined
            }
            onSeatingRules={showSeatingRulesOnTvs}
            onEventOverview={showEventOverviewOnTvs}
            lessonTransport={
              lessonView == null
                ? null
                : {
                    paused: lessonPaused,
                    onPrevious: () => nudgeLesson(-1),
                    onNext: () => nudgeLesson(1),
                    onTogglePause: toggleLessonPause,
                  }
            }
            scoresHint={venueFloorBrief?.scoresHint ?? null}
            scoresForced={venueFloorBrief?.scoresBlockNextQuestion === true}
            activeView={venueFloorBrief?.wallView ?? 'floor'}
            venueFeltBeat={venueFeltBeat}
            showStartedAtMs={venueFloorBrief?.showStartedAtMs ?? null}
            handStartedAtMs={venueFloorBrief?.handStartedAtMs ?? null}
            phaseStartedAtMs={venueFloorBrief?.phaseStartedAtMs ?? null}
            guessRows={venueFloorBrief?.actionRows ?? null}
            correctAnswer={hostControlState.round.question?.answer ?? null}
            questionSlot={
              hostControlState.round.question ? (
                <HostLiveQuestionCard
                  text={hostControlState.round.question.text}
                  answer={hostControlState.round.question.answer}
                  category={hostControlState.round.question.category}
                  cueNumber={activeSetlistNextIndex > 0 ? activeSetlistNextIndex : null}
                  cueTotal={activeSetlist?.questionIds.length ?? null}
                />
              ) : null
            }
            handBody={null}
            floorNow={
              <HostVenueFloorBriefPanel
                brief={venueFloorBrief}
                feltRows={venueFeltBeat}
                hostPlayerLabel={hostPlayerLabel}
                hostTableId={hostTableId}
                onSetTablePhase={(tableNum, signature) => setTablePhase(tableNum, signature)}
                onSpotlight={spotlightTableOnTvs}
                onMove={(playerId, toTableNum) => movePlayerToTable(playerId, toTableNum)}
                onRemove={(playerId) => removePlayerFromEvent(playerId)}
                onNudgeTable={(tableNum) => nudgeActingPlayers(tableNum)}
                onSkipTable={(tableNum) => adminAdvanceTurn(tableNum)}
                onLastCall={(tableNum, closed) => lastCallForBets(tableNum, closed)}
                blindCall={
              <HostBlindCall
                showStartedAtMs={venueFloorBrief?.showStartedAtMs ?? null}
                handsLeft={handsLeft}
                players={venueFloorBrief?.fieldPlayerCount ?? 0}
                medianStack={venueFloorBrief?.medianStack ?? null}
                smallBlind={venueSmallBlind}
                bigBlind={venueBigBlind}
                nightMinutes={nightMinutes}
                onApply={applyBlindCall}
                onNightMinutes={(minutes) => {
                  const next = acceptedNightMinutes(minutes)
                  if (next == null) return
                  rememberNightMinutes(next)
                  setNightMinutes(next)
                }}
                onSmallBlind={setVenueSmallBlind}
                onBigBlind={setVenueBigBlind}
                shuffleEvery={shuffleEvery}
                onShuffleEvery={setShuffleEvery}
                onSave={() => {
                  saveVenueBlinds()
                  setVenueShuffleEvery(Math.min(20, Math.max(1, Math.floor(shuffleEvery) || 5)))
                }}
              />
                }
              />
            }
            onGoPreShow={() => selectHostMode('preshow')}
          />
        ) : null}

      </HostDeskShell>
    </div>
  )
}

export default HostApp

