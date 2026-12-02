import { Server, Socket } from 'socket.io'
import {
  forgetConnectedDisplay,
  listConnectedDisplays,
  rememberConnectedDisplay,
  takeConnectedDisplay,
  attachedDisplaysForRoomChange,
} from './display-roster'
import {
  canPreloadTriviaAnswer,
  createEmptyGame,
  addPlayer,
  removePlayer,
  undoLastChipMove,
  releasePlayer,
  isDisplayNameTaken,
  uniquePublicDisplayName,
  inChipContest,
  startGame,
  setQuestion,
  dealHoleCards,
  openBettingRound1,
  playersHoldingBetting,
  playersHaveHoleCards,
  dealInitialCards,
  dealCommunityCards,
  nextStreetReveal,
  streetPlanFrom,
  acceptedStreetPlan,
  venuePaceFrom,
  type VenuePace,
  HOLE_DEAL_DELAY_MS,
  holeDealFrom,
  type HoleDeal,
  placeBet,
  foldPlayer,
  submitAnswer,
  excuseGuess,
  replaceLockedGuess,
  forfeitOpenGuesses,
  answerCompositionForPlayer,
  communityIndicesFromAnswerComposition,
  inferAnswerComposition,
  PLAYER_ANSWER_DIGIT_CARD_COUNT,
  revealAnswer,
  ANSWER_REVEAL_WARNING_MS,
  answerRevealOpen,
  answerRevealWaitLabel,
  answerRevealWarning,
  guessingWindowClosed,
  seatOwesAGuess,
  advanceRevealToShowdown,
  endRound,
  setRaisesClosed,
  listPointsStandings,
  winnerScreensPayoutHint,
  winnerScreensReadyAt,
  formatTriviaNumber,
  isSubmittedAnswerComposableFromDeal,
  adminCloseBetting,
  adminAdvanceTurn,
  computeOptimalTableCount,
  planLobbyTableGroups,
  splitIntoTableSizes,
  shuffle,
  LOBBY_TABLE_ID,
  pickRandomQuestion,
  playerCheck,
  forcedTurnAction,
  playerCall,
  playerRaise,
  playerAllIn,
  SAMPLE_QUESTIONS,
  STARTER_QUESTION_SET,
  STARTER_SETLIST_ID,
  createStarterSetlist,
  buildDisplayPreviewGameState,
  parseMosaicPreviewCount,
  VENUE_NUMBERED_TABLE_MAX,
  VENUE_WALL_SEAT_SLOTS,
  rehearsalSeatDisplayName,
  rehearsalVenueTableRosterSizes,
  displayActingSeatIndex,
  displayBlindSeatIndices,
  balancedPhysicalSeats,
  chipsRequiredToCall,
  pctOfStackToCall,
  normalizeBettingTurn,
  previewChipPayoutByPlayerId,
  roundTriviaPoints,
  venueWallDisplayPot,
  feltSidePotAmount,
  venueShuffleDisplayFields,
  VENUE_CONDENSE_MAX_SEATS,
  VENUE_CONDENSE_MIN_SEATS,
  parsePlayerPhasePreview,
  VENUE_QUESTION_SET_LENGTH,
} from '@qhe/core'
import type { Question, GameState, PlayerPhasePreviewId } from '@qhe/core'
import type { 
  ClientHello,
  DisplayLayoutPayload,
  DisplayVenueTileSnapshot,
  DisplayVenueWallSnapshot,
  HostVenueFeltBeatRow,
  PlayerVenueBrief,
  ServerAck, 
  DealCardsAction,
  BetAction,
  FoldAction,
  SubmitAnswerAction,
  StartAnsweringAction,
  RevealAnswerAction,
  EndRoundAction,
  NewGameAction,
  CheckAction,
  CallAction,
  RaiseAction,
  AllInAction,
  AdminCloseBettingAction,
  AdminAdvanceTurnAction,
  AdminSetBlindsAction,
} from '@qhe/net'
import { normalizeDisplayLayoutPayload, TABLE_PHASE_OVERRIDES } from '@qhe/net'
import {
  addVirtualPlayers as spawnVirtualPlayers,
  removeAllVirtualPlayers,
  advanceVirtualBettingStep,
  runVirtualPlayerSimulation as simulateVirtualPlayers,
  tableIsCpuOnly,
  tableHasVirtualSeat,
  liveVirtualCount,
  noteGuessNudge,
} from './virtual-players'
import { planVenueWageringOrchestration } from './venue-wagering-orchestration'
import { nightAwards, soleChipWinner, type NightAwards } from './venue-endgame'
import {
  applyVenueCondenseAfterRound,
  venueCondenseSnapshotFromRooms,
  venueSeatingAnnouncementFromResult,
} from './venue-condense'
import {
  featureFlagView,
  isFeatureRequestedNow,
  loadVenueFeatureFlagsFromDisk,
  noteFeatureFlagHandBoundary,
  setFeatureFlagRequested,
  setFeatureSafeModeRequested,
} from './venue-feature-flags'
import { clearReDeal, composeVenueReDeal, currentReDeal } from './re-deal'
import { RE_DEAL_FLAG_ID, reDealShouldRun } from '@qhe/core'
import {
  alignVenueShuffleCounterAfterManualShuffle,
  getVenueHandsCompleted,
  getVenueShuffleEvery,
  isVenueShuffleHeld,
  getVenueShowStartedAt,
  loadVenueShuffleSettingsFromDisk,
  noteVenueFieldPeak,
  noteVenueHandClock,
  noteVenuePhaseClock,
  noteVenueShowStarted,
  recordVenueShuffleHandCompleted,
  resetVenueShuffleCounter,
  setVenueShuffleEvery,
  setVenueSkipNextShuffle,
  venuePhaseClockKey,
} from './venue-shuffle-settings'
import {
  fastForwardTableToShowdown,
  rehearsalFallbackQuestion,
} from './rehearsal-fast-forward'
import {
  buildHostVenueFloorBrief,
  chipGuessTotals,
  clearVenueHostHandOnNewQuestion,
  clearVenueHostLog,
  getVenueLastHandDisplay,
  recordVenueHostHandResults,
  forgetLatestBetMove,
  recordVenueMovesBetweenStates,
  rememberVenueTriviaField,
  setVenueLastHandDisplay,
  attachVenueLastHandSeating,
  clearVenueLastHandDisplay,
  shortPlayerName,
  venueWallLastHandFields,
  type HostTableGuesses,
} from './venue-host-log'
import { publicScoreSeats, scoreBoards } from './player-public-scores'
import {
  coerceImportQuestions,
  pruneSetlistRefs,
  sharePlaylistsAcrossRooms,
  type VenueLibraryData,
} from './venue-library-persist'
import { loadVenueLibraries, persistVenueLibraries } from './venue-library-db'
import { fromSnapshotRows, type RoomSnapshotRow } from './room-snapshot'
import { readVenuePlayheads, venuePlayheadFile, writeVenuePlayheads } from './venue-playhead'
import {
  loadVenueAnswerWindowSettingsFromDisk,
  initAnswerWindowEnvDefault,
  getVenueAnswerWindowSeconds,
  setVenueAnswerWindowSecondsPersist,
  resolveAnswerWindowSecondsForStart,
  ANSWER_WINDOW_MIN_SEC,
  ANSWER_WINDOW_MAX_SEC,
} from './venue-answer-window-settings'
import {
  applyEffectiveBlindsToGameState,
  blindsShownForVenue,
  handBlindsAreLocked,
  clearTableBlindsOverride,
  effectiveBlindsForSessionKey,
  hostLibraryBlindsPayload,
  publishedTableBlinds,
  loadVenueBlindSettingsFromDisk,
  getVenueBlindSettings,
  noteShownVenueBlinds,
  recordVenueHandCompleted,
  setTableBlindsOverride,
  setVenueBlindStructurePersist,
  setVenueBlindsPersist,
} from './venue-blind-settings'
import {
  clearPlayerSocketRegistry,
  clearPlayerSocketsForIds,
  getSocketForPlayer,
  initPlayerSocketRegistry,
  playerIdForSocket,
  playerOfflineSec,
  registerPlayerSocket,
  transferPlayerSocket,
  unregisterPlayerSocket,
} from './player-socket-registry'
import { requiredHostSecret } from './host-auth'
import { handSecretsArePublic, redactGameStateForViewer } from './audience-view'
import { cardsViewerId } from './cards-viewer'
import {
  clearVenueScoresWatch,
  commitVenueScoresOnQuestion,
  noteVenuePublicScores,
  venueScoresCue,
} from './venue-scores-watch'

export {
  clearVenueScoresWatch,
  commitVenueScoresOnQuestion,
  noteVenuePublicScores,
  venueScoresCue,
}

export {
  clearPlayerSocketRegistry,
  clearPlayerSocketsForIds,
  getSocketForPlayer,
  playerIdForSocket,
  registerPlayerSocket,
  unregisterPlayerSocket,
}

export type { SubmitAnswerAction }

export {
  addPlayer,
  adminAdvanceTurn,
  adminCloseBetting,
  canPreloadTriviaAnswer,
  ANSWER_WINDOW_MAX_SEC,
  ANSWER_WINDOW_MIN_SEC,
  applyEffectiveBlindsToGameState,
  attachVenueLastHandSeating,
  clearTableBlindsOverride,
  clearVenueHostLog,
  clearVenueLastHandDisplay,
  coerceImportQuestions,
  computeOptimalTableCount,
  createEmptyGame,
  planLobbyTableGroups,
  createStarterSetlist,
  endRound,
  foldPlayer,
  formatTriviaNumber,
  hostLibraryBlindsPayload,
  isDisplayNameTaken,
  isSubmittedAnswerComposableFromDeal,
  liveVirtualCount,
  LOBBY_TABLE_ID,
  pickRandomQuestion,
  placeBet,
  playerAllIn,
  playerCall,
  playerCheck,
  playerRaise,
  playersHaveHoleCards,
  pruneSetlistRefs,
  recordVenueHandCompleted,
  recordVenueHostHandResults,
  recordVenueShuffleHandCompleted,
  removeAllVirtualPlayers,
  resetVenueShuffleCounter,
  resolveAnswerWindowSecondsForStart,
  revealAnswer,
  setTableBlindsOverride,
  setVenueAnswerWindowSecondsPersist,
  setVenueBlindStructurePersist,
  setVenueBlindsPersist,
  setVenueLastHandDisplay,
  shuffle,
  spawnVirtualPlayers,
  splitIntoTableSizes,
  STARTER_QUESTION_SET,
  STARTER_SETLIST_ID,
  startGame,
  submitAnswer,
  tableIsCpuOnly,
  VENUE_CONDENSE_MAX_SEATS,
  VENUE_CONDENSE_MIN_SEATS,
  VENUE_NUMBERED_TABLE_MAX,
  venueSeatingAnnouncementFromResult,
}

export let io!: Server

export function bindGameIo(server: Server) {
  io = server
}

/** Last displayHeartbeat epoch ms per venue → socketId (presence / health). */
export const displayHeartbeatByVenue = new Map<string, Map<string, number>>()

export function normalizeVenueCode(roomCode: string): string {
  return roomCode.trim().toUpperCase()
}

export function normalizeTableId(tableId: string | undefined): string {
  const t = (tableId ?? '1').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || '1'
  return t
}

/** One isolated table roster + deck + phase inside a venue (maps to sockets + persisted state key). */
export function tableSessionKey(venueCode: string, tableId?: string): string {
  return `${normalizeVenueCode(venueCode)}:${normalizeTableId(tableId)}`
}

export const rooms = new Map<string, GameState>()
/** Soft guide deadline (epoch ms) for the venue answer countdown UI — host must reveal. */
export const venueShowdownAtMs = new Map<string, number>()
export const venueOrchestrationGuard = new Set<string>()
export const venueRevealToShowdownTimers = new Map<string, ReturnType<typeof setTimeout>>()
export let venueLibraries = new Map<string, VenueLibraryData>()
export const venuePlayhead = new Map<string, { setlistId: string | null; nextIndex: number }>()

export function rememberPlayhead(
  venueCode: string,
  ph: { setlistId: string | null; nextIndex: number },
): void {
  venuePlayhead.set(normalizeVenueCode(venueCode), ph)
  writeVenuePlayheads(venuePlayheadFile(), venuePlayhead)
}

export function loadVenuePlayheadFromDisk(): void {
  for (const [vn, ph] of readVenuePlayheads(venuePlayheadFile())) venuePlayhead.set(vn, ph)
}

export function clearVenueWageringOrchestrationState(venueCode: string) {
  venueShowdownAtMs.delete(normalizeVenueCode(venueCode))
}

export function clearVenueRevealBeatTimer(venueCode: string) {
  const vn = normalizeVenueCode(venueCode)
  const t = venueRevealToShowdownTimers.get(vn)
  if (t != null) clearTimeout(t)
  venueRevealToShowdownTimers.delete(vn)
}

/** Epoch ms when Pay winners unlocks. The answer card has to finish first. */
const venueWinnerScreensReadyAtMs = new Map<string, number>()

export function clearVenueWinnerScreens(venueCode: string) {
  venueWinnerScreensReadyAtMs.delete(normalizeVenueCode(venueCode))
}

/** Remember the first moment this hand's winner screens went up. A second call does not extend them. */
export function noteVenueWinnerScreens(venueCode: string, nowMs = Date.now()) {
  const vn = normalizeVenueCode(venueCode)
  if (venueWinnerScreensReadyAtMs.has(vn)) return
  const tables = venuePlayableSnapshots(vn).filter(
    (row) => row.gs.phase === 'showdown' || row.gs.phase === 'reveal',
  ).length
  if (tables === 0) return
  venueWinnerScreensReadyAtMs.set(vn, winnerScreensReadyAt(nowMs, tables))
}

export function venueWinnerScreensReadyAtFor(venueCode: string): number | null {
  return venueWinnerScreensReadyAtMs.get(normalizeVenueCode(venueCode)) ?? null
}

export function venueWinnerScreensBlockPayout(venueCode: string, nowMs = Date.now()): string | null {
  return winnerScreensPayoutHint(venueWinnerScreensReadyAtFor(venueCode), nowMs)
}

/** Host reveal goes straight to showdown. The old 8s reveal beat never drew on the TV. */
export function scheduleVenueRevealToShowdown(venueCode: string) {
  const vn = normalizeVenueCode(venueCode)
  clearVenueRevealBeatTimer(vn)
  const rows = venuePlayableSnapshots(vn)
  let advanced = 0
  for (const { tk } of rows) {
    let gs = rooms.get(tk)
    if (!gs || gs.phase !== 'reveal') continue
    gs = advanceRevealToShowdown(gs)
    rooms.set(tk, gs)
    emitVenueTableState(tk, gs)
    advanced++
  }
  if (advanced > 0) {
    noteVenueWinnerScreens(vn)
    emitDisplayVenueSnapshotNow(vn)
  }
}

const answerWindowTimers = new Map<string, ReturnType<typeof setTimeout>>()
const tableAnswerTimers = new Map<string, ReturnType<typeof setTimeout>>()
const answerRevealTimers = new Map<string, ReturnType<typeof setTimeout>>()
const answerRevealStarted = new Set<string>()

export function clearAnswerRevealClocks(): void {
  for (const timer of answerWindowTimers.values()) clearTimeout(timer)
  for (const timer of answerRevealTimers.values()) clearTimeout(timer)
  for (const timer of tableAnswerTimers.values()) clearTimeout(timer)
  answerWindowTimers.clear()
  answerRevealTimers.clear()
  tableAnswerTimers.clear()
  answerRevealStarted.clear()
}

function cancelAnswerRevealTimer(vn: string): void {
  const timer = answerRevealTimers.get(vn)
  if (timer) clearTimeout(timer)
  answerRevealTimers.delete(vn)
}

/** A new guessing window forgets a warning left over from the previous hand. */
export function beginAnswerWindow(venueCode: string, fireAtMs: number): void {
  const vn = normalizeVenueCode(venueCode)
  cancelAnswerRevealTimer(vn)
  answerRevealStarted.delete(vn)
  armVenueAnswerGuideDeadline(vn, fireAtMs)
}

/** Remember the answer-guide deadline and close guessing when it runs out. */
export function armVenueAnswerGuideDeadline(venueCode: string, fireAtMs: number) {
  const vn = normalizeVenueCode(venueCode)
  venueShowdownAtMs.set(vn, fireAtMs)
  const prev = answerWindowTimers.get(vn)
  if (prev) clearTimeout(prev)
  const timer = setTimeout(() => {
    answerWindowTimers.delete(vn)
    if (isVenueHeld(vn)) return
    maybeStartAnswerReveal(vn)
  }, Math.max(0, fireAtMs - Date.now()))
  timer.unref?.()
  answerWindowTimers.set(vn, timer)
}

export function feltHasNextStreet(gs: GameState): boolean {
  const plan = streetPlanFrom(gs.round.streetPlan ?? gs.streetPlan)
  return nextStreetReveal(plan, gs.round.bettingRound ?? 1) != null
}

const venueStreetPlans = new Map<string, number[]>()

/** The street plan for this venue. Missing means the original hand: bet, then all 5, then bet. */
export function venueStreetPlan(venueCode: string): number[] {
  return venueStreetPlans.get(normalizeVenueCode(venueCode)) ?? streetPlanFrom(undefined)
}

/** Remember how this venue splits the 5 public cards, including tables already open. */
export function setVenueStreetPlan(venueCode: string, plan: number[]): boolean {
  const accepted = acceptedStreetPlan(plan)
  if (accepted == null) return false
  const vn = normalizeVenueCode(venueCode)
  venueStreetPlans.set(vn, accepted)
  const keys = [
    ...venuePlayableSnapshots(vn).map((row) => row.tk),
    tableSessionKey(vn, LOBBY_TABLE_ID),
  ]
  for (const tk of keys) {
    const gs = rooms.get(tk)
    if (!gs) continue
    const next = { ...gs, streetPlan: accepted }
    rooms.set(tk, next)
    emitVenueTableState(tk, next)
  }
  return true
}

const venuePaces = new Map<string, VenuePace>()

/** Sync until the host chooses otherwise. A restored table keeps the pace stamped on it. */
export function venuePace(venueCode: string): VenuePace {
  const vn = normalizeVenueCode(venueCode)
  const remembered = venuePaces.get(vn)
  if (remembered) return remembered
  const stamped = [
    ...venuePlayableSnapshots(vn).map((row) => row.gs.venuePace),
    rooms.get(tableSessionKey(vn, LOBBY_TABLE_ID))?.venuePace,
  ]
  const pace = venuePaceFrom(stamped.find((value) => value === 'async' || value === 'sync'))
  if (stamped.some((value) => value === 'async' || value === 'sync')) venuePaces.set(vn, pace)
  return pace
}

function armTableAnswerClock(sessionKey: string, fireAtMs: number): void {
  const prev = tableAnswerTimers.get(sessionKey)
  if (prev) clearTimeout(prev)
  const timer = setTimeout(() => {
    tableAnswerTimers.delete(sessionKey)
    const gs = rooms.get(sessionKey)
    if (!gs || isVenueHeld(gs.code)) return
    maybeStartAnswerReveal(gs.code)
  }, Math.max(0, fireAtMs - Date.now()))
  timer.unref?.()
  tableAnswerTimers.set(sessionKey, timer)
}

function openTableAnswering(sessionKey: string, gs: GameState): void {
  const vn = normalizeVenueCode(gs.code)
  const deadline = Date.now() + resolveAnswerWindowSecondsForStart(vn, null) * 1000
  const next: GameState = {
    ...gs,
    phase: 'answering',
    round: { ...gs.round, answerDeadline: deadline },
  }
  armTableAnswerClock(sessionKey, deadline)
  commitTableAdvance(sessionKey, gs, next)
  const opened = rooms.get(sessionKey)
  if (opened) playVirtualPlayers(sessionKey, opened)
}

/** One table, after its own betting street closes. Sync mode does nothing. */
function advanceAsyncTable(sessionKey: string): void {
  const gs = rooms.get(sessionKey)
  if (!gs || venuePace(gs.code) !== 'async' || isVenueHeld(gs.code)) return
  if (gs.phase !== 'betting' || gs.round.isBettingOpen !== false) return
  if (feltHasNextStreet(gs)) {
    const dealt = dealCommunityCards(gs)
    if (dealt === gs) return
    commitTableAdvance(sessionKey, gs, dealt)
    return
  }
  if ((gs.round.communityCards?.length ?? 0) >= 5) openTableAnswering(sessionKey, gs)
}

/** Host choice: tables share each beat, or each table moves until the answer. */
export function setVenuePace(venueCode: string, raw: unknown): VenuePace {
  const pace = venuePaceFrom(raw)
  const vn = normalizeVenueCode(venueCode)
  venuePaces.set(vn, pace)
  const keys = [
    ...venuePlayableSnapshots(vn).map((row) => row.tk),
    tableSessionKey(vn, LOBBY_TABLE_ID),
  ]
  for (const tk of keys) {
    const gs = rooms.get(tk)
    if (!gs) continue
    const next = { ...gs, venuePace: pace }
    rooms.set(tk, next)
    emitVenueTableState(tk, next, { skipOrchestration: true })
  }
  if (pace === 'async') {
    for (const row of venuePlayableSnapshots(vn)) advanceAsyncTable(row.tk)
  }
  return pace
}

const venueHoleDeals = new Map<string, HoleDeal>()
const holeDealAtMs = new Map<string, number>()
const holeDealTimers = new Map<string, ReturnType<typeof setTimeout>>()

/** Host deals until they choose otherwise. A restored table keeps the choice stamped on it. */
export function holeDeal(venueCode: string): HoleDeal {
  const vn = normalizeVenueCode(venueCode)
  const remembered = venueHoleDeals.get(vn)
  if (remembered) return remembered
  const stamped = [
    ...venuePlayableSnapshots(vn).map((row) => row.gs.holeDeal),
    rooms.get(tableSessionKey(vn, LOBBY_TABLE_ID))?.holeDeal,
  ]
  const choice = holeDealFrom(stamped.find((value) => value === 'auto' || value === 'host'))
  if (stamped.some((value) => value === 'auto' || value === 'host')) venueHoleDeals.set(vn, choice)
  return choice
}

function waitingOnHoleCards(vn: string): boolean {
  const rows = venuePlayableSnapshots(vn)
  return (
    rows.length > 0 &&
    rows.every(
      (row) =>
        row.gs.phase === 'question' &&
        row.gs.round.question != null &&
        !playersHaveHoleCards(row.gs),
    )
  )
}

function pauseHoleDeal(vn: string): void {
  const timer = holeDealTimers.get(vn)
  if (timer) clearTimeout(timer)
  holeDealTimers.delete(vn)
}

function cancelHoleDeal(vn: string): void {
  pauseHoleDeal(vn)
  holeDealAtMs.delete(vn)
}

export function clearHoleDealClocks(): void {
  for (const vn of holeDealTimers.keys()) pauseHoleDeal(vn)
  holeDealAtMs.clear()
  venueHoleDeals.clear()
}

function fireHoleDeal(vn: string): void {
  holeDealTimers.delete(vn)
  if (isVenueHeld(vn)) return
  holeDealAtMs.delete(vn)
  if (holeDeal(vn) !== 'auto' || !waitingOnHoleCards(vn)) return
  if (!autoDealHoleCardsOnVenue(vn)) return
  const opened = openBettingAfterQuestionOnVenue(vn)
  if (opened) markVenueShowStarted(vn)
  io.to(hostVenueRoom(vn)).emit(
    'toast',
    opened
      ? 'Hole cards dealt — wagering round 1 open (all tables).'
      : 'Hole cards dealt. Wagering did not open — check every table.',
  )
}

function scheduleHoleDeal(vn: string, fireAt: number): void {
  pauseHoleDeal(vn)
  holeDealAtMs.set(vn, fireAt)
  const timer = setTimeout(() => fireHoleDeal(vn), Math.max(0, fireAt - Date.now()))
  timer.unref?.()
  holeDealTimers.set(vn, timer)
}

function armHoleDealAfterQuestion(vn: string): void {
  if (holeDeal(vn) !== 'auto' || !waitingOnHoleCards(vn)) {
    cancelHoleDeal(vn)
    return
  }
  scheduleHoleDeal(vn, Date.now() + HOLE_DEAL_DELAY_MS)
}

function resumeHoleDeal(vn: string, elapsed: number): void {
  const at = holeDealAtMs.get(vn)
  if (at == null) return
  scheduleHoleDeal(vn, at + elapsed)
}

/** Host choice: deal and open betting yourself, or 10 seconds after each question. */
export function setVenueHoleDeal(venueCode: string, raw: unknown): HoleDeal {
  const choice = holeDealFrom(raw)
  const vn = normalizeVenueCode(venueCode)
  venueHoleDeals.set(vn, choice)
  const keys = [
    ...venuePlayableSnapshots(vn).map((row) => row.tk),
    tableSessionKey(vn, LOBBY_TABLE_ID),
  ]
  for (const tk of keys) {
    const gs = rooms.get(tk)
    if (!gs) continue
    const next = { ...gs, holeDeal: choice }
    rooms.set(tk, next)
    emitVenueTableState(tk, next, { skipOrchestration: true })
  }
  if (choice === 'auto') armHoleDealAfterQuestion(vn)
  else cancelHoleDeal(vn)
  return choice
}

/** Deal the next street's public cards on every seated felt whose clock is closed. */
export function dealCommunityBoardForVenue(vnRaw: string): boolean {
  const vn = normalizeVenueCode(vnRaw)
  const rows = venuePlayableSnapshots(vn)
  if (rows.length === 0) return false

  const ready = rows.every(
    (r) => r.gs.phase === 'betting' && r.gs.round.isBettingOpen === false && feltHasNextStreet(r.gs),
  )
  if (!ready) return false

  clearVenueWageringOrchestrationState(vn)
  let anyDealt = false
  for (const { tk } of rows) {
    let gs = rooms.get(tk)
    if (!gs) continue
    const communityBefore = gs.round.communityCards.length
    gs = dealCommunityCards(gs)
    const dealt = gs.round.communityCards.length > communityBefore
    if (dealt) anyDealt = true
    rooms.set(tk, gs)
    if (dealt) {
      emitVenueTableState(tk, gs, { skipOrchestration: true })
      playVirtualPlayers(tk, gs)
      io.to(tk).emit('dealingCommunityCards')
      const boardTableNum = tableNumFromSessionKey(gs.code, tk)
      if (boardTableNum != null) {
        io.to(displayVenueRoom(vn)).emit('dealingCommunityCards', {
          tableNum: boardTableNum,
        })
      }
    } else {
      emitVenueTableState(tk, gs, { skipOrchestration: true })
    }
  }
  if (!anyDealt) return false
  // The host dealt the street. Open guessing only when that street has nobody left to bet.
  applyVenueWageringOrchestration(vn)
  return true
}

export function applyVenueWageringOrchestration(venueCode: string) {
  const vn = normalizeVenueCode(venueCode)
  if (venueOrchestrationGuard.has(vn)) return
  venueOrchestrationGuard.add(vn)
  try {
    const seated = allSeatedTableSessionsInVenue(vn)
    const plan = planVenueWageringOrchestration({
      seatedTableKeys: seated,
      getState: (tk) => rooms.get(tk),
      currentShowdownAtMs: venueShowdownAtMs.get(vn),
    })

    if (plan.cancelShowdown) {
      clearVenueWageringOrchestrationState(vn)
    } else if (plan.scheduleShowdownAtMs != null) {
      armVenueAnswerGuideDeadline(vn, plan.scheduleShowdownAtMs)
    }

    if (plan.tableUpdates.length === 0) return

    let openedAnsweringWithTimer = false
    for (const update of plan.tableUpdates) {
      const prev = rooms.get(update.sessionKey)
      let gs = playVirtualPlayers(update.sessionKey, update.gameState)
      rooms.set(update.sessionKey, gs)
      emitStateToSession(update.sessionKey, gs)
      if (
        prev?.phase !== 'answering' &&
        gs.phase === 'answering' &&
        update.answerDeadlineMs != null
      ) {
        openedAnsweringWithTimer = true
      }
    }
    if (openedAnsweringWithTimer && plan.scheduleShowdownAtMs != null) {
      const sec = Math.max(1, Math.round((plan.scheduleShowdownAtMs - Date.now()) / 1000))
      io.to(hostVenueRoom(vn)).emit(
        'toast',
        `Answer window open — ${sec}s guide on all tables; reveal when you are ready.`,
      )
    }
    emitDisplayVenueSnapshotNow(vn)
  } finally {
    venueOrchestrationGuard.delete(vn)
  }
}

export async function persistVenues() {
  await persistVenueLibraries(venueLibraries)
}

export function hostVenueRoom(venueCode: string): string {
  return `HOST:${normalizeVenueCode(venueCode)}`
}

export function displayVenueRoom(venueCode: string): string {
  return `DISPLAY:${normalizeVenueCode(venueCode)}`
}

export function emitHostDisplayRoster(venueCode: string) {
  if (!io) return
  const vn = normalizeVenueCode(venueCode)
  io.to(hostVenueRoom(vn)).emit('hostDisplays', { displays: listConnectedDisplays(vn) })
}

/** Tell every public screen on this room to show the host's new code. */
export function tellDisplaysTheirRoom(current: string, next: string): void {
  if (!io) return
  const venueCode = normalizeVenueCode(next)
  for (const socketId of attachedDisplaysForRoomChange(current, venueCode)) {
    io.sockets.sockets.get(socketId)?.emit('displayVenueAssigned', { venueCode })
  }
}

export function attachDisplaySocket(venueCode: string, socketId: string, name: string) {
  const vn = normalizeVenueCode(venueCode)
  rememberConnectedDisplay(vn, socketId, name)
  emitHostDisplayRoster(vn)
}

export function detachDisplaySocket(socketId: string) {
  const dropped = forgetConnectedDisplay(socketId)
  if (!dropped) return
  displayHeartbeatByVenue.get(dropped.venueCode)?.delete(socketId)
  emitHostDisplayRoster(dropped.venueCode)
}

/** Host released this TV. Null when that socket is not attached to the venue. */
export function releaseDisplaySocket(venueCode: string, socketId: string) {
  const vn = normalizeVenueCode(venueCode)
  const row = takeConnectedDisplay(vn, socketId)
  if (!row) return null
  displayHeartbeatByVenue.get(vn)?.delete(socketId)
  emitHostDisplayRoster(vn)
  return row
}

export function playerVenueRoom(venueCode: string): string {
  return `PLAYER:${normalizeVenueCode(venueCode)}`
}

function venueNightScores(vn: string) {
  const lobbyGs = rooms.get(tableSessionKey(vn, LOBBY_TABLE_ID))
  const tableGames = allTableSessionsInVenue(vn)
    .map((tk) => rooms.get(tk))
    .filter((gs): gs is GameState => gs != null)
  const triviaGames = lobbyGs != null ? [lobbyGs, ...tableGames] : tableGames
  const field = rememberVenueTriviaField(vn, triviaGames)
  const seats = publicScoreSeats(
    venuePlayableSnapshots(vn)
      .filter((row) => Number.isFinite(row.n))
      .map((row) => ({ tableNum: row.n, players: row.gs.players })),
  )
  return { field, ...scoreBoards(seats, field) }
}

function scoresOnPlayerBrief(vn: string) {
  const night = venueNightScores(vn)
  const wallView = venueDisplayLayouts.get(vn)?.wallView
  if (wallView === 'leaderboard') return { scoresBoard: 'chips' as const, scores: night.chips }
  if (wallView === 'leaderboard-trivia') return { scoresBoard: 'trivia' as const, scores: night.trivia }
  return { scoresBoard: null, scores: [] as typeof night.chips }
}

function venueAwardTables(venueCode: string) {
  const vn = normalizeVenueCode(venueCode)
  return venuePlayableSnapshots(vn)
    .filter((row) => Number.isFinite(row.n))
    .map((row) => ({
      tableNum: row.n,
      phase: row.gs.phase,
      players: row.gs.players,
    }))
}

/** The last chip stack, once a hand has been paid and every occupied table is waiting. */
function venueChipWinner(venueCode: string): { name: string; tableNum: number; bankroll: number } | null {
  return soleChipWinner(getVenueHandsCompleted(normalizeVenueCode(venueCode)), venueAwardTables(venueCode))
}

function venueNightAwards(venueCode: string): NightAwards | null {
  const vn = normalizeVenueCode(venueCode)
  const field = venueNightScores(vn).field.map((row) => ({ name: row.name, points: row.answerPoints }))
  return nightAwards(getVenueHandsCompleted(vn), VENUE_QUESTION_SET_LENGTH, venueAwardTables(vn), field)
}

function awardNameList(rows: readonly { name: string }[]): string[] | null {
  const names = rows.map((row) => row.name.trim()).filter((name) => name.length > 0)
  return names.length > 0 ? names : null
}

/** Chip winner the phones and the host use to close the night. The TV still uses the last stack. */
export function venueEndgameWinnerName(venueCode: string): string | null {
  const awards = venueNightAwards(venueCode)
  if (awards == null) return null
  return awardNameList(awards.chipWinners)?.join(', ') ?? awardNameList(awards.pointsWinners)?.join(', ') ?? null
}

function venueEndgameNameFields(venueCode: string): {
  endgameChipNames: string[] | null
  endgamePointsNames: string[] | null
} {
  const awards = venueNightAwards(venueCode)
  return {
    endgameChipNames: awards == null ? null : awardNameList(awards.chipWinners),
    endgamePointsNames: awards == null ? null : awardNameList(awards.pointsWinners),
  }
}

export function buildPlayerVenueBrief(vnRaw: string): PlayerVenueBrief {
  const vn = normalizeVenueCode(vnRaw)
  const blindsSnap = hostLibraryBlindsPayload(vn)
  const blindRows = liveTableBlindRows(vn)
  const blindsOnFelt = blindsShownForVenue(blindRows, blindsSnap)
  const ph = getPlayhead(vn)
  const lib = venueLibraries.get(vn)
  let setlistCueNumber: number | null = null
  let setlistCueTotal: number | null = null
  if (ph.setlistId && lib) {
    const sl = lib.setlists.find((s) => s.id === ph.setlistId)
    if (sl && sl.questionIds.length > 0) {
      setlistCueTotal = sl.questionIds.length
      if (ph.nextIndex > 0 && ph.nextIndex <= sl.questionIds.length) {
        setlistCueNumber = ph.nextIndex
      }
    }
  }
  const condenseCounts = venueCondenseSnapshotFromRooms({
    venueCode: vn,
    getState: (tk) => rooms.get(tk),
    tableNumFromSessionKey,
    allTableSessionKeys: allTableSessionsInVenue,
  })
  const publicScores = scoresOnPlayerBrief(vn)
  const shuffleDisplay = venueShuffleDisplayFields({
    handsCompletedAtVenue: getVenueHandsCompleted(vn),
    liveTableCount: condenseCounts.liveTableCount,
    every: getVenueShuffleEvery(vn),
    skipNext: isVenueShuffleHeld(vn),
  })
  return {
    setlistCueNumber,
    setlistCueTotal,
    venueChipSurvivorCount: condenseCounts.chipSurvivorCount,
    venueLiveTableCount: condenseCounts.liveTableCount,
    venueSmallBlind: blindsOnFelt.smallBlind,
    venueBigBlind: blindsOnFelt.bigBlind,
    blindLevelNumber: blindsSnap.blindLevelIndex + 1,
    blindLevelCount: blindsSnap.blindLevelCount,
    handsUntilNextBlindLevel: blindsSnap.handsUntilNextLevel,
    venueHandsUntilShuffle: shuffleDisplay.handsUntilShuffle,
    venueShuffleEveryHands: shuffleDisplay.shuffleEveryHands,
    venueHeld: isVenueHeld(vn),
    venueShuffleHeld: isVenueShuffleHeld(vn),
    endgameWinnerName: venueEndgameWinnerName(vn),
    ...venueEndgameNameFields(vn),
    ...publicScores,
    blindChange: noteShownVenueBlinds(
      vn,
      blindsOnFelt.smallBlind,
      blindsOnFelt.bigBlind,
      Date.now(),
      blindRows.some((row) => handBlindsAreLocked(row.phase)),
    ),
  }
}

export function emitPlayerVenueBriefNow(vnRaw: string) {
  io.to(playerVenueRoom(vnRaw)).emit('playerVenueBrief', buildPlayerVenueBrief(vnRaw))
}

export const venueDisplayLayouts = new Map<string, DisplayLayoutPayload>()

/** Cosmetic TV mosaic. Not a game room and not the stored wall layout. */
export const venueMosaicPreview = new Map<string, number>()

export function setVenueMosaicPreview(venueCode: string, tableCount: number | null): number | null {
  const vn = normalizeVenueCode(venueCode)
  if (tableCount == null) {
    venueMosaicPreview.delete(vn)
    return null
  }
  const count = parseMosaicPreviewCount(tableCount)
  if (count == null) return venueMosaicPreview.get(vn) ?? null
  venueMosaicPreview.set(vn, count)
  return count
}

export function emitMosaicPreview(venueCode: string) {
  if (!io) return
  const vn = normalizeVenueCode(venueCode)
  const payload = { tableCount: venueMosaicPreview.get(vn) ?? null }
  io.to(displayVenueRoom(vn)).emit('displayMosaicPreview', payload)
  io.to(hostVenueRoom(vn)).emit('displayMosaicPreview', payload)
}

/** Cosmetic phone picture. Not a game room and not a phase change. */
export const venuePlayerPhasePreview = new Map<string, PlayerPhasePreviewId>()

export function setVenuePlayerPhasePreview(
  venueCode: string,
  scene: unknown,
): PlayerPhasePreviewId | null {
  const vn = normalizeVenueCode(venueCode)
  const parsed = parsePlayerPhasePreview(scene)
  if (parsed === undefined) return venuePlayerPhasePreview.get(vn) ?? null
  if (parsed === null) {
    venuePlayerPhasePreview.delete(vn)
    return null
  }
  venuePlayerPhasePreview.set(vn, parsed)
  return parsed
}

export function playerPhasePreviewPayload(venueCode: string): { scene: PlayerPhasePreviewId | null } {
  const vn = normalizeVenueCode(venueCode)
  return { scene: venuePlayerPhasePreview.get(vn) ?? null }
}

export function emitPlayerPhasePreview(venueCode: string) {
  if (!io) return
  const payload = playerPhasePreviewPayload(venueCode)
  const vn = normalizeVenueCode(venueCode)
  io.to(playerVenueRoom(vn)).emit('playerPhasePreview', payload)
  io.to(hostVenueRoom(vn)).emit('playerPhasePreview', payload)
}

export function normalizeDisplayFocusTable(raw: unknown): number | null {
  if (raw == null) return null
  if (typeof raw === 'number' && Number.isInteger(raw)) {
    if (raw >= 1 && raw <= VENUE_NUMBERED_TABLE_MAX) return raw
    return null
  }
  if (typeof raw === 'string') {
    const n = Number.parseInt(raw.trim(), 10)
    if (Number.isInteger(n) && n >= 1 && n <= VENUE_NUMBERED_TABLE_MAX) return n
    return null
  }
  return null
}

/** A new question puts the public TVs back on the table floor. */
export function showTablesOnQuestionStart(venueCode: string): void {
  const vn = normalizeVenueCode(venueCode)
  const current = venueDisplayLayouts.get(vn)
  const next: DisplayLayoutPayload = {
    layout: 'venueWall',
    focusTable: current?.focusTable ?? null,
    wallView: 'floor',
  }
  venueDisplayLayouts.set(vn, next)
  io.to(displayVenueRoom(vn)).emit('displayLayout', next)
}

export function parseDisplaySetLayoutPayload(payload: unknown): DisplayLayoutPayload | null {
  if (!payload || typeof payload !== 'object') return null
  const p = payload as Record<string, unknown>
  if (p.layout !== 'venueWall') return null
  return normalizeDisplayLayoutPayload(p)
}

/** Normalize persisted or legacy payloads (older builds stored `singleTable`). */
export function coerceDisplayLayoutPayload(raw: unknown): DisplayLayoutPayload {
  if (!raw || typeof raw !== 'object') return normalizeDisplayLayoutPayload(null)
  const o = raw as Record<string, unknown>
  if (o.layout === 'singleTable' && typeof o.tableId === 'string') {
    const tid = normalizeTableId(o.tableId.trim())
    const n = Number.parseInt(String(tid), 10)
    return normalizeDisplayLayoutPayload({
      layout: 'venueWall',
      focusTable: Number.isInteger(n) && n >= 1 && n <= VENUE_NUMBERED_TABLE_MAX ? n : null,
    })
  }
  if (o.layout === 'venueWall') {
    return normalizeDisplayLayoutPayload(o)
  }
  return normalizeDisplayLayoutPayload(null)
}

export function resolveDisplayLayoutForHello(venueCode: string, data: ClientHello): DisplayLayoutPayload {
  const k = normalizeVenueCode(venueCode)
  const stored = venueDisplayLayouts.get(k)
  if (stored != null) return coerceDisplayLayoutPayload(stored)
  if (data.displayVenueWall) {
    return normalizeDisplayLayoutPayload({
      layout: 'venueWall',
      focusTable: normalizeDisplayFocusTable(data.displayFocusTable),
    })
  }
  const tid = normalizeTableId(data.tableId ?? '1')
  const n = Number.parseInt(String(tid), 10)
  const focus = Number.isInteger(n) && n >= 1 && n <= VENUE_NUMBERED_TABLE_MAX ? n : null
  return normalizeDisplayLayoutPayload({ layout: 'venueWall', focusTable: focus })
}

export const DISPLAY_PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** Short code ↔ waiting display socket until host claims pairing */
export type DisplayPairingPending = { socketId: string; created: number }
export const displayPairByCode = new Map<string, DisplayPairingPending>()
export const displayPairCodeBySocketId = new Map<string, string>()

export type DisplaySockData = {
  sessionKey?: string
  role?: string
  hostAuthed?: boolean
  displayAwaitPairing?: boolean
  displayClientName?: string
  /** Normalized venue code for syncState / heartbeat without parsing session keys. */
  venueCode?: string
  /**
   * Seat this socket joined as. Stays put when a newer phone takes the action
   * socket, so the older screen still receives its own hole cards.
   */
  viewerPlayerId?: string
}

export function resolveVenueCodeForSocket(socket: Socket): string | null {
  const sockData = socket.data as DisplaySockData
  if (typeof sockData.venueCode === 'string' && sockData.venueCode.trim()) {
    return normalizeVenueCode(sockData.venueCode)
  }
  const sessionKey = getActiveSessionKey(socket)
  if (!sessionKey) return null
  const gs = rooms.get(sessionKey) as { code?: string } | undefined
  if (typeof gs?.code === 'string' && gs.code.trim()) {
    return normalizeVenueCode(gs.code)
  }
  const colon = sessionKey.indexOf(':')
  if (colon > 0) return normalizeVenueCode(sessionKey.slice(0, colon))
  return null
}

export function clearDisplayPairingForSocket(socketId: string) {
  const code = displayPairCodeBySocketId.get(socketId)
  if (!code) return
  displayPairCodeBySocketId.delete(socketId)
  displayPairByCode.delete(code)
}

export function mintDisplayPairingCode(): string {
  for (let attempts = 0; attempts < 120; attempts++) {
    let s = ''
    for (let i = 0; i < 4; i++) {
      s += DISPLAY_PAIRING_ALPHABET[Math.floor(Math.random() * DISPLAY_PAIRING_ALPHABET.length)]!
    }
    if (!displayPairByCode.has(s)) return s
  }
  return `Z${(100 + Math.floor(Math.random() * 900)).toString()}`
}

export function assignDisplayPairing(socket: Socket): string {
  clearDisplayPairingForSocket(socket.id)
  const code = mintDisplayPairingCode()
  displayPairByCode.set(code, { socketId: socket.id, created: Date.now() })
  displayPairCodeBySocketId.set(socket.id, code)
  return code
}

/** Join DISPLAY:{venue}, route layouts & felt session — shared by hello + pairing attach */
export function wireDisplaySocketToVenue(socket: Socket, venueCodeRaw: string, data: ClientHello) {
  const vn = normalizeVenueCode(venueCodeRaw)
  const sockData = socket.data as DisplaySockData
  sockData.displayAwaitPairing = false
  sockData.venueCode = vn
  sockData.role = 'display'

  socket.join(displayVenueRoom(vn))
  attachDisplaySocket(vn, socket.id, data.name)
  const layout = resolveDisplayLayoutForHello(vn, data)
  socket.emit('displayLayout', layout)

  const spotlightWatchTableId =
    layout.focusTable != null &&
    Number.isInteger(layout.focusTable) &&
    layout.focusTable >= 1 &&
    layout.focusTable <= VENUE_NUMBERED_TABLE_MAX
      ? String(layout.focusTable)
      : null

  let sessionTableIdRaw = spotlightWatchTableId

  if (
    !sessionTableIdRaw &&
    layout.focusTable == null &&
    typeof data.displayFocusTable === 'number'
  ) {
    const ftJoin = normalizeDisplayFocusTable(data.displayFocusTable)
    if (ftJoin != null) sessionTableIdRaw = String(ftJoin)
  }

  if (!sessionTableIdRaw) {
    sockData.sessionKey = undefined
    const ackWall: ServerAck = { ok: true, message: 'Connected successfully' }
    socket.emit('ack', ackWall)
    emitDisplayVenueSnapshotNow(vn)
    emitMosaicPreview(vn)
    return
  }

  const watchKey = tableSessionKey(vn, normalizeTableId(sessionTableIdRaw))
  socket.join(watchKey)
  sockData.sessionKey = watchKey
  const gs = rooms.get(watchKey)
  if (!gs) {
    /** Spotlight / felt preview only — numbered sessions are created when the host seats the lobby */
    const tid = normalizeTableId(sessionTableIdRaw)
    const tidN = Number.parseInt(String(tid), 10)
    const synthetic =
      Number.isInteger(tidN) && tidN >= 1 && tidN <= VENUE_NUMBERED_TABLE_MAX
        ? buildDisplayPreviewGameState(normalizeVenueCode(vn), tid)
        : createEmptyGame(vn, '', tid)
    socket.emit('ack', { ok: true, message: 'Connected successfully' } satisfies ServerAck)
    emitStateToSocket(socket, runVirtualPlayerSimulation(synthetic))
    emitDisplayVenueSnapshotNow(vn)
    emitMosaicPreview(vn)
    return
  }

  playVirtualPlayers(watchKey, gs)
  const ackDs: ServerAck = { ok: true, message: 'Connected successfully' }
  socket.emit('ack', ackDs)
  emitVenueTableState(watchKey, gs)
  emitMosaicPreview(vn)
}

export async function ensureVenueLibrary(venueCode: string): Promise<VenueLibraryData> {
  const k = normalizeVenueCode(venueCode)
  const created = !venueLibraries.has(k)
  if (created) {
    venueLibraries.set(k, {
      questions: STARTER_QUESTION_SET.map((q) => ({ ...q })),
      setlists: [createStarterSetlist(STARTER_QUESTION_SET)],
    })
  }
  sharePlaylistsAcrossRooms(venueLibraries)
  if (created) await persistVenues()
  return venueLibraries.get(k)!
}

export function getPlayhead(venueCode: string) {
  return (
    venuePlayhead.get(normalizeVenueCode(venueCode)) ?? {
      setlistId: null,
      nextIndex: 0,
    }
  )
}

/** Hard reset keeps the rundown and starts again at question 1. */
export function rewindVenuePlayhead(venueCode: string): void {
  const k = normalizeVenueCode(venueCode)
  const ph = venuePlayhead.get(k)
  if (!ph || ph.nextIndex === 0) return
  rememberPlayhead(k, { setlistId: ph.setlistId, nextIndex: 0 })
}

/** Unset playhead uses the starter list. An explicit clear stays free play. */
export function activePlayheadForLibrary(
  venueCode: string,
  lib: VenueLibraryData,
): { setlistId: string | null; nextIndex: number } {
  const k = normalizeVenueCode(venueCode)
  const stored = venuePlayhead.get(k)
  if (stored) return stored
  const starter =
    lib.setlists.find((s) => s.id === STARTER_SETLIST_ID && s.questionIds.length > 0) ??
    lib.setlists.find((s) => s.questionIds.length > 0)
  if (!starter) return { setlistId: null, nextIndex: 0 }
  const ph = { setlistId: starter.id, nextIndex: 0 }
  rememberPlayhead(k, ph)
  return ph
}

/** After a question is on the tables, the next cue is the following item in the active list. */
export function noteShownQuestion(venueCode: string, questionId: string, lib: VenueLibraryData) {
  const ph = activePlayheadForLibrary(venueCode, lib)
  if (!ph.setlistId) return
  const sl = lib.setlists.find((s) => s.id === ph.setlistId)
  if (!sl) return
  const idx = sl.questionIds.indexOf(questionId)
  if (idx < 0) return
  const nextIndex = Math.max(ph.nextIndex, idx + 1)
  rememberPlayhead(venueCode, { setlistId: ph.setlistId, nextIndex })
}

export async function buildHostLibraryPayload(venueCode: string) {
  const k = normalizeVenueCode(venueCode)
  const lib = await ensureVenueLibrary(k)
  const ph = activePlayheadForLibrary(k, lib)
  return {
    questions: lib.questions.map((q) => ({ ...q })),
    setlists: lib.setlists.map((s) => ({
      ...s,
      questionIds: [...s.questionIds],
    })),
    activeSetlistId: ph.setlistId,
    activeSetlistNextIndex: ph.nextIndex,
    answerWindowSeconds: getVenueAnswerWindowSeconds(k),
    venueBlinds: hostLibraryBlindsPayload(k),
  }
}

function liveTableBlindRows(vn: string) {
  return venuePlayableSnapshots(vn).map((row) => ({
    phase: row.gs.phase,
    smallBlind: row.gs.smallBlind,
    bigBlind: row.gs.bigBlind,
  }))
}

/** Push persisted venue blinds onto every session (respects per-table overrides). */
export function syncVenueBlindsToAllSessions(vn: string) {
  for (const tk of allVenueSessionKeys(vn)) {
    const gs = rooms.get(tk)
    if (!gs) continue
    const next = applyEffectiveBlindsToGameState(gs, vn, tk)
    if (next.smallBlind !== gs.smallBlind || next.bigBlind !== gs.bigBlind) {
      rooms.set(tk, next)
      emitStateToSession(tk, next)
    }
  }
}

export async function emitHostLibrary(venueCode: string) {
  io.to(hostVenueRoom(venueCode)).emit('hostLibrary', await buildHostLibraryPayload(venueCode))
}

export function pruneIdFromAllSetlists(lib: VenueLibraryData, questionId: string) {
  for (const sl of lib.setlists) {
    sl.questionIds = sl.questionIds.filter((id) => id !== questionId)
  }
}

export function sanitizeSetlistQuestionIds(lib: VenueLibraryData, ids: string[]): string[] {
  const known = new Set(lib.questions.map((q) => q.id))
  return ids.filter((id) => known.has(id))
}

/** Authenticated host desk. A deployed server with no HOST_SECRET fails closed. */
export function assertHostRole(socket: Socket): boolean {
  const sd = socket.data as { role?: string; hostAuthed?: boolean }
  if (sd.role !== 'host') {
    socket.emit('toast', 'Only the host can perform this action.')
    return false
  }
  const required = requiredHostSecret()
  if (!required) {
    socket.emit('toast', 'Host login is not configured on this server.')
    return false
  }
  if (!sd.hostAuthed) {
    socket.emit('toast', 'Host session is not authenticated (check HOST_SECRET).')
    return false
  }
  return true
}

/** Point every felt in the venue at this host socket (hello / reclaim). */
export function bindSocketAsVenueHost(socket: Socket, venueCode: string): void {
  const vn = normalizeVenueCode(venueCode)
  for (const tk of allVenueSessionKeys(vn)) {
    const gs = rooms.get(tk)
    if (gs) rooms.set(tk, { ...gs, hostId: socket.id })
  }
}

/**
 * Live table control. Authenticated host desks reclaim a stale `hostId` binding
 * (reconnect, Assign moving the socket, second tab closed, table switch) instead
 * of toast-blocking Run show. Library edits use {@link assertHostRole} only.
 */
export function assertVenueHost(socket: Socket, gs: { hostId: string; code: string }): boolean {
  if (!assertHostRole(socket)) return false
  if (socket.id !== gs.hostId) {
    bindSocketAsVenueHost(socket, gs.code)
    // Keep the caller's local snapshot aligned so the end-of-handler rooms.set
    // does not write the old hostId back over the rebind.
    gs.hostId = socket.id
  }
  return true
}

export function getActiveSessionKey(socket: Socket): string | undefined {
  const fromData = (socket.data as { sessionKey?: string }).sessionKey
  if (typeof fromData === 'string' && fromData.length > 0) return fromData
  const ids = Array.from(socket.rooms)
  return ids.length > 1 ? ids[1] : undefined
}

/** Socket map keys belonging to every table in one venue (`VENUE:tableId`). */
export function venueSessionKeyPrefix(venueCode: string): string {
  return `${normalizeVenueCode(venueCode)}:`
}

export function isLobbySessionKey(sessionKey: string): boolean {
  return sessionKey.endsWith(`:${LOBBY_TABLE_ID}`)
}

/** A numbered felt room. Player, host, and display rooms stay joined across a move. */
export function isFeltSessionRoom(room: string): boolean {
  if (!room.includes(':')) return false
  if (room.startsWith('PLAYER:') || room.startsWith('HOST:') || room.startsWith('DISPLAY:')) return false
  if (isLobbySessionKey(room)) return false
  return true
}

/** Next public name in this venue. The first Chris L. stays; a later one is Chris L. 2. */
export function publicNameForNewPlayer(venueCode: string, requested: string): string {
  const taken: string[] = []
  for (const sessionKey of allVenueSessionKeys(venueCode)) {
    const gs = rooms.get(sessionKey)
    if (!gs) continue
    for (const player of gs.players) taken.push(player.name)
  }
  return uniquePublicDisplayName(requested, taken)
}

export function allVenueSessionKeys(venueCode: string): string[] {
  const pref = venueSessionKeyPrefix(venueCode)
  return [...rooms.keys()].filter(k => k.startsWith(pref)).sort()
}

/** True once a host has opened this venue (rejects typo codes that would spawn empty rooms). */
export function venueHasHost(venueCode: string): boolean {
  for (const tk of allVenueSessionKeys(venueCode)) {
    const gs = rooms.get(tk)
    if (gs != null && typeof gs.hostId === 'string' && gs.hostId.trim().length > 0) {
      return true
    }
  }
  return false
}

/** Playable tables only (excludes lobby pool). */
export function allTableSessionsInVenue(venueCode: string): string[] {
  return allVenueSessionKeys(venueCode).filter(k => !isLobbySessionKey(k))
}

/** Humans are already in chairs. A new phone plays for points instead of taking chips. */
export function venueSeatsAreAssigned(venueCode: string): boolean {
  if (venueAudienceWelcomeExpired.has(normalizeVenueCode(venueCode))) return true
  for (const key of allTableSessionsInVenue(venueCode)) {
    const gs = rooms.get(key)
    if (gs?.players.some((player) => !player.id.startsWith('vp:'))) return true
  }
  return false
}

/** Numbered felts with at least one seated player — lockstep host cues ignore empty sessions. */
export function allSeatedTableSessionsInVenue(venueCode: string): string[] {
  return allTableSessionsInVenue(venueCode).filter((tk) => {
    const gs = rooms.get(tk)
    return gs != null && gs.players.length > 0
  })
}

/** Lowest numbered felt that already has players, for a host refresh that landed in the empty lobby. */
export function lowestSeatedTableInVenue(venueCode: string): { sessionKey: string; tableId: string } | null {
  const vn = normalizeVenueCode(venueCode)
  let best: { sessionKey: string; n: number } | null = null
  for (const tk of allSeatedTableSessionsInVenue(vn)) {
    const n = tableNumFromSessionKey(vn, tk)
    if (n == null) continue
    if (!best || n < best.n) best = { sessionKey: tk, n }
  }
  return best ? { sessionKey: best.sessionKey, tableId: String(best.n) } : null
}

/** Seats labeled on the public venue-wall mosaic (matches felt chair count in UI). */
export const VENUE_WALL_SEAT_COUNT = VENUE_WALL_SEAT_SLOTS

/** Seats wired into the venue wall / welcome mosaic (human + rehearsal CPU vp:*). */
export function welcomeWallSeatCount(gs: GameState): number {
  return gs.players.length
}

function guessLockedOnSeat(player: GameState['players'][number]): boolean {
  const submitted = player.submittedAnswer
  return (typeof submitted === 'number' && Number.isFinite(submitted)) || player.answerForfeited === true
}

/** Players past the eight felt chairs. They are not part of the reveal count. */
function namesPastTheFelt(players: GameState['players']): { names: string[]; guessLocked: boolean[] } {
  const names: string[] = []
  const guessLocked: boolean[] = []
  for (const player of players.slice(VENUE_WALL_SEAT_COUNT)) {
    const name = typeof player.name === 'string' ? player.name.trim() : ''
    if (name === '') continue
    names.push(name)
    guessLocked.push(guessLockedOnSeat(player))
  }
  return { names, guessLocked }
}

function finiteSubmittedGuess(player: GameState['players'][number]): number | null {
  const submitted = player.submittedAnswer
  return typeof submitted === 'number' && Number.isFinite(submitted) ? submitted : null
}

/** Current locked guesses for the host brief. The public tiles never receive these numbers while guessing. */
export function hostTableGuesses(gs: GameState, tableNum: number): HostTableGuesses {
  const unseatedGuesses: (number | null)[] = []
  for (const player of gs.players.slice(VENUE_WALL_SEAT_COUNT)) {
    const name = typeof player.name === 'string' ? player.name.trim() : ''
    if (name === '') continue
    unseatedGuesses.push(finiteSubmittedGuess(player))
  }
  return {
    tableNum,
    seatGuesses: scatterRosterToChairs(gs.players, null, finiteSubmittedGuess),
    unseatedGuesses,
  }
}

/** Place a dense roster onto the 8 chairs with as even a ring as the count allows. */
function scatterRosterToChairs<T>(
  players: GameState['players'],
  empty: T,
  pick: (player: GameState['players'][number], rosterIndex: number) => T,
): T[] {
  const seats = balancedPhysicalSeats(players.length, VENUE_WALL_SEAT_COUNT)
  const out = Array.from({ length: VENUE_WALL_SEAT_COUNT }, () => empty)
  for (let i = 0; i < players.length; i++) {
    const player = players[i]
    const seat = seats[i]
    if (player == null || seat == null) continue
    out[seat] = pick(player, i)
  }
  return out
}

function chairForRosterIndex(rosterIndex: number, rosterCount: number): number {
  if (rosterIndex < 0 || rosterIndex >= rosterCount) return rosterIndex
  return balancedPhysicalSeats(rosterCount, VENUE_WALL_SEAT_COUNT)[rosterIndex] ?? rosterIndex
}

/** Hidden on displays after venue-wide Start Game until New Game resets the venue. */
export const venueAudienceWelcomeExpired = new Set<string>()

/** Keep seating chart on TVs for at least this long after assign (ms). */
export const SEATING_CHART_MIN_VISIBLE_MS = 60_000
export const venueSeatingChartPinnedUntilMs = new Map<string, number>()

/** Host nudge → auto check/fold if the acting human still hasn't acted. */
export const HUMAN_NUDGE_TIMEOUT_MS = 30_000
export const humanTurnTimers = new Map<string, ReturnType<typeof setTimeout>>()
/** sessionKey → epoch ms when a host-nudged shot clock expires (unset until nudged). */
export const humanTurnDeadlineMs = new Map<string, number>()
/** sessionKey → `${playerId}:${seatIndex}` the deadline applies to (cleared when the actor changes). */
export const humanTurnActorKey = new Map<string, string>()

/** Venue codes whose phones, TVs, and cue bar are frozen until the host resumes. */
const venueHeld = new Set<string>()
const venueHoldStartedAtMs = new Map<string, number>()
/** Venues frozen by a server restart (not by the host); a returning host resumes these. */
const venueHeldByRestart = new Set<string>()

export function isVenueHeld(venueCode: string): boolean {
  return venueHeld.has(normalizeVenueCode(venueCode))
}

export function markVenueShowStarted(code: string): void {
  const vn = normalizeVenueCode(code)
  if (!venueAudienceWelcomeExpired.has(vn)) {
    venueAudienceWelcomeExpired.add(vn)
    emitDisplayVenueSnapshotNow(vn)
  }
}

/** Drop the join hero once any seated felt leaves lobby (covers setlist/bank paths that skip Start Game). */
export function syncVenueAudienceWelcomeFromTiles(vnRaw: string, tiles: DisplayVenueTileSnapshot[]): void {
  const vn = normalizeVenueCode(vnRaw)
  const playing = tiles.some((t) => t.seated > 0 && t.phase !== 'lobby')
  if (playing) noteVenueShowStarted(vn)
  if (venueAudienceWelcomeExpired.has(vn) || !playing) return
  venueAudienceWelcomeExpired.add(vn)
}

export function tableNumFromSessionKey(venueCode: string, sessionKey: string): number | null {
  const vn = normalizeVenueCode(venueCode)
  const pref = `${vn}:`
  if (!sessionKey.startsWith(pref)) return null
  const rest = sessionKey.slice(pref.length)
  if (rest === LOBBY_TABLE_ID) return null
  const n = Number.parseInt(rest, 10)
  if (!Number.isInteger(n) || n < 1 || n > VENUE_NUMBERED_TABLE_MAX || String(n) !== rest) return null
  return n
}

export function moveHumanToTableSession(playerId: string, toSessionKey: string, tableId: string): void {
  const sock = getSocketForPlayer(playerId)
  if (!sock) return
  for (const r of [...sock.rooms]) {
    if (r === sock.id) continue
    if (isFeltSessionRoom(r)) sock.leave(r)
  }
  sock.join(toSessionKey)
  ;(sock.data as { sessionKey?: string }).sessionKey = toSessionKey
  sock.emit('seated', { tableId })
  const arrived = rooms.get(toSessionKey)
  if (arrived) emitStateToSession(toSessionKey, arrived)
}

export function runVirtualPlayerSimulation(state: GameState): GameState {
  if (isVenueHeld(state.code)) return state
  return simulateVirtualPlayers(state)
}

/** Drop a hold without shifting clocks. Used when the venue is wiped. */
export function clearVenueHold(venueCode: string): void {
  const vn = normalizeVenueCode(venueCode)
  venueHeld.delete(vn)
  venueHeldByRestart.delete(vn)
  venueHoldStartedAtMs.delete(vn)
  for (const { tk } of venuePlayableSnapshots(vn)) {
    clearHumanTurnTimerHandle(tk)
  }
}

/**
 * Freeze or resume the room.
 * Nudge clocks and answer guides keep the time that was left when the hold started.
 */
export function setVenueRoomHold(venueCode: string, held: boolean): boolean {
  const vn = normalizeVenueCode(venueCode)
  if (held) {
    if (venueHeld.has(vn)) return true
    venueHeld.add(vn)
    venueHoldStartedAtMs.set(vn, Date.now())
    cancelAnswerRevealTimer(vn)
    pauseHoleDeal(vn)
    for (const { tk } of venuePlayableSnapshots(vn)) {
      clearHumanTurnTimerHandle(tk)
    }
    emitDisplayVenueSnapshotNow(vn)
    return true
  }
  if (!venueHeld.has(vn)) return false
  const started = venueHoldStartedAtMs.get(vn) ?? Date.now()
  const elapsed = Math.max(0, Date.now() - started)
  venueHeld.delete(vn)
  venueHeldByRestart.delete(vn)
  venueHoldStartedAtMs.delete(vn)
  for (const { tk, gs } of venuePlayableSnapshots(vn)) {
    resumeHeldTable(vn, tk, gs, elapsed)
  }
  resumeOpenGuessNudge(vn)
  resumeHoleDeal(vn, elapsed)
  restoreAnswerGuideIfGuessing(vn)
  resumeAnswerRevealWarning(vn)
  emitDisplayVenueSnapshotNow(vn)
  return false
}

/** Guessing tables with no shared clock get the stored deadline, or a fresh 45s guide. */
function restoreAnswerGuideIfGuessing(vn: string): void {
  const rows = venuePlayableSnapshots(vn)
  if (rows.length === 0) return
  if (rows.some((row) => row.gs.phase !== 'answering')) return
  applyVenueWageringOrchestration(vn)
}

/** The nudge timer lives in memory. After a restart, finish it if the clock already ran out. */
function resumeOpenGuessNudge(vn: string): void {
  let fireAt: number | null = null
  for (const { gs } of venuePlayableSnapshots(vn)) {
    if (gs.round.guessNudge !== true) continue
    const deadline = gs.round.guessNudgeDeadline
    if (typeof deadline !== 'number' || !Number.isFinite(deadline)) continue
    if (fireAt == null || deadline < fireAt) fireAt = deadline
  }
  if (fireAt == null) return
  if (fireAt <= Date.now()) {
    forfeitOpenGuessesOnVenue(vn)
    return
  }
  armGuessNudgeTimeout(vn, fireAt)
}

function resumeHeldTable(vn: string, tk: string, gs: GameState, elapsed: number): void {
  const deadline = humanTurnDeadlineMs.get(tk)
  if (deadline != null) humanTurnDeadlineMs.set(tk, deadline + elapsed)
  let next = gs
  const answerDeadline = gs.round.answerDeadline
  if (typeof answerDeadline === 'number' && Number.isFinite(answerDeadline)) {
    next = {
      ...gs,
      round: {
        ...gs.round,
        answerDeadline: answerDeadline + elapsed,
        answerRevealAt: shiftEpoch(gs.round.answerRevealAt, elapsed),
        guessNudgeDeadline: shiftEpoch(gs.round.guessNudgeDeadline, elapsed),
      },
    }
    rooms.set(tk, next)
  }
  if (humanTurnDeadlineMs.has(tk)) scheduleHumanTurnTimeout(tk, next)
  emitVenueTableState(tk, next)
  const resumed = rooms.get(tk) ?? next
  noteAnswerGuide(vn, resumed.round.answerDeadline)
  playVirtualPlayers(tk, resumed)
}

function shiftEpoch(value: number | undefined, elapsed: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return value
  return value + elapsed
}

function noteAnswerGuide(venueCode: string, deadline: number | undefined): void {
  if (typeof deadline !== 'number' || !Number.isFinite(deadline)) return
  const current = venueShowdownAtMs.get(venueCode)
  if (current == null || deadline > current) armVenueAnswerGuideDeadline(venueCode, deadline)
}

/**
 * After a restart: refill the rooms map from saved tables and freeze each venue, dated to its
 * last save, so a later resume pushes answer deadlines back by the whole outage.
 */
export function restoreRoomsFromSnapshot(
  rows: readonly RoomSnapshotRow[],
  nowMs: number = Date.now(),
  onSkip: (sessionKey: string, reason: string) => void = (key, reason) =>
    console.warn(`[snapshot] skipped ${key}: ${reason}`),
): { tables: number; venues: string[] } {
  const restored = fromSnapshotRows(rows, onSkip)
  const lastSavedByVenue = new Map<string, number>()
  for (const row of rows) {
    if (!restored.has(row.sessionKey)) continue
    const vn = normalizeVenueCode(row.sessionKey.split(':')[0] ?? '')
    const saved = row.savedAtMs ?? nowMs
    lastSavedByVenue.set(vn, Math.max(lastSavedByVenue.get(vn) ?? 0, saved))
  }
  for (const [key, gs] of restored) rooms.set(key, gs)
  for (const [vn, savedAtMs] of lastSavedByVenue) {
    venueHeld.add(vn)
    venueHeldByRestart.add(vn)
    venueHoldStartedAtMs.set(vn, savedAtMs)
  }
  return { tables: restored.size, venues: [...lastSavedByVenue.keys()].sort() }
}

/** Host came back: resume a venue that was frozen by a restart. Returns false if it was not. */
export function resumeVenueAfterRestartIfHeld(venueCode: string): boolean {
  const vn = normalizeVenueCode(venueCode)
  if (!venueHeldByRestart.has(vn)) return false
  setVenueRoomHold(vn, false)
  return true
}

function withDealerInRange(gs: GameState): GameState {
  const n = gs.players.length
  if (n <= 0) return gs
  const dealer = gs.round.dealerIndex
  if (Number.isInteger(dealer) && dealer >= 0 && dealer < n) return gs
  return { ...gs, round: { ...gs.round, dealerIndex: 0 } }
}

/** Drop one player from whichever felt or the waiting room holds them. Does not emit. */
export function dropPlayerFromVenue(
  venueCode: string,
  playerId: string,
): { ok: true; name: string; tableLabel: string; sessionKey: string } | { ok: false; message: string } {
  const id = playerId.trim()
  if (!id) return { ok: false, message: 'Pick a player to remove.' }
  const found = findPlayerSessionInVenue(venueCode, id)
  if (!found) return { ok: false, message: 'That player is not in this event.' }
  const player = found.gameState.players.find((p) => p.id === id)
  if (!player) return { ok: false, message: 'That player is not in this event.' }
  const next = releasePlayer(found.gameState, id)
  rooms.set(found.sessionKey, next)
  const tableLabel = isLobbySessionKey(found.sessionKey) ? 'the waiting room' : `table ${found.tableId}`
  return { ok: true, name: shortPlayerName(player.name), tableLabel, sessionKey: found.sessionKey }
}

/** Quit or host remove. Chips already in the pot stay. The phone is told the seat is gone. */
export function releaseSeatedPlayer(
  venueCode: string,
  playerId: string,
  reason: 'quit' | 'remove',
): { ok: true; message: string } | { ok: false; message: string } {
  const dropped = dropPlayerFromVenue(venueCode, playerId)
  if (!dropped.ok) return dropped
  const message =
    reason === 'quit'
      ? `${dropped.name} left ${dropped.tableLabel}.`
      : `Removed ${dropped.name} from ${dropped.tableLabel}.`
  const sock = getSocketForPlayer(playerId)
  clearPlayerSocketsForIds([playerId])
  if (sock) {
    sock.emit('eventLeft', {
      message: reason === 'remove' ? 'The host removed you from the event.' : 'You left the event.',
    })
    sock.leave(dropped.sessionKey)
  }
  const next = rooms.get(dropped.sessionKey)
  if (io && next) {
    emitVenueTableState(dropped.sessionKey, next)
    emitDisplayVenueSnapshotNow(next.code)
  }
  return { ok: true, message }
}

function applySeatRuling(
  venueCode: string,
  playerId: string,
  change: (state: GameState) => GameState,
  okMessage: string,
  failMessage: string,
): { ok: true; message: string } | { ok: false; message: string } {
  const found = findPlayerSessionInVenue(venueCode, playerId)
  if (!found) return { ok: false, message: 'That player is not in this event.' }
  const next = change(found.gameState)
  if (next === found.gameState) return { ok: false, message: failMessage }
  rooms.set(found.sessionKey, next)
  emitVenueTableState(found.sessionKey, next)
  return { ok: true, message: okMessage }
}

export function undoPlayerBet(venueCode: string, playerId: string) {
  const found = findPlayerSessionInVenue(venueCode, playerId)
  if (!found) return { ok: false as const, message: 'That player is not in this event.' }
  const next = undoLastChipMove(found.gameState, playerId)
  if (next === found.gameState) return { ok: false as const, message: 'There is no bet to give back.' }
  const player = found.gameState.players.find((seat) => seat.id === playerId)
  const vn = normalizeVenueCode(venueCode)
  const tableNum = tableNumFromSessionKey(vn, found.sessionKey)
  if (player && tableNum != null) forgetLatestBetMove(vn, tableNum, player.name)
  rooms.set(found.sessionKey, next)
  emitVenueTableState(found.sessionKey, next)
  return { ok: true as const, message: 'Bet returned. It is their turn.' }
}

export function replacePlayerGuess(venueCode: string, playerId: string, answer: number) {
  return applySeatRuling(
    venueCode,
    playerId,
    (state) => replaceLockedGuess(state, playerId, answer),
    'Guess replaced.',
    'That guess cannot be replaced now.',
  )
}

export function excusePlayerGuess(venueCode: string, playerId: string) {
  return applySeatRuling(
    venueCode,
    playerId,
    (state) => excuseGuess(state, playerId),
    'This question will not count for them.',
    'This question cannot be excused now.',
  )
}

function isReplacementPhone(player: { pointsOnly?: boolean; ghostHostId?: string } | undefined): boolean {
  return player?.pointsOnly === true && typeof player.ghostHostId === 'string' && player.ghostHostId.length > 0
}

function handoffRefusal(
  seatedPlayerId: string,
  waitingPlayerId: string,
  seated: ReturnType<typeof findPlayerSessionInVenue>,
  waiting: ReturnType<typeof findPlayerSessionInVenue>,
  connected: boolean,
): string | null {
  if (!seatedPlayerId || !waitingPlayerId || seatedPlayerId === waitingPlayerId) {
    return 'Pick the seat and the new phone.'
  }
  if (!seated || !waiting) return 'Pick the seat and the new phone.'
  const phone = waiting.gameState.players.find((player) => player.id === waitingPlayerId)
  const inLobby = isLobbySessionKey(waiting.sessionKey)
  if (!inLobby && !isReplacementPhone(phone)) return 'The new phone has to be in the waiting room.'
  if (!connected) return 'That phone is not connected.'
  return null
}

/** The waiting phone becomes the seated player. The chair, stack, and cards stay. */
export function handSeatToPhone(
  venueCode: string,
  seatedPlayerId: string,
  waitingPlayerId: string,
): { ok: true; message: string } | { ok: false; message: string } {
  const seated = findPlayerSessionInVenue(venueCode, seatedPlayerId)
  const waiting = findPlayerSessionInVenue(venueCode, waitingPlayerId)
  const sock = getSocketForPlayer(waitingPlayerId)
  const previous = getSocketForPlayer(seatedPlayerId)
  const refusal = handoffRefusal(seatedPlayerId, waitingPlayerId, seated, waiting, sock?.connected === true)
  if (refusal || !seated || !waiting || !sock) return { ok: false, message: refusal ?? 'Pick the seat and the new phone.' }
  if (!transferPlayerSocket(waitingPlayerId, seatedPlayerId)) {
    return { ok: false, message: 'That phone is not connected.' }
  }
  const nextPhoneTable = removePlayer(waiting.gameState, waitingPlayerId)
  rooms.set(waiting.sessionKey, nextPhoneTable)
  const data = sock.data as DisplaySockData
  data.viewerPlayerId = seatedPlayerId
  data.sessionKey = seated.sessionKey
  sock.leave(waiting.sessionKey)
  sock.join(seated.sessionKey)
  if (previous && previous.id !== sock.id) {
    previous.emit('eventLeft', { message: 'The host moved this seat to another phone.' })
    previous.leave(seated.sessionKey)
  }
  sock.emit('tookSeat', { playerId: seatedPlayerId })
  if (waiting.sessionKey !== seated.sessionKey) {
    emitVenueTableState(waiting.sessionKey, nextPhoneTable)
    emitVenueTableState(seated.sessionKey, seated.gameState)
  } else {
    emitVenueTableState(seated.sessionKey, nextPhoneTable)
  }
  const seatedName = seated.gameState.players.find((player) => player.id === seatedPlayerId)
  return { ok: true, message: `${shortPlayerName(seatedName ? seatedName.name : 'They')} is on the new phone.` }
}

/** Host: move any seated player to another table. Only while every felt is between hands. */
export function moveSeatedPlayer(
  venueCode: string,
  playerId: string,
  toTableNum: number,
): { ok: true; message: string } | { ok: false; message: string } {
  const vn = normalizeVenueCode(venueCode)
  const toNum = Math.floor(Number(toTableNum))
  if (!Number.isInteger(toNum) || toNum < 1 || toNum > VENUE_NUMBERED_TABLE_MAX) {
    return { ok: false, message: `Pick a table from 1 to ${VENUE_NUMBERED_TABLE_MAX}.` }
  }
  const found = findPlayerSessionInVenue(vn, playerId)
  if (!found || isLobbySessionKey(found.sessionKey)) {
    return { ok: false, message: 'That player is not seated at a table.' }
  }
  const fromNum = tableNumFromSessionKey(vn, found.sessionKey)
  if (fromNum == null) return { ok: false, message: 'That player is not seated at a table.' }
  const player = found.gameState.players.find((p) => p.id === playerId)
  if (!player) return { ok: false, message: 'That player is not seated at a table.' }
  const name = shortPlayerName(player.name)
  if (fromNum === toNum) return { ok: false, message: `${name} is already at table ${toNum}.` }

  const busy = venuePlayableSnapshots(vn).find((row) => row.gs.phase !== 'lobby')
  if (busy) {
    return { ok: false, message: 'Move players between hands, when every table is waiting.' }
  }
  const tablesBefore = venuePlayableSnapshots(vn).length

  const toKey = tableSessionKey(vn, String(toNum))
  const existingDest = rooms.get(toKey)
  if ((existingDest?.players.length ?? 0) >= VENUE_CONDENSE_MAX_SEATS) {
    return { ok: false, message: `Table ${toNum} is full (${VENUE_CONDENSE_MAX_SEATS} seats).` }
  }

  const fromGs = found.gameState
  const nextFrom = withDealerInRange({
    ...fromGs,
    players: fromGs.players.filter((p) => p.id !== playerId),
  })
  rooms.set(found.sessionKey, nextFrom)

  const destBase =
    existingDest ??
    ({
      ...createEmptyGame(vn, fromGs.hostId, String(toNum)),
      smallBlind: fromGs.smallBlind,
      bigBlind: fromGs.bigBlind,
    } satisfies GameState)
  const nextTo = applyEffectiveBlindsToGameState(
    withDealerInRange({ ...destBase, players: destBase.players.concat(player) }),
    vn,
    toKey,
  )
  rooms.set(toKey, nextTo)
  if (!player.id.startsWith('vp:')) moveHumanToTableSession(player.id, toKey, String(toNum))
  emitVenueTableState(found.sessionKey, nextFrom)
  emitVenueTableState(toKey, nextTo)
  const seatedAfter = venuePlayableSnapshots(vn)
  attachVenueLastHandSeating(vn, {
    moves: [{ name: player.name, fromTableNum: fromNum, toTableNum: toNum, byline: 'HOST DISCRETION' }],
    closedTableNums: nextFrom.players.length === 0 ? [fromNum] : [],
    shuffled: false,
    tablesBefore,
    tablesAfter: seatedAfter.length,
    playerCount: seatedAfter.reduce((n, row) => n + row.gs.players.length, 0),
  })
  emitDisplayVenueSnapshotNow(vn)
  return { ok: true, message: `Moved ${name} from table ${fromNum} to table ${toNum}.` }
}

export function emitHostFeatureFlags(venueCode: string): void {
  io.to(hostVenueRoom(venueCode)).emit('hostFeatureFlags', featureFlagView(venueCode))
}

export function setFeatureFlagAndBroadcast(venueCode: string, id: string, on: boolean): boolean {
  const ok = setFeatureFlagRequested(venueCode, id, on)
  if (ok && id === RE_DEAL_FLAG_ID && on !== true) dismissVenueReDeal(venueCode)
  if (ok) emitHostFeatureFlags(venueCode)
  return ok
}

export function setFeatureSafeModeAndBroadcast(venueCode: string, on: boolean): void {
  setFeatureSafeModeRequested(venueCode, on)
  if (on) dismissVenueReDeal(venueCode)
  emitHostFeatureFlags(venueCode)
}

export function dismissVenueReDeal(venueCode: string): void {
  clearReDeal(venueCode)
  emitDisplayVenueSnapshotNow(venueCode)
}

/** After every 5th question, while Labs has re-deal on, draw one points-only player back in. */
export function runVenueReDealIfDue(venueCode: string, questionNumber: number): void {
  const vn = normalizeVenueCode(venueCode)
  if (!isFeatureRequestedNow(vn, RE_DEAL_FLAG_ID) || !reDealShouldRun(questionNumber)) return
  const tables: { tableNum: number; players: GameState['players'] }[] = []
  for (const key of allVenueSessionKeys(vn)) {
    const tableNum = tableNumFromSessionKey(vn, key)
    const gs = rooms.get(key)
    if (tableNum == null || !gs) continue
    tables.push({ tableNum, players: gs.players })
  }
  const drawn = composeVenueReDeal({
    venueCode: vn,
    questionNumber,
    bigBlind: getVenueBlindSettings(vn).bigBlind,
    tables,
    connected: (playerId) => !playerId.startsWith('vp:') && getSocketForPlayer(playerId) != null,
  })
  for (const table of drawn.tables) {
    const key = tableSessionKey(vn, String(table.tableNum))
    const gs = rooms.get(key)
    if (!gs) continue
    rooms.set(key, { ...gs, players: table.players })
  }
  if (drawn.show.winnerPlayerId && drawn.show.winnerSeat) {
    moveHumanToTableSession(
      drawn.show.winnerPlayerId,
      tableSessionKey(vn, String(drawn.show.winnerSeat.tableNum)),
      String(drawn.show.winnerSeat.tableNum),
    )
  }
}

export function setVenueShuffleEveryAndBroadcast(venueCode: string, every: unknown): number {
  const next = setVenueShuffleEvery(venueCode, every)
  emitDisplayVenueSnapshotNow(venueCode)
  return next
}

export function setVenueSkipNextShuffleAndBroadcast(venueCode: string, skip: boolean): boolean {
  const next = setVenueSkipNextShuffle(venueCode, skip)
  emitDisplayVenueSnapshotNow(venueCode)
  return next
}

export function shuffleVenueTablesNow(
  venueCode: string,
  hostId: string,
): { ok: boolean; message: string } {
  const vn = normalizeVenueCode(venueCode)
  const tables = venuePlayableSnapshots(vn)
  if (tables.length < 2) return { ok: false, message: 'Need at least two tables to shuffle.' }
  if (tables.some((row) => row.gs.phase !== 'lobby')) {
    return { ok: false, message: 'Shuffle tables between hands, when every table is waiting.' }
  }
  const result = runVenueCondenseAfterRound(vn, hostId, true)
  alignVenueShuffleCounterAfterManualShuffle(vn)
  emitDisplayVenueSnapshotNow(vn)
  const message = result.shuffled
    ? `TABLE SHUFFLE — ${result.tablesBefore} → ${result.tablesAfter}.`
    : 'Tables stayed as they are.'
  return { ok: result.shuffled, message }
}

export function venueRosterSeats(venueCode: string, nowMs = Date.now()): {
  playerId: string
  name: string
  tableNum: number
  phone: 'connected' | 'offline' | 'bot'
  offlineSec: number | null
  triviaPoints: number
  allIn: boolean
  excused: boolean
  handoff: boolean
  canUndoBet: boolean
}[] {
  const out: {
    playerId: string
    name: string
    tableNum: number
    phone: 'connected' | 'offline' | 'bot'
    offlineSec: number | null
    triviaPoints: number
    allIn: boolean
    excused: boolean
    handoff: boolean
    canUndoBet: boolean
  }[] = []
  for (const row of venuePlayableSnapshots(venueCode)) {
    if (!Number.isFinite(row.n)) continue
    const undoId = row.gs.phase === 'betting' ? row.gs.round.undoChipMove?.playerId : undefined
    for (const player of row.gs.players) {
      const bot = player.id.startsWith('vp:')
      const connected = bot || Boolean(getSocketForPlayer(player.id)?.connected)
      out.push({
        playerId: player.id,
        name: player.name,
        tableNum: row.n,
        phone: bot ? 'bot' : connected ? 'connected' : 'offline',
        offlineSec: connected ? null : playerOfflineSec(player.id, nowMs),
        triviaPoints: player.answerPoints ?? 0,
        allIn: player.isAllIn === true,
        excused: player.answerExcused === true,
        handoff: !bot && connected && player.pointsOnly === true && typeof player.ghostHostId === 'string' && player.ghostHostId.length > 0,
        canUndoBet: undoId === player.id,
      })
    }
  }
  return out
}

export function findPlayerSessionInVenue(
  venueCode: string,
  playerId: string,
): { sessionKey: string; tableId: string; gameState: GameState } | null {
  const vn = normalizeVenueCode(venueCode)
  for (const tk of allVenueSessionKeys(vn)) {
    const gs = rooms.get(tk) as GameState | undefined
    if (!gs) continue
    if (gs.players.some((p) => p.id === playerId)) {
      return { sessionKey: tk, tableId: gs.tableId ?? LOBBY_TABLE_ID, gameState: gs }
    }
  }
  return null
}

export function clearHumanTurnTimerHandle(sessionKey: string): void {
  const timer = humanTurnTimers.get(sessionKey)
  if (timer) {
    clearTimeout(timer)
    humanTurnTimers.delete(sessionKey)
  }
}

export function clearHumanTurnClock(sessionKey: string): void {
  clearHumanTurnTimerHandle(sessionKey)
  humanTurnDeadlineMs.delete(sessionKey)
  humanTurnActorKey.delete(sessionKey)
}

export function buildPlayerOnlineMap(gs: GameState): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  for (const p of gs.players) {
    if (p.id.startsWith('vp:')) {
      out[p.id] = true
      continue
    }
    const sock = getSocketForPlayer(p.id)
    out[p.id] = Boolean(sock?.connected)
  }
  return out
}

export function resolveHumanTurnActor(
  gs: GameState,
): { seatIndex: number; playerId: string; playerName: string } | null {
  if (gs.phase !== 'betting' || !gs.round.isBettingOpen) return null
  const idx = gs.round.currentPlayerIndex
  if (typeof idx !== 'number' || idx < 0) return null
  const player = gs.players[idx]
  if (!player || player.hasFolded || !inChipContest(player)) return null
  return { seatIndex: idx, playerId: player.id, playerName: player.name }
}

/** Toast-facing seat label: First L. — never raw `human:…` ids. */
export function toastPlayerLabel(gs: GameState, playerId: string): string {
  const p = gs.players.find((x) => x.id === playerId)
  return shortPlayerName(p?.name ?? '')
}

/** Record host move-log deltas, persist room state, then broadcast. */
export function commitTableAdvance(
  sessionKey: string,
  before: GameState,
  after: GameState,
  opts?: { skipOrchestration?: boolean },
): void {
  const vn = normalizeVenueCode(after.code)
  const tn = tableNumFromSessionKey(vn, sessionKey)
  if (tn != null) {
    recordVenueMovesBetweenStates(vn, tn, before, after)
  }
  rooms.set(sessionKey, after)
  emitVenueTableState(sessionKey, after, opts)
  if (after.phase === 'answering') {
    releaseGuessNudgeWhenEveryoneHasGuessed(vn)
    maybeStartAnswerReveal(vn)
  }
  if (after.phase === 'betting' && after.round.isBettingOpen === false) {
    advanceAsyncTable(sessionKey)
  }
}

/**
 * Shot clock is host-nudge only. Returns a deadline for the wire when the acting
 * seat has been nudged, person or rehearsal bot. Clears when that seat changes.
 */
export function syncHumanTurnDeadline(sessionKey: string, gs: GameState): number | undefined {
  const actor = resolveHumanTurnActor(gs)
  if (!actor) {
    clearHumanTurnClock(sessionKey)
    return undefined
  }
  const actorKey = `${actor.playerId}:${actor.seatIndex}`
  const prevActor = humanTurnActorKey.get(sessionKey)
  if (prevActor !== actorKey) {
    // New actor — wait for an explicit host nudge (no always-on clock).
    clearHumanTurnTimerHandle(sessionKey)
    humanTurnDeadlineMs.delete(sessionKey)
    humanTurnActorKey.set(sessionKey, actorKey)
    return undefined
  }
  const deadline = humanTurnDeadlineMs.get(sessionKey)
  return typeof deadline === 'number' && Number.isFinite(deadline) ? deadline : undefined
}

/** After a nudge forces one seat, the next bots keep the same pause as a bot-only table. */
function continueAfterForcedTurn(sessionKey: string, gs: GameState): GameState {
  return playVirtualPlayers(sessionKey, gs)
}

/** Arm auto check/fold only when a host nudge deadline is active for the current actor. */
export function scheduleHumanTurnTimeout(sessionKey: string, gs: GameState): void {
  const actor = resolveHumanTurnActor(gs)
  if (!actor) {
    clearHumanTurnClock(sessionKey)
    return
  }

  const deadline = humanTurnDeadlineMs.get(sessionKey)
  if (deadline == null || !Number.isFinite(deadline)) {
    clearHumanTurnTimerHandle(sessionKey)
    return
  }

  const { seatIndex, playerId, playerName } = actor
  const actorKey = `${actor.playerId}:${actor.seatIndex}`
  if (humanTurnActorKey.get(sessionKey) !== actorKey) {
    clearHumanTurnTimerHandle(sessionKey)
    return
  }

  const delayMs = Math.max(0, deadline - Date.now())
  clearHumanTurnTimerHandle(sessionKey)
  const timer = setTimeout(() => {
    humanTurnTimers.delete(sessionKey)
    let cur = rooms.get(sessionKey) as GameState | undefined
    if (!cur || isVenueHeld(cur.code)) return
    if (cur.phase !== 'betting' || !cur.round.isBettingOpen) return
    if (cur.round.currentPlayerIndex !== seatIndex) return
    const acting = cur.players[seatIndex]
    if (!acting || acting.id !== playerId) return

    const contrib = cur.round.playerBets?.[acting.id] ?? 0
    const toCall = Math.max(0, (cur.round.currentBet ?? 0) - contrib)
    const beforeTimeout = cur
    cur = forcedTurnAction(cur, acting.id)
    cur = continueAfterForcedTurn(sessionKey, cur)
    clearHumanTurnClock(sessionKey)
    commitTableAdvance(sessionKey, beforeTimeout, cur)
    io.to(sessionKey).emit(
      'toast',
      `${shortPlayerName(playerName)} nudged time up — ${toCall === 0 ? 'checked' : 'folded'}.`,
    )
  }, delayMs)
  humanTurnTimers.set(sessionKey, timer)
}

/** Close or reopen bets and raises. One table when `tableNum` is set; otherwise every open betting table. */
export function lastCallForVenueTables(vnRaw: string, tableNum: number | null, closed: boolean): number {
  const vn = normalizeVenueCode(vnRaw)
  let changed = 0
  for (const { tk, n, gs } of venuePlayableSnapshots(vn)) {
    if (tableNum != null && n !== tableNum) continue
    if (gs.phase !== 'betting' || gs.round.isBettingOpen !== true) continue
    const next = setRaisesClosed(gs, closed)
    if (next === gs) continue
    rooms.set(tk, next)
    emitVenueTableState(tk, next)
    changed++
  }
  return changed
}

/**
 * Fold whoever is on the action at every table still betting, then close that round.
 * Tables that already closed are left alone. A hold changes nothing.
 */
export function closeOpenBettingVenue(vnRaw: string): { closed: number; folded: string[] } {
  const vn = normalizeVenueCode(vnRaw)
  if (isVenueHeld(vn)) return { closed: 0, folded: [] }
  const folded: string[] = []
  let closed = 0
  for (const { tk, gs } of venuePlayableSnapshots(vn)) {
    if (gs.phase !== 'betting' || gs.round.isBettingOpen !== true) continue
    const actor = resolveHumanTurnActor(gs)
    let next = actor ? adminAdvanceTurn(gs) : gs
    if (actor) folded.push(shortPlayerName(actor.playerName))
    next = adminCloseBetting(next)
    clearHumanTurnClock(tk)
    rooms.set(tk, next)
    emitVenueTableState(tk, next)
    playVirtualPlayers(tk, next)
    closed += 1
  }
  return { closed, folded }
}

/** Fold the seat that is to act at one table. Other tables are left alone. A hold folds nobody. */
export function foldActingPlayerAtTable(
  vnRaw: string,
  tableNum: number,
): { folded: boolean; name: string | null } {
  const vn = normalizeVenueCode(vnRaw)
  if (isVenueHeld(vn)) return { folded: false, name: null }
  for (const { tk, n, gs } of venuePlayableSnapshots(vn)) {
    if (n !== tableNum) continue
    const actor = resolveHumanTurnActor(gs)
    if (!actor) return { folded: false, name: null }
    clearHumanTurnClock(tk)
    const next = adminAdvanceTurn(gs)
    rooms.set(tk, next)
    emitVenueTableState(tk, next)
    playVirtualPlayers(tk, next)
    return { folded: true, name: shortPlayerName(actor.playerName) }
  }
  return { folded: false, name: null }
}

/** Host: start a 30s countdown on each table whose acting seat can still bet. One table when `tableNum` is set. */
export function nudgeActingHumansVenue(
  vnRaw: string,
  tableNum?: number,
): { nudged: number; names: string[] } {
  const vn = normalizeVenueCode(vnRaw)
  const names: string[] = []
  let nudged = 0
  const fireAt = Date.now() + HUMAN_NUDGE_TIMEOUT_MS
  for (const { tk, n, gs } of venuePlayableSnapshots(vn)) {
    if (tableNum != null && n !== tableNum) continue
    const actor = resolveHumanTurnActor(gs)
    if (!actor) continue
    humanTurnActorKey.set(tk, `${actor.playerId}:${actor.seatIndex}`)
    humanTurnDeadlineMs.set(tk, fireAt)
    nudged += 1
    names.push(shortPlayerName(actor.playerName))
    emitVenueTableState(tk, gs, { skipOrchestration: true })
    tellPlayerNudge(actor.playerId, 'You have 30 seconds to act. Then you check or fold.')
  }
  return { nudged, names }
}

const guessNudgeTimers = new Map<string, ReturnType<typeof setTimeout>>()

export function clearGuessNudgeClocks(): void {
  for (const timer of guessNudgeTimers.values()) clearTimeout(timer)
  guessNudgeTimers.clear()
}

function seatsStillGuessing(gs: GameState): GameState['players'] {
  if (gs.phase !== 'answering') return []
  return gs.players.filter((player) => seatOwesAGuess(player))
}

function forfeitOpenGuessesOnVenue(vn: string): void {
  for (const { tk, gs } of venuePlayableSnapshots(vn)) {
    if (gs.phase !== 'answering') continue
    const next = forfeitOpenGuesses(gs)
    if (next === gs) continue
    rooms.set(tk, next)
    emitVenueTableState(tk, next, { skipOrchestration: true })
  }
}

function tellPlayerNudge(playerId: string, message: string): void {
  if (playerId.startsWith('vp:')) return
  getSocketForPlayer(playerId)?.emit('playerNudge', message)
}

function tellGuessNudge(playerId: string): void {
  if (playerId.startsWith('vp:')) {
    noteGuessNudge(playerId)
    return
  }
  tellPlayerNudge(playerId, 'Lock a guess in 30 seconds, or you score 0 and cannot win this pot.')
}

function guessNudgeIsRunning(vn: string): boolean {
  if (guessNudgeTimers.has(vn)) return true
  for (const { gs } of venuePlayableSnapshots(vn)) {
    if (gs.round.guessNudge === true) return true
  }
  return false
}

function anyoneStillGuessing(vn: string): boolean {
  for (const { gs } of venuePlayableSnapshots(vn)) {
    if (seatsStillGuessing(gs).length > 0) return true
  }
  return false
}

/** The 30s forfeit clock is only for people who have not guessed. Once they all have, drop it and tell the host. */
function releaseGuessNudgeWhenEveryoneHasGuessed(vnRaw: string): void {
  const vn = normalizeVenueCode(vnRaw)
  if (!guessNudgeIsRunning(vn) || anyoneStillGuessing(vn)) return
  const prev = guessNudgeTimers.get(vn)
  if (prev) clearTimeout(prev)
  guessNudgeTimers.delete(vn)
  for (const { tk, gs } of venuePlayableSnapshots(vn)) {
    if (gs.round.guessNudge !== true && gs.round.guessNudgeDeadline == null) continue
    const next = {
      ...gs,
      round: { ...gs.round, guessNudge: undefined, guessNudgeDeadline: undefined },
    }
    rooms.set(tk, next)
    emitVenueTableState(tk, next, { skipOrchestration: true })
  }
  io.to(hostVenueRoom(vn)).emit('toast', 'Everyone has guessed. Nudge cancelled.')
}

function armGuessNudgeTimeout(vn: string, fireAt: number): void {
  const prev = guessNudgeTimers.get(vn)
  if (prev) clearTimeout(prev)
  const timer = setTimeout(() => {
    guessNudgeTimers.delete(vn)
    if (isVenueHeld(vn)) return
    forfeitOpenGuessesOnVenue(vn)
  }, Math.max(0, fireAt - Date.now()))
  guessNudgeTimers.set(vn, timer)
}

function answerWindowStillOpen(vn: string): boolean {
  const now = Date.now()
  for (const { gs } of venuePlayableSnapshots(vn)) {
    if (gs.phase !== 'answering') continue
    const deadline = gs.round.answerDeadline
    if (typeof deadline === 'number' && Number.isFinite(deadline) && now < deadline) return true
  }
  return false
}

/** Host: 30s for every open guess, then those seats score 0. The shared answer window stays put. */
export function nudgeOpenGuesses(vnRaw: string): { nudged: number; names: string[]; waitingOnTimer?: boolean } {
  const vn = normalizeVenueCode(vnRaw)
  if (answerWindowStillOpen(vn)) return { nudged: 0, names: [], waitingOnTimer: true }
  const names: string[] = []
  const fireAt = Date.now() + HUMAN_NUDGE_TIMEOUT_MS
  for (const { tk, gs } of venuePlayableSnapshots(vn)) {
    const open = seatsStillGuessing(gs)
    if (open.length === 0) continue
    for (const player of open) {
      names.push(shortPlayerName(player.name))
      tellGuessNudge(player.id)
    }
    const next = {
      ...gs,
      round: { ...gs.round, guessNudge: true, guessNudgeDeadline: fireAt },
    }
    rooms.set(tk, next)
    emitVenueTableState(tk, next, { skipOrchestration: true })
    playVirtualPlayers(tk, next)
  }
  if (names.length > 0) armGuessNudgeTimeout(vn, fireAt)
  return { nudged: names.length, names }
}

export function runVenueCondenseAfterRound(
  vnRaw: string,
  hostId: string,
  shuffle: boolean,
  opts?: { skipWall?: boolean },
): import('./venue-condense').VenueCondenseApplyResult {
  const vn = normalizeVenueCode(vnRaw)
  const emitTableState = opts?.skipWall
    ? (sessionKey: string, gs: GameState) =>
        emitVenueTableState(sessionKey, gs, { skipWall: true, skipOrchestration: true })
    : emitVenueTableState
  return applyVenueCondenseAfterRound(
    {
      venueCode: vn,
      hostId,
      io,
      getState: (tk) => rooms.get(tk),
      setState: (tk, gs) => rooms.set(tk, gs),
      tableSessionKey,
      tableNumFromSessionKey,
      allTableSessionKeys: allTableSessionsInVenue,
      applyEffectiveBlinds: applyEffectiveBlindsToGameState,
      emitTableState,
      moveHumanSocket: moveHumanToTableSession,
    },
    { shuffle },
  )
}

/**
 * Phase / street fingerprint for lockstep venues: every playable table session must match
 * before cross-table host actions advance the show together.
 */
export function phaseStrictSignature(gs: GameState): string {
  const r = gs.round
  const phase = gs.phase
  if (phase === 'betting') {
    const br = typeof r?.bettingRound === 'number' && Number.isFinite(r.bettingRound) ? Math.floor(r.bettingRound) : '?'
    const openRaw = r?.isBettingOpen
    const open = openRaw === true ? 'T' : openRaw === false ? 'F' : '?'
    const cc = Array.isArray(r?.communityCards) ? r.communityCards.length : 0
    return `bet|${br}|${open}|cc${cc}`
  }
  // Ignore per-table deadline ms — venue guide is shared; mismatched clocks were false desyncs.
  if (phase === 'answering') return 'answer'
  // Reveal and showdown are one post-hand lockstep bucket.
  if (phase === 'reveal' || phase === 'showdown') return 'postHand'
  return String(phase)
}

export function humanReadableStrictState(gs: GameState): string {
  const ph = gs.phase
  const r = gs.round
  if (ph === 'betting') {
    const rnd = typeof r?.bettingRound === 'number' ? r.bettingRound : '?'
    const street = rnd === 1 ? 'pre-board' : rnd === 2 ? 'after board' : `round ${String(rnd)}`
    const clock = r?.isBettingOpen === true ? 'clock open' : r?.isBettingOpen === false ? 'clock closed' : 'clock unclear'
    const cc = r?.communityCards?.length ?? 0
    return `${street}, ${clock}, ${cc}/5 board`
  }
  if (ph === 'answering') return 'answer window'
  if (ph === 'reveal') return 'showdown'
  if (ph === 'showdown') return 'showdown'
  if (ph === 'question') return 'deal setup'
  if (ph === 'lobby') return 'lobby between hands'
  return ph
}

export function venuePlayableSnapshots(venueCode: string): { tk: string; n: number; gs: GameState }[] {
  const vn = normalizeVenueCode(venueCode)
  const playable = allSeatedTableSessionsInVenue(vn)
  const out: { tk: string; n: number; gs: GameState }[] = []
  for (const tk of playable) {
    const gs = rooms.get(tk)
    if (!gs || gs.players.length === 0) continue
    const tn = tableNumFromSessionKey(vn, tk)
    out.push({ tk, n: tn ?? NaN, gs })
  }
  out.sort((a, b) => {
    const ax = Number.isFinite(a.n) ? a.n : 99
    const bx = Number.isFinite(b.n) ? b.n : 99
    return ax - bx || a.tk.localeCompare(b.tk)
  })
  return out
}

export function normalizeRehearsalTableCount(raw: unknown): number {
  const n = Number(raw ?? VENUE_NUMBERED_TABLE_MAX)
  return Number.isFinite(n)
    ? Math.max(1, Math.min(VENUE_NUMBERED_TABLE_MAX, Math.floor(n)))
    : VENUE_NUMBERED_TABLE_MAX
}

export function seedRehearsalVenueRooms(
  lobbyGs: GameState,
  tableCount: number,
): { vn: string; t1Key: string; tableCount: number; totalBots: number; sizes: readonly number[] } {
  const vn = normalizeVenueCode(lobbyGs.code)
  const hostIdSnap = lobbyGs.hostId
  const sizes = rehearsalVenueTableRosterSizes(tableCount)
  for (const tk of allTableSessionsInVenue(vn)) {
    rooms.delete(tk)
  }
  let globalSeat = 0
  let totalBots = 0
  for (let ti = 0; ti < sizes.length; ti++) {
    const tid = String(ti + 1)
    const tk = tableSessionKey(vn, tid)
    let gsNew = applyEffectiveBlindsToGameState(
      {
        ...createEmptyGame(vn, hostIdSnap, tid),
        smallBlind: lobbyGs.smallBlind,
        bigBlind: lobbyGs.bigBlind,
        maxPlayers: VENUE_WALL_SEAT_SLOTS,
      },
      vn,
      tk,
    )
    const seatN = sizes[ti]!
    for (let si = 0; si < seatN; si++) {
      gsNew = addPlayer(
        gsNew,
        `vp:rehearsal:${tid}:${si}`,
        rehearsalSeatDisplayName(globalSeat),
      )
      globalSeat++
    }
    totalBots += seatN
    rooms.set(tk, gsNew)
    emitVenueTableState(tk, gsNew)
  }
  return { vn, t1Key: tableSessionKey(vn, '1'), tableCount, totalBots, sizes }
}

export function moveVenueHostToTableOne(vn: string, hostId: string, fromSessionKey: string): string {
  const t1Key = tableSessionKey(vn, '1')
  const hostSock = io.sockets.sockets.get(hostId)
  if (hostSock) {
    hostSock.leave(fromSessionKey)
    hostSock.join(t1Key)
    ;(hostSock.data as { sessionKey?: string }).sessionKey = t1Key
    bindSocketAsVenueHost(hostSock, vn)
    hostSock.emit('hostBoundTable', { tableId: '1' })
  }
  return t1Key
}

export async function fastForwardVenueRehearsalToShowdown(
  venueCode: string,
): Promise<{ advanced: number; already: number }> {
  const vn = normalizeVenueCode(venueCode)
  clearVenueWageringOrchestrationState(vn)
  const lib = await ensureVenueLibrary(vn)
  const fallbackQ = rehearsalFallbackQuestion(lib.questions)
  const rows = venuePlayableSnapshots(vn)
  let advanced = 0
  let already = 0
  for (const { tk } of rows) {
    const before = rooms.get(tk)
    if (!before || before.players.length === 0) continue
    if (before.phase === 'showdown' || before.phase === 'reveal') {
      already++
      continue
    }
    const after = fastForwardTableToShowdown(before, fallbackQ)
    rooms.set(tk, after)
    emitVenueTableState(tk, after, { skipOrchestration: true })
    advanced++
  }
  markVenueShowStarted(vn)
  venueAudienceWelcomeExpired.add(vn)
  noteVenueWinnerScreens(vn)
  emitDisplayVenueSnapshotNow(vn)
  return { advanced, already }
}

function tableProgress(gs: GameState): number {
  const phase = gs.phase
  if (phase === 'lobby') return 0
  if (phase === 'question') return 10
  if (phase !== 'betting') return laterPhaseRank(phase)
  const round = gs.round
  const br =
    typeof round?.bettingRound === 'number' && Number.isFinite(round.bettingRound)
      ? Math.floor(round.bettingRound)
      : 0
  const cc = Array.isArray(round?.communityCards) ? round.communityCards.length : 0
  const closed = round?.isBettingOpen === true ? 0 : 1
  return 100 + br * 20 + cc * 2 + closed
}

function laterPhaseRank(phase: string): number {
  if (phase === 'answering') return 1000
  if (phase === 'reveal' || phase === 'showdown') return 1100
  if (phase === 'payout') return 1200
  if (phase === 'intermission') return 1300
  return 50
}

function waitingOnPhrase(groups: { nums: string[]; label: string }[]): string {
  if (groups.length === 1) {
    const word = groups[0]!.nums.length === 1 ? 'table' : 'tables'
    return `Waiting on ${word} ${groups[0]!.nums.join(', ')} — ${groups[0]!.label}.`
  }
  const parts = groups.map((group) => {
    const word = group.nums.length === 1 ? 'table' : 'tables'
    return `${word} ${group.nums.join(', ')} (${group.label})`
  })
  return `Waiting on ${parts.join(' · ')}.`
}

export function toastVenueMisaligned(socket: Socket, rows: { n: number; gs: GameState }[]): void {
  const lead = rows.reduce((max, row) => Math.max(max, tableProgress(row.gs)), 0)
  const behind = rows.filter((row) => tableProgress(row.gs) < lead)
  const source = behind.length > 0 ? behind : rows
  const order: string[] = []
  const byLabel = new Map<string, string[]>()
  for (const row of source) {
    const label = humanReadableStrictState(row.gs)
    const num = Number.isFinite(row.n) ? String(row.n) : '?'
    const list = byLabel.get(label)
    if (list) list.push(num)
    else {
      byLabel.set(label, [num])
      order.push(label)
    }
  }
  const groups = order.map((label) => ({
    label,
    nums: (byLabel.get(label) ?? []).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
  }))
  const message = waitingOnPhrase(groups)
  console.warn(`[venue-lockstep] ${rows[0]?.gs?.code ?? '?'} ${message}`)
  socket.emit('toast', message)
}

/**
 * Ensures every existing numbered session in `venueCode` shares the same strict phase fingerprint
 * and satisfies `predicate` for the initiating action — otherwise emits a toast and returns null.
 */
export function requireVenueLockstepTables(
  socket: Socket,
  venueCode: string,
  predicate: (gs: GameState) => boolean,
  readinessHint: string
): { tk: string; n: number; gs: GameState }[] | null {
  const rows = venuePlayableSnapshots(venueCode)
  if (rows.length === 0) {
    socket.emit('toast', 'No playable tables yet — assign the lobby first.')
    return null
  }
  const sig0 = phaseStrictSignature(rows[0].gs)
  for (let i = 1; i < rows.length; i++) {
    if (phaseStrictSignature(rows[i].gs) !== sig0) {
      toastVenueMisaligned(socket, rows)
      return null
    }
  }
  if (!predicate(rows[0].gs)) {
    const found = humanReadableStrictState(rows[0].gs)
    socket.emit('toast', `Every table must ${readinessHint} (yours collectively: ${found}).`)
    return null
  }
  return rows
}

function phaseOverrideAllowed(signature: string): boolean {
  return TABLE_PHASE_OVERRIDES.some((row) => row.id === signature)
}

export function phaseOverrideLabel(signature: string): string {
  return TABLE_PHASE_OVERRIDES.find((row) => row.id === signature)?.label ?? signature
}

function firstContestantIndex(gs: GameState): number {
  for (let i = 0; i < gs.players.length; i++) {
    const player = gs.players[i]
    if (player && inChipContest(player) && !player.hasFolded && !player.isAllIn) return i
  }
  return -1
}

function boardForPhaseOverride(gs: GameState, count: number): GameState {
  const have = gs.round.communityCards?.length ?? 0
  if (have === count) return gs
  if (have > count) {
    return { ...gs, round: { ...gs.round, communityCards: gs.round.communityCards.slice(0, count) } }
  }
  if (count !== 5) return gs
  const primed: GameState = {
    ...gs,
    phase: 'betting',
    round: { ...gs.round, bettingRound: 1, isBettingOpen: false, communityCards: [] },
  }
  const dealt = dealCommunityCards(primed)
  return dealt.round.communityCards.length === 5 ? dealt : primed
}

/** Force one felt onto a host phase beat. Null when the beat is not one the host can set. */
export function forceTablePhase(gs: GameState, signature: string): GameState | null {
  if (!phaseOverrideAllowed(signature)) return null
  if (signature === 'answer' || signature === 'postHand' || signature === 'lobby' || signature === 'question') {
    const phase = signature === 'answer' ? 'answering' : signature === 'postHand' ? 'showdown' : signature
    return {
      ...gs,
      phase,
      round: { ...gs.round, isBettingOpen: false, currentPlayerIndex: -1 },
    }
  }
  const match = /^bet\|([12])\|([TF])\|cc(\d+)$/.exec(signature)
  if (!match) return null
  const bettingRound = Number(match[1]) as 1 | 2
  const open = match[2] === 'T'
  const withBoard = boardForPhaseOverride(gs, Number(match[3]))
  const actor = open ? firstContestantIndex(withBoard) : -1
  return {
    ...withBoard,
    phase: 'betting',
    round: {
      ...withBoard.round,
      bettingRound,
      isBettingOpen: open && actor >= 0,
      currentPlayerIndex: actor,
    },
  }
}

function majorityStrictSignature(rows: { gs: GameState }[]): string | null {
  const counts = new Map<string, number>()
  for (const row of rows) counts.set(phaseStrictSignature(row.gs), (counts.get(phaseStrictSignature(row.gs)) ?? 0) + 1)
  let best: string | null = null
  let bestCount = 0
  let tied = false
  for (const [sig, count] of counts) {
    if (count > bestCount) {
      best = sig
      bestCount = count
      tied = false
    } else if (count === bestCount) {
      tied = true
    }
  }
  return best != null && !tied ? best : null
}

/** Pull every seated felt that differs onto the majority beat. Does not emit. */
export function alignOutlierTablesInRooms(
  venueCode: string,
): { ok: true; tables: number[]; signature: string } | { ok: false; toast: string } {
  const rows = venuePlayableSnapshots(venueCode)
  const signature = majorityStrictSignature(rows)
  if (!signature) {
    return { ok: false, toast: 'No single beat to match. Set one table phase, then match the room.' }
  }
  if (!phaseOverrideAllowed(signature)) {
    return { ok: false, toast: 'That beat cannot be copied. Set each table phase yourself.' }
  }
  const peer = rows.find((row) => phaseStrictSignature(row.gs) === signature)
  const tables: number[] = []
  for (const row of rows) {
    if (phaseStrictSignature(row.gs) === signature) continue
    const next = forceTablePhase(row.gs, signature)
    if (!next) continue
    const stamped =
      signature === 'answer' && peer?.gs.round.answerDeadline != null
        ? { ...next, round: { ...next.round, answerDeadline: peer.gs.round.answerDeadline } }
        : next
    rooms.set(row.tk, stamped)
    if (Number.isFinite(row.n)) tables.push(row.n)
  }
  return { ok: true, tables, signature }
}

/** Set one seated table's phase beat. Does not emit. */
export function setOneTablePhase(
  venueCode: string,
  tableNum: number,
  signature: string,
): { ok: true; tableNum: number; signature: string } | { ok: false; toast: string } {
  if (!phaseOverrideAllowed(signature)) return { ok: false, toast: 'That phase cannot be set.' }
  const row = venuePlayableSnapshots(venueCode).find((r) => r.n === tableNum)
  if (!row) return { ok: false, toast: `Table ${tableNum} has no seated players.` }
  const next = forceTablePhase(row.gs, signature)
  if (!next) return { ok: false, toast: 'That phase cannot be set.' }
  rooms.set(row.tk, next)
  return { ok: true, tableNum, signature }
}

function guessingSeats(gs: GameState): GameState['players'] {
  return gs.players.slice(0, VENUE_WALL_SEAT_COUNT)
}

function windowClosedOn(gs: GameState, nowMs: number): boolean {
  const deadline = gs.round.answerDeadline
  const deadlineMs = typeof deadline === 'number' && Number.isFinite(deadline) ? deadline : null
  return guessingWindowClosed({ deadlineMs, nowMs, seats: guessingSeats(gs) })
}

/** After a guess lands, or when guessing opens, start the five-second warning once the window is closed. */
export function closeGuessingIfReady(venueCode: string): void {
  maybeStartAnswerReveal(venueCode)
}

function maybeStartAnswerReveal(vnRaw: string): void {
  const vn = normalizeVenueCode(vnRaw)
  if (answerRevealStarted.has(vn) || isVenueHeld(vn)) return
  const nowMs = Date.now()
  for (const row of venuePlayableSnapshots(vn)) {
    const gs = rooms.get(row.tk)
    if (!gs || gs.phase !== 'answering' || !windowClosedOn(gs, nowMs)) continue
    const closed = forfeitOpenGuesses(gs)
    if (closed === gs) continue
    rooms.set(row.tk, closed)
    emitVenueTableState(row.tk, closed, { skipOrchestration: true })
  }
  const rows = venuePlayableSnapshots(vn)
  if (rows.length === 0 || rows.some((row) => row.gs.phase !== 'answering')) return
  if (!rows.every((row) => windowClosedOn(row.gs, nowMs))) return
  answerRevealStarted.add(vn)
  const revealAt = nowMs + ANSWER_REVEAL_WARNING_MS
  for (const { tk, gs } of rows) {
    const closed = forfeitOpenGuesses(gs)
    const next = { ...closed, round: { ...closed.round, answerRevealAt: revealAt } }
    rooms.set(tk, next)
    emitVenueTableState(tk, next, { skipOrchestration: true })
  }
  io.to(hostVenueRoom(vn)).emit('toast', answerRevealWarning(5))
  emitDisplayVenueSnapshotNow(vn)
  const timer = setTimeout(() => {
    answerRevealTimers.delete(vn)
    if (isVenueHeld(vn)) return
    finishAnswerReveal(vn)
  }, ANSWER_REVEAL_WARNING_MS)
  timer.unref?.()
  answerRevealTimers.set(vn, timer)
}

/** Close a guessing window whose timer was missed. A passed guide still ends the guesses. */
export function sweepAnswerWindows(nowMs = Date.now()): void {
  const seen = new Set<string>()
  for (const gs of rooms.values()) {
    const vn = normalizeVenueCode(gs.code)
    if (seen.has(vn) || isVenueHeld(vn)) continue
    seen.add(vn)
    const rows = venuePlayableSnapshots(vn)
    if (!rows.some((row) => row.gs.phase === 'answering' && windowClosedOn(row.gs, nowMs))) continue
    maybeStartAnswerReveal(vn)
  }
}

let answerSweepTimer: ReturnType<typeof setInterval> | null = null

export function startAnswerWindowSweep(): void {
  if (answerSweepTimer) return
  answerSweepTimer = setInterval(() => sweepAnswerWindows(), 1000)
  answerSweepTimer.unref?.()
}

function resumeAnswerRevealWarning(vnRaw: string): void {
  const vn = normalizeVenueCode(vnRaw)
  if (!answerRevealStarted.has(vn)) return
  let revealAt: number | null = null
  for (const { gs } of venuePlayableSnapshots(vn)) {
    const at = gs.round.answerRevealAt
    if (typeof at === 'number' && Number.isFinite(at)) revealAt = at
  }
  if (revealAt == null) return
  cancelAnswerRevealTimer(vn)
  const timer = setTimeout(() => {
    answerRevealTimers.delete(vn)
    if (isVenueHeld(vn)) return
    finishAnswerReveal(vn)
  }, Math.max(0, revealAt - Date.now()))
  timer.unref?.()
  answerRevealTimers.set(vn, timer)
}

function finishAnswerReveal(vnRaw: string): void {
  const vn = normalizeVenueCode(vnRaw)
  const rows = venuePlayableSnapshots(vn)
  if (rows.length === 0 || rows.some((row) => row.gs.phase !== 'answering')) return
  cancelAnswerRevealTimer(vn)
  clearVenueWageringOrchestrationState(vn)
  for (const { tk } of rows) {
    const gs = rooms.get(tk)
    if (!gs) continue
    rooms.set(tk, revealAnswer(forfeitGuessesOffTheFelt(forfeitOpenGuesses(gs))))
  }
  scheduleVenueRevealToShowdown(vn)
}

/** Reveal is one venue beat. Returns false, and changes nothing, until every seated table is answering and the clock is done or every guess is in. */
export function revealVenueAnswersTogether(socket: Socket, venueCode: string): boolean {
  const lock = requireVenueLockstepTables(
    socket,
    venueCode,
    (gs) => gs.phase === 'answering',
    'be in the answer window before revealing',
  )
  if (!lock) return false
  const nowMs = Date.now()
  settleExpiredGuessNudges(lock.map((row) => row.tk), nowMs)
  const stillGuessing = lock.filter((row) => {
    const gs = rooms.get(row.tk)
    return gs == null || !tableAnswersReady(gs, nowMs)
  })
  if (stillGuessing.length > 0) {
    socket.emit('toast', answerRevealWaitLabel(stillGuessing.map((row) => row.n)))
    return false
  }
  cancelAnswerRevealTimer(normalizeVenueCode(venueCode))
  clearVenueWageringOrchestrationState(normalizeVenueCode(venueCode))
  for (const { tk } of lock) {
    const gs = rooms.get(tk)
    if (!gs) continue
    rooms.set(tk, revealAnswer(forfeitGuessesOffTheFelt(gs)))
  }
  return true
}

function guessNudgeHasRunOut(gs: GameState, nowMs: number): boolean {
  if (gs.round.guessNudge !== true) return false
  const deadline = gs.round.guessNudgeDeadline
  return typeof deadline === 'number' && Number.isFinite(deadline) && nowMs >= deadline
}

function settleExpiredGuessNudges(sessionKeys: readonly string[], nowMs: number): void {
  for (const tk of sessionKeys) {
    const gs = rooms.get(tk)
    if (gs == null || !guessNudgeHasRunOut(gs, nowMs)) continue
    const next = forfeitOpenGuesses(gs)
    if (next !== gs) rooms.set(tk, next)
  }
}

/** Points-only, and anyone past the felt, do not hold Reveal. An unlocked guess is missed when Reveal runs. */
function forfeitGuessesOffTheFelt(gs: GameState): GameState {
  let changed = false
  const players = gs.players.map((player, index) => {
    if (guessLockedOnSeat(player)) return player
    if (index < VENUE_WALL_SEAT_COUNT && player.pointsOnly !== true) return player
    changed = true
    return { ...player, answerForfeited: true }
  })
  return changed ? { ...gs, players } : gs
}

function tableAnswersReady(gs: GameState, nowMs: number): boolean {
  const deadline = gs.round?.answerDeadline
  const deadlineMs = typeof deadline === 'number' && Number.isFinite(deadline) ? deadline : null
  const players = (gs.players ?? []).slice(0, VENUE_WALL_SEAT_COUNT)
  let expected = 0
  let submitted = 0
  for (const player of players) {
    if (typeof player.name !== 'string' || player.name.trim() === '') continue
    if (player.pointsOnly === true && (player.hand?.length ?? 0) < 2) continue
    expected++
    if (guessLockedOnSeat(player)) submitted++
  }
  return answerRevealOpen({ deadlineMs, submitted, expected, nowMs })
}

/**
 * Every seated table must satisfy `predicate` (no signature match).
 * Use when the action normalizes per-table differences (e.g. auto-close round 1 before dealing the board).
 */
export function requireAllSeatedTablesSatisfy(
  socket: Socket,
  venueCode: string,
  predicate: (gs: GameState) => boolean,
  readinessHint: string
): { tk: string; n: number; gs: GameState }[] | null {
  const rows = venuePlayableSnapshots(venueCode)
  if (rows.length === 0) {
    socket.emit('toast', 'No playable tables yet — assign the lobby first.')
    return null
  }
  const bad = rows.filter((r) => !predicate(r.gs))
  if (bad.length > 0) {
    const nums = bad
      .map((r) => (Number.isFinite(r.n) ? String(r.n) : '?'))
      .sort((a, b) => Number(a) - Number(b))
      .join(', ')
    const sample = humanReadableStrictState(bad[0]!.gs)
    socket.emit(
      'toast',
      `Tables ${nums} must ${readinessHint} (e.g. ${sample}). Close wagering round 1 on stragglers or align the venue, then try again.`,
    )
    return null
  }
  return rows
}

/** The correct answer stays off the public wall until every seated table is in reveal, showdown, or payout. */
export function venueWallAnswerIsPublic(phases: readonly string[]): boolean {
  if (phases.length === 0) return false
  return phases.every((phase) => handSecretsArePublic(phase))
}

function withholdUnreleasedShowdownAnswers(tiles: DisplayVenueTileSnapshot[]): void {
  for (const tile of tiles) delete tile.showdownAnswer
}

/** Phases where the current hand’s `round.question` should drive the shared venue-wall headline strip. */
export const VENUE_WALL_HEADLINE_PHASES = new Set<string>([
  'question',
  'betting',
  'answering',
  'reveal',
  'showdown',
  'payout',
])

/**
 * Prefer the most “interesting” numbered felt for the shared TV headline bar:
 * answering (with deadline) → question setup → wagering (same question persists) → showdown family → fallback first seated table (may be lobby).
 */
export function pickVenueHeadlineSource(venueCode: string): { gs: GameState; tableNum: number } | null {
  const vn = normalizeVenueCode(venueCode)

  function firstSeated(predicate: (gs: GameState) => boolean): { gs: GameState; tableNum: number } | null {
    for (let n = 1; n <= VENUE_NUMBERED_TABLE_MAX; n++) {
      const key = tableSessionKey(vn, String(n))
      const gs = rooms.get(key)
      if (gs != null && gs.players.length > 0 && predicate(gs)) return { gs, tableNum: n }
    }
    return null
  }

  const answering = firstSeated(
    (gs) =>
      gs.phase === 'answering' &&
      gs.round?.answerDeadline != null &&
      Number.isFinite(gs.round.answerDeadline)
  )
  if (answering) return answering

  const question = firstSeated((gs) => gs.phase === 'question')
  if (question) return question

  const wagering = firstSeated((gs) => {
    if (gs.phase !== 'betting') return false
    const t = gs.round?.question?.text
    return typeof t === 'string' && t.trim() !== ''
  })
  if (wagering) return wagering

  const post = firstSeated(
    (gs) => gs.phase === 'reveal' || gs.phase === 'showdown' || gs.phase === 'payout'
  )
  if (post) return post

  for (let n = 1; n <= VENUE_NUMBERED_TABLE_MAX; n++) {
    const key = tableSessionKey(vn, String(n))
    const gs = rooms.get(key)
    if (gs != null && gs.players.length > 0) return { gs, tableNum: n }
  }
  return null
}

function finiteDeadline(deadline: number | null | undefined): number | null {
  return typeof deadline === 'number' && Number.isFinite(deadline) ? Math.floor(deadline) : null
}

/** The 30s nudge the host is watching: the acting seat, or every open guess. */
function feltTurnDeadlineMs(gs: GameState, sessionKey: string): number | null {
  if (gs.phase === 'betting') return finiteDeadline(humanTurnDeadlineMs.get(sessionKey))
  if (gs.phase === 'answering' && gs.round.guessNudge === true) {
    return finiteDeadline(gs.round.guessNudgeDeadline)
  }
  return null
}

/** Who this table is still waiting on. A guess counts every player who has not locked one. */
function playersTheRoomIsWaitingOn(gs: GameState): number | undefined {
  const waiting =
    gs.phase === 'betting'
      ? playersHoldingBetting(gs)
      : gs.phase === 'answering'
        ? seatsStillGuessing(gs).length
        : 0
  return waiting > 0 ? waiting : undefined
}

export function buildHostVenueFeltBeatPayload(vnRaw: string): { felts: HostVenueFeltBeatRow[] } {
  const vn = normalizeVenueCode(vnRaw)
  const felts: HostVenueFeltBeatRow[] = []
  for (let n = 1; n <= VENUE_NUMBERED_TABLE_MAX; n++) {
    const key = tableSessionKey(vn, String(n))
    const gs = rooms.get(key) as GameState | undefined
    if (!gs) {
      felts.push({
        tableNum: n,
        active: false,
        seated: 0,
        phase: 'inactive',
        street: '—',
        clock: '—',
        answerDeadlineMs: null,
        phaseStrictSig: null,
        questionText: null,
        questionAnswer: null,
      })
      continue
    }
    const seated = welcomeWallSeatCount(gs)
    const phase = gs.phase
    let street = '—'
    let clock = '—'
    let answerDeadlineMs: number | null = null

    if (phase === 'betting') {
      const br = typeof gs.round.bettingRound === 'number' ? Math.floor(gs.round.bettingRound) : 0
      const cc = gs.round.communityCards?.length ?? 0
      street = `Street ${br} · ${cc}/5`
      if (gs.round.isBettingOpen === true) clock = 'Clock open'
      else if (gs.round.isBettingOpen === false) clock = 'Clock closed'
      else clock = 'Clock unclear'
    } else if (phase === 'answering') {
      street = 'Trivia lock-in'
      const revealAt = gs.round.answerRevealAt
      const dl = typeof revealAt === 'number' && Number.isFinite(revealAt) ? revealAt : gs.round.answerDeadline
      answerDeadlineMs =
        typeof dl === 'number' && Number.isFinite(dl) ? Math.floor(dl) : null
      clock = typeof revealAt === 'number' && Number.isFinite(revealAt)
        ? 'Answer reveals'
        : answerDeadlineMs != null
          ? 'Countdown'
          : '—'
    } else if (phase === 'showdown') {
      street = 'Showdown'
      clock = '—'
    } else if (phase === 'lobby') {
      street = 'Between hands'
      clock = '—'
    } else if (phase === 'question') {
      street = 'Deal setup'
      clock = '—'
    } else {
      street = phase
    }

    felts.push({
      tableNum: n,
      active: seated > 0,
      seated,
      phase,
      street,
      clock,
      answerDeadlineMs,
      answerRevealSoon: clock === 'Answer reveals',
      turnDeadlineMs: feltTurnDeadlineMs(gs, key),
      phaseStrictSig: phaseStrictSignature(gs),
      playersToAct: phase === 'betting' ? playersHoldingBetting(gs) : undefined,
      playersWaiting: playersTheRoomIsWaitingOn(gs),
      playersGuessed:
        phase === 'answering'
          ? gs.players.filter((player) => guessLockedOnSeat(player)).length
          : undefined,
      questionText: gs.round.question?.text?.trim() || null,
      questionAnswer:
        gs.round.question != null && Number.isFinite(gs.round.question.answer)
          ? gs.round.question.answer
          : null,
    })
  }
  return { felts }
}

export function emitDisplayVenueSnapshotNow(vnRaw: string) {
  const vn = normalizeVenueCode(vnRaw)
  const lobbyKey = tableSessionKey(vn, LOBBY_TABLE_ID)
  const lobbyGs = rooms.get(lobbyKey)
  const lobbyPlayerCount = lobbyGs != null ? welcomeWallSeatCount(lobbyGs) : 0

  const tiles: DisplayVenueTileSnapshot[] = []
  let totalSeatedAtTables = 0
  const tableKeys = allTableSessionsInVenue(vn).sort((a, b) => {
    const na = tableNumFromSessionKey(vn, a) ?? 99
    const nb = tableNumFromSessionKey(vn, b) ?? 99
    return na - nb
  })
  for (const key of tableKeys) {
    const n = tableNumFromSessionKey(vn, key)
    if (n == null) continue
    let gs = rooms.get(key)
    if (!gs) continue
    if (gs.phase === 'betting') {
      const normalized = normalizeBettingTurn(gs)
      if (normalized !== gs) {
        rooms.set(key, normalized)
        gs = normalized
      }
    }
    const seated = welcomeWallSeatCount(gs)
    if (seated === 0) continue
    totalSeatedAtTables += seated
    const seatNames = scatterRosterToChairs(gs.players, '', (p) =>
      typeof p.name === 'string' ? p.name.trim() : '',
    )
    const unseated = namesPastTheFelt(gs.players)
    const seatBankrolls = scatterRosterToChairs(gs.players, 0, (p) => {
      const br = p.bankroll
      return typeof br === 'number' && Number.isFinite(br) ? br : 0
    })
    const seatFolded = scatterRosterToChairs(gs.players, false, (p) => p.hasFolded === true)
    const seatPointsOnly = scatterRosterToChairs(gs.players, false, (p) => p.pointsOnly === true)
    const seatAnswerPoints = scatterRosterToChairs(gs.players, 0, (p) => roundTriviaPoints(p.answerPoints ?? 0))
    const seatInvested = scatterRosterToChairs(gs.players, 0, (p) => {
      const invested = gs.round.handContributions?.[p.id]
      return typeof invested === 'number' && Number.isFinite(invested) ? Math.max(0, Math.floor(invested)) : 0
    })
    const seatLastBettingAction = scatterRosterToChairs(gs.players, null, (_p, i) => {
      const arr = gs.round.lastSeatBettingAction
      if (arr != null && i < arr.length) {
        const v = arr[i]
        return v === undefined || v === null ? null : v
      }
      return null
    })
    let actingCallAmount: number | null = null
    let actingCallPctOfStack: number | null = null
    if (gs.phase === 'betting' && gs.round.isBettingOpen !== false) {
      const idx =
        typeof gs.round.currentPlayerIndex === 'number' && Number.isFinite(gs.round.currentPlayerIndex)
          ? Math.floor(gs.round.currentPlayerIndex)
          : -1
      if (idx >= 0 && idx < gs.players.length) {
        const actor = gs.players[idx]
        if (actor && !actor.hasFolded && !actor.isAllIn) {
          actingCallAmount = chipsRequiredToCall(gs, actor.id)
          actingCallPctOfStack = pctOfStackToCall(gs, actor.id)
        }
      }
    }
    const interestingAction =
      seated >= 2 &&
      ((gs.phase === 'betting' && gs.round.isBettingOpen === true) ||
        gs.phase === 'answering' ||
        gs.phase === 'reveal' ||
        gs.phase === 'showdown')
    const blindEff = publishedTableBlinds(gs, effectiveBlindsForSessionKey(vn, key))
    const secretsPublic = handSecretsArePublic(gs.phase)
    const seatHolesDealt = scatterRosterToChairs(gs.players, false, (p) => {
      if (p.hand.length < 2) return false
      if (p.hasFolded && !secretsPublic) return false
      return true
    })
    const seatHoleDigits = secretsPublic
      ? scatterRosterToChairs(gs.players, null, (p) => {
          if (p.hand.length < 2 || (p.hasFolded && !secretsPublic)) return null
          const d0 = p.hand[0]?.digit
          const d1 = p.hand[1]?.digit
          if (
            typeof d0 !== 'number' ||
            typeof d1 !== 'number' ||
            !Number.isInteger(d0) ||
            !Number.isInteger(d1) ||
            d0 < 0 ||
            d0 > 9 ||
            d1 < 0 ||
            d1 > 9
          ) {
            return null
          }
          return [d0, d1] as [number, number]
        })
      : Array.from({ length: VENUE_WALL_SEAT_COUNT }, () => null)
    const communityDigits =
      gs.round.communityCards.length > 0
        ? gs.round.communityCards.map((c: { digit: number }) => c.digit)
        : undefined
    let showdownAnswer: number | null | undefined
    let showdownQuestionText: string | null | undefined
    let seatSubmittedAnswers: (number | null)[] | undefined
    let seatAnswerLocked: boolean[] | undefined
    let seatAnswerCommunityIndices: (readonly number[] | null)[] | undefined
    let seatAnswerCompositions:
      | (readonly { source: 'hole' | 'community'; index: number }[] | null)[]
      | undefined
    let seatChipPayout: (number | null)[] | undefined
    if (gs.phase === 'answering') {
      // Privacy: never leak numeric guesses on the public wire during answering.
      seatAnswerLocked = scatterRosterToChairs(
        gs.players,
        false,
        (p) =>
          (typeof p.submittedAnswer === 'number' && Number.isFinite(p.submittedAnswer)) ||
          p.answerForfeited === true ||
          p.answerExcused === true,
      )
    }
    if (gs.phase === 'showdown' || gs.phase === 'reveal') {
      seatSubmittedAnswers = scatterRosterToChairs(gs.players, null, (p) => {
        const sa = p.submittedAnswer
        return typeof sa === 'number' && Number.isFinite(sa) ? sa : null
      })
    }
    if (gs.phase === 'showdown' || gs.phase === 'reveal') {
      const q = gs.round.question
      if (q != null && typeof q.answer === 'number' && Number.isFinite(q.answer)) {
        showdownAnswer = q.answer
        const qt = q.text
        showdownQuestionText = typeof qt === 'string' && qt.trim() !== '' ? qt.trim() : null
      }
      seatAnswerCommunityIndices = scatterRosterToChairs(gs.players, null, (p) => {
        if (typeof p.submittedAnswer !== 'number') return null
        const comp = answerCompositionForPlayer(p, gs.round.communityCards)
        if (comp == null) return null
        const idx = communityIndicesFromAnswerComposition(comp)
        return idx.length > 0 ? idx : null
      })
      seatAnswerCompositions = scatterRosterToChairs(gs.players, null, (p) => {
        if (typeof p.submittedAnswer !== 'number') return null
        const comp = answerCompositionForPlayer(p, gs.round.communityCards)
        return comp != null && comp.length === PLAYER_ANSWER_DIGIT_CARD_COUNT ? comp : null
      })
      const payoutById = previewChipPayoutByPlayerId(gs)
      seatChipPayout = scatterRosterToChairs(gs.players, null, (p) => {
        const amt = payoutById[p.id]
        return typeof amt === 'number' && Number.isFinite(amt) && amt > 0 ? Math.round(amt) : null
      })
    }
    const sidePot = feltSidePotAmount(gs)
    tiles.push({
      tableNum: n,
      seated,
      pot: venueWallDisplayPot(gs),
      ...(sidePot != null ? { sidePot } : {}),
      phase: gs.phase,
      seatNames,
      ...(unseated.names.length > 0
        ? { unseatedNames: unseated.names, unseatedGuessLocked: unseated.guessLocked }
        : {}),
      seatBankrolls,
      seatFolded,
      seatPointsOnly,
      seatAnswerPoints,
      seatInvested,
      seatLastBettingAction,
      ...(gs.round.raisesClosed === true ? { raisesClosed: true } : {}),
      actingCallAmount,
      actingCallPctOfStack,
      ...(seatHolesDealt.some(Boolean) ? { seatHolesDealt } : {}),
      ...(seatHoleDigits.some((h) => h != null) ? { seatHoleDigits } : {}),
      ...(communityDigits != null && communityDigits.length > 0 ? { communityDigits } : {}),
      ...(showdownAnswer != null ? { showdownAnswer, showdownQuestionText: showdownQuestionText ?? null } : {}),
      ...(seatSubmittedAnswers != null ? { seatSubmittedAnswers } : {}),
      ...(seatAnswerLocked != null ? { seatAnswerLocked } : {}),
      ...(seatAnswerCommunityIndices != null &&
      seatAnswerCommunityIndices.some((x) => x != null && x.length > 0)
        ? { seatAnswerCommunityIndices }
        : {}),
      ...(seatAnswerCompositions != null &&
      seatAnswerCompositions.some((x) => x != null && x.length > 0)
        ? { seatAnswerCompositions }
        : {}),
      ...(seatChipPayout != null && seatChipPayout.some((x) => x != null && x > 0)
        ? { seatChipPayout }
        : {}),
      ...(() => {
        const blinds = displayBlindSeatIndices(seated, gs.round.dealerIndex)
        const toChair = (idx: number | null) => (idx == null ? null : chairForRosterIndex(idx, seated))
        return {
          dealerSeatIndex: toChair(blinds.dealerSeatIndex),
          smallBlindSeatIndex: toChair(blinds.smallBlindSeatIndex),
          bigBlindSeatIndex: toChair(blinds.bigBlindSeatIndex),
        }
      })(),
      currentPlayerIndex:
        typeof gs.round.currentPlayerIndex === 'number' && Number.isFinite(gs.round.currentPlayerIndex)
          ? chairForRosterIndex(Math.floor(gs.round.currentPlayerIndex), seated)
          : null,
      isBettingOpen: gs.phase === 'betting' ? gs.round.isBettingOpen === true : null,
      bettingRound:
        gs.phase === 'betting' && typeof gs.round.bettingRound === 'number' && Number.isFinite(gs.round.bettingRound)
          ? Math.floor(gs.round.bettingRound)
          : null,
      actingSeatIndex: (() => {
        if (!(gs.phase === 'betting' && gs.round.isBettingOpen === true)) return null
        const roster = displayActingSeatIndex(gs.phase, seated, gs.round)
        return roster == null ? null : chairForRosterIndex(roster, seated)
      })(),
      smallBlind: blindEff.smallBlind,
      bigBlind: blindEff.bigBlind,
      ...(blindEff.blindsTableOverride ? { blindsTableOverride: true } : {}),
      ...(interestingAction ? { interestingAction: true } : {}),
    })
  }

  const blindsSnap = hostLibraryBlindsPayload(vn)
  const blindRows = liveTableBlindRows(vn)
  const blindsOnFelt = blindsShownForVenue(blindRows, blindsSnap)
  syncVenueAudienceWelcomeFromTiles(vn, tiles)

  const headlineSource = pickVenueHeadlineSource(vn)
  const headlineGs = headlineSource?.gs ?? null
  let headlineQuestionText: string | null = null
  let headlineQuestionAnswer: number | null = null
  let headlineAnswerComposition: readonly { source: 'hole' | 'community'; index: number }[] | null =
    null
  let answerDeadlineMs: number | null = null
  let headlineTableNum: number | null = null
  let headlinePhase: string | null = null
  if (headlineGs != null && VENUE_WALL_HEADLINE_PHASES.has(headlineGs.phase)) {
    headlineTableNum = headlineSource?.tableNum ?? null
    headlinePhase = headlineGs.phase
    const q = headlineGs.round?.question
    if (q != null && typeof q.text === 'string' && q.text.trim() !== '') {
      headlineQuestionText = q.text.trim()
    }
    if (
      handSecretsArePublic(headlineGs.phase) &&
      q != null &&
      typeof q.answer === 'number' &&
      Number.isFinite(q.answer)
    ) {
      headlineQuestionAnswer = q.answer
      if (headlineGs.round.communityCards.length >= 5) {
        for (const p of headlineGs.players) {
          if (p.hand.length < 2) continue
          const comp = answerCompositionForPlayer(p, headlineGs.round.communityCards)
          if (comp != null && comp.length === PLAYER_ANSWER_DIGIT_CARD_COUNT) {
            headlineAnswerComposition = comp
            break
          }
          const inferred = inferAnswerComposition(
            p.hand,
            headlineGs.round.communityCards,
            q.answer
          )
          if (inferred != null && inferred.length === PLAYER_ANSWER_DIGIT_CARD_COUNT) {
            headlineAnswerComposition = inferred
            break
          }
        }
      }
    }
    if (headlineGs.phase === 'answering') {
      const revealAt = headlineGs.round?.answerRevealAt
      const venueDeadline = venueShowdownAtMs.get(vn)
      const tableDeadline = headlineGs.round?.answerDeadline
      if (typeof revealAt === 'number' && Number.isFinite(revealAt)) {
        answerDeadlineMs = revealAt
      } else if (venuePace(vn) === 'sync' && venueDeadline != null && Number.isFinite(venueDeadline)) {
        answerDeadlineMs = venueDeadline
      } else if (typeof tableDeadline === 'number' && Number.isFinite(tableDeadline)) {
        answerDeadlineMs = tableDeadline
      }
    }
  }

  let setlistCueNumber: number | null = null
  let setlistCueTotal: number | null = null
  if (headlineQuestionText != null) {
    const ph = getPlayhead(vn)
    const lib = venueLibraries.get(vn)
    if (ph.setlistId && lib) {
      const sl = lib.setlists.find((s) => s.id === ph.setlistId)
      if (sl && sl.questionIds.length > 0) {
        setlistCueTotal = sl.questionIds.length
        if (ph.nextIndex > 0 && ph.nextIndex <= sl.questionIds.length) {
          setlistCueNumber = ph.nextIndex
        }
      }
    }
  }

  const condenseCounts = venueCondenseSnapshotFromRooms({
    venueCode: vn,
    getState: (tk) => rooms.get(tk),
    tableNumFromSessionKey,
    allTableSessionKeys: allTableSessionsInVenue,
  })
  const shuffleDisplay = venueShuffleDisplayFields({
    handsCompletedAtVenue: getVenueHandsCompleted(vn),
    liveTableCount: condenseCounts.liveTableCount,
    every: getVenueShuffleEvery(vn),
    skipNext: isVenueShuffleHeld(vn),
  })

  const lastHandDisplay = getVenueLastHandDisplay(vn)

  let answerSubmitCount: number | null = null
  let answerEligibleCount: number | null = null
  if (headlinePhase === 'answering') {
    let locked = 0
    let eligible = 0
    for (const t of tiles) {
      const totals = chipGuessTotals(t)
      locked += totals.locked
      eligible += totals.eligible
    }
    answerSubmitCount = locked
    answerEligibleCount = eligible
  }

  if (!venueWallAnswerIsPublic(tiles.map((t) => t.phase))) {
    headlineQuestionAnswer = null
    headlineAnswerComposition = null
    withholdUnreleasedShowdownAnswers(tiles)
  }

  const tableGames = allTableSessionsInVenue(vn)
    .map((tk) => rooms.get(tk))
    .filter((gs): gs is GameState => gs != null)
  const pointsStandings = listPointsStandings(tableGames)
  const night = venueNightScores(vn)
  const payload: DisplayVenueWallSnapshot = {
    tiles,
    ...(pointsStandings.length > 0 ? { pointsStandings } : {}),
    ...(night.field.length > 0 ? { triviaField: night.field } : {}),
    chipLeaders: night.chips,
    restLeaders: night.trivia,
    endgameWinner: venueChipWinner(vn),
    headlineQuestionText,
    headlineQuestionAnswer,
    headlineAnswerComposition,
    answerDeadlineMs,
    answerRevealSoon:
      headlineGs?.phase === 'answering' &&
      typeof headlineGs.round?.answerRevealAt === 'number' &&
      Number.isFinite(headlineGs.round.answerRevealAt),
    answerSubmitCount,
    answerEligibleCount,
    headlineTableNum,
    headlinePhase,
    setlistCueNumber,
    setlistCueTotal,
    venueSmallBlind: blindsOnFelt.smallBlind,
    venueBigBlind: blindsOnFelt.bigBlind,
    blindLevelNumber: blindsSnap.blindLevelIndex + 1,
    blindLevelCount: blindsSnap.blindLevelCount,
    handsUntilNextBlindLevel: blindsSnap.handsUntilNextLevel,
    /** Anchor the client's countdown to server time so a skewed laptop clock doesn't start the 45s timer at 47–48s. */
    serverNowMs: Date.now(),
    lobbyPlayerCount,
    totalSeatedAtTables,
    showAudienceWelcome: !venueAudienceWelcomeExpired.has(vn),
    seatingChartPinnedUntilMs: venueSeatingChartPinnedUntilMs.get(vn) ?? null,
    venueLiveTableCount: condenseCounts.liveTableCount,
    venueChipSurvivorCount: condenseCounts.chipSurvivorCount,
    venueHandsUntilShuffle: shuffleDisplay.handsUntilShuffle,
    venueShuffleEveryHands: shuffleDisplay.shuffleEveryHands,
    venueHeld: isVenueHeld(vn),
    venueShuffleHeld: isVenueShuffleHeld(vn),
    venueHandsCompleted: getVenueHandsCompleted(vn),
    reDeal: currentReDeal(vn),
    ...venueWallLastHandFields(lastHandDisplay),
    blindChange: noteShownVenueBlinds(
      vn,
      blindsOnFelt.smallBlind,
      blindsOnFelt.bigBlind,
      Date.now(),
      blindRows.some((row) => handBlindsAreLocked(row.phase)),
    ),
  }
  io.to(displayVenueRoom(vn)).emit('displayVenueSnapshot', payload)
  emitPlayerVenueBriefNow(vn)
  const livelyTableNums = tiles
    .filter((t) => t.interestingAction === true)
    .map((t) => t.tableNum)
    .sort((a, b) => a - b)
  io.to(hostVenueRoom(vn)).emit('hostVenueGameplayHints', { livelyTableNums })
  const felts = buildHostVenueFeltBeatPayload(vn)
  io.to(hostVenueRoom(vn)).emit('hostVenueFeltBeat', felts)
  noteFeatureFlagHandBoundary(
    vn,
    tiles.some((t) => t.seated > 0 && t.phase !== 'lobby' && t.phase !== 'inactive'),
  )
  emitHostFeatureFlags(vn)
  io.to(hostVenueRoom(vn)).emit(
    'hostVenueFloorBrief',
    buildHostVenueFloorBrief({
      venueCode: vn,
      tiles,
      fieldPlayerCount: condenseCounts.chipSurvivorCount,
      liveTableCount: condenseCounts.liveTableCount,
      showStartedAtMs: getVenueShowStartedAt(vn),
      handStartedAtMs: noteVenueHandClock(
        vn,
        tiles.some((t) => t.seated > 0 && t.phase !== 'lobby' && t.phase !== 'inactive'),
      ),
      serverNowMs: payload.serverNowMs,
      phaseStartedAtMs: noteVenuePhaseClock(
        vn,
        venuePhaseClockKey(
          felts.felts.filter((felt) => felt.active && felt.seated > 0).map((felt) => felt.phaseStrictSig),
        ),
      ),
      fieldPeakCount: noteVenueFieldPeak(vn, condenseCounts.chipSurvivorCount),
      bigBlindHint: blindsOnFelt.bigBlind,
      guesses: allTableSessionsInVenue(vn).flatMap((tk) => {
        const gs = rooms.get(tk)
        const tableNum = tableNumFromSessionKey(vn, tk)
        if (gs == null || tableNum == null) return []
        return [hostTableGuesses(gs, tableNum)]
      }),
      roster: venueRosterSeats(vn),
      venueHeld: isVenueHeld(vn),
      shuffleEveryHands: shuffleDisplay.shuffleEveryHands,
      venueShuffleHeld: isVenueShuffleHeld(vn),
      handsUntilShuffle: shuffleDisplay.handsUntilShuffle,
      handsCompleted: getVenueHandsCompleted(vn),
      lastHandBustCount: lastHandDisplay?.busts.length ?? 0,
      wallView: venueDisplayLayouts.get(vn)?.wallView ?? 'floor',
      lessonStep: venueDisplayLayouts.get(vn)?.lessonStep,
      lessonPaused: venueDisplayLayouts.get(vn)?.lessonPaused,
      scoresHint: venueScoresCue(vn).hint,
      scoresBlockNextQuestion: venueScoresCue(vn).blocked,
      winnerScreensReadyAtMs: venueWinnerScreensReadyAtFor(vn),
      endgameWinnerName: venueEndgameWinnerName(vn),
      ...venueEndgameNameFields(vn),
    }),
  )
}

export function afterTableStateBroadcast(gs: GameState, _sessionKey: string) {
  /** Immediate refresh — debouncing was dropping every intermediate state during VP sims. */
  emitDisplayVenueSnapshotNow(gs.code)
}

function viewerForSocket(sock: Socket): { role?: string; playerId?: string | null } {
  const data = sock.data as DisplaySockData
  return {
    role: data.role,
    playerId: cardsViewerId(data.role, data.viewerPlayerId, playerIdForSocket(sock.id)),
  }
}

/** One socket's `state`. Hosts receive the full hand; everyone else is redacted. */
export function emitStateToSocket(
  sock: Socket,
  gs: GameState,
  extras?: {
    serverNowMs?: number
    playerOnline?: Record<string, boolean>
    turnDeadlineMs?: number
  },
): void {
  const view = redactGameStateForViewer(gs, viewerForSocket(sock))
  sock.emit('state', {
    ...view,
    serverNowMs: extras?.serverNowMs ?? Date.now(),
    ...(extras?.playerOnline != null ? { playerOnline: extras.playerOnline } : {}),
    ...(extras != null && 'turnDeadlineMs' in extras
      ? { round: { ...view.round, turnDeadlineMs: extras.turnDeadlineMs } }
      : {}),
  })
}

/** Table room holds the host, the players, and sometimes a display. Each socket gets its own view. */
export function emitStateToSession(sessionKey: string, gs: GameState): void {
  const room = io.sockets.adapter.rooms.get(sessionKey)
  if (!room) return
  const serverNowMs = Date.now()
  const playerOnline = buildPlayerOnlineMap(gs)
  const turnDeadlineMs = syncHumanTurnDeadline(sessionKey, gs)
  for (const id of room) {
    const sock = io.sockets.sockets.get(id)
    if (!sock) continue
    emitStateToSocket(sock, gs, { serverNowMs, playerOnline, turnDeadlineMs })
  }
}

/** Emit felt state then refresh DISPLAY:{venue} wall summaries for numbered felts */
export function emitVenueTableState(
  sessionKey: string,
  gs: GameState,
  opts?: { skipOrchestration?: boolean; skipWall?: boolean }
) {
  emitStateToSession(sessionKey, gs)
  scheduleHumanTurnTimeout(sessionKey, gs)
  if (!opts?.skipWall) afterTableStateBroadcast(gs, sessionKey)
  if (!opts?.skipOrchestration) {
    applyVenueWageringOrchestration(gs.code)
  }
}

/** Presence-only refresh after connect/disconnect (no wagering orchestration). */
export function emitTablePresence(sessionKey: string): void {
  const gs = rooms.get(sessionKey) as GameState | undefined
  if (!gs) return
  emitVenueTableState(sessionKey, gs, { skipOrchestration: true })
}

/**
 * Any felt with a bot — one bot step at a time, with a pause a person can watch,
 * whether or not a person is seated at that table.
 */
export const cpuVpDrainPending = new Set<string>()
/** One wagering/answering VP step per timer tick (not 72 micro-steps at once). */
export const CPU_VP_STEPS_PER_CHUNK = 1

/**
 * Pace between bot steps (`drainCpuVpSessionChain`), including a table where a person is seated.
 * Default ~3–7s random so the venue wall stays readable during demos.
 * Set **`QHE_CPU_VP_ACTION_DELAY_MS`** on the server to a nonnegative integer (e.g. `0` or `50`)
 * when rehearsing large all-CPU fields (many seats × multiple felts → venue lockstep).
 */
export function cpuVpDelayMsBetweenActions(): number {
  const raw = process.env.QHE_CPU_VP_ACTION_DELAY_MS?.trim()
  if (raw !== undefined && raw !== '') {
    const n = Number.parseInt(raw, 10)
    if (Number.isFinite(n) && n >= 0) return Math.min(n, 120_000)
  }
  const min = 3000
  const max = 7000
  return min + Math.floor(Math.random() * (max - min + 1))
}

export function enqueueCpuOnlyVpDrain(sessionKey: string) {
  if (cpuVpDrainPending.has(sessionKey)) return
  cpuVpDrainPending.add(sessionKey)
  setImmediate(() => drainCpuVpSessionChain(sessionKey))
}

/** One bot action per pause. A person at the table does not collapse the rest of the bots. */
export function playVirtualPlayers(sessionKey: string, gs: GameState): GameState {
  if (isVenueHeld(gs.code)) return gs
  if (!tableHasVirtualSeat(gs)) return gs
  const botsCanAct = gs.phase === 'answering' || (gs.phase === 'betting' && gs.round.isBettingOpen === true)
  if (botsCanAct) enqueueCpuOnlyVpDrain(sessionKey)
  return gs
}

export function drainCpuVpSessionChain(sessionKey: string) {
  let gs = rooms.get(sessionKey)
  if (!gs || !tableHasVirtualSeat(gs)) {
    cpuVpDrainPending.delete(sessionKey)
    return
  }

  const beforeDrain = gs
  let s = gs
  let steps = 0
  while (steps < CPU_VP_STEPS_PER_CHUNK) {
    const next = advanceVirtualBettingStep(s)
    if (next === s) break
    s = next
    steps++
  }

  if (steps > 0) {
    commitTableAdvance(sessionKey, beforeDrain, s)
  } else {
    rooms.set(sessionKey, s)
    emitVenueTableState(sessionKey, s)
  }

  gs = rooms.get(sessionKey)
  if (!gs || !tableHasVirtualSeat(gs)) {
    cpuVpDrainPending.delete(sessionKey)
    return
  }

  if (steps === 0 && gs.phase === 'betting' && gs.round.isBettingOpen === true) {
    const normalized = normalizeBettingTurn(gs)
    if (normalized !== gs) {
      rooms.set(sessionKey, normalized)
      emitVenueTableState(sessionKey, normalized)
      setTimeout(() => drainCpuVpSessionChain(sessionKey), 0)
      return
    }
    // Never run full runVirtualPlayerSimulation here — it collapses the whole street in one tick
    // so host/TV never show wagering even though the felt advanced.
  }

  const hitChunkCap = steps === CPU_VP_STEPS_PER_CHUNK
  if (hitChunkCap) {
    setTimeout(() => drainCpuVpSessionChain(sessionKey), cpuVpDelayMsBetweenActions())
  } else {
    cpuVpDrainPending.delete(sessionKey)
  }
}

export function applyQuestionToAllPlayable(venueCode: string, picked: Question): boolean {
  const vn = normalizeVenueCode(venueCode)
  commitVenueScoresOnQuestion(vn)
  clearVenueHostHandOnNewQuestion(vn)
  const lib = venueLibraries?.get(vn)
  if (lib) noteShownQuestion(vn, picked.id, lib)
  venueSeatingChartPinnedUntilMs.delete(vn)
  showTablesOnQuestionStart(vn)
  const playable = allSeatedTableSessionsInVenue(vn)
  for (const tk of playable) {
    let gs = rooms.get(tk)!
    gs = setQuestion(gs, picked)
    gs = runVirtualPlayerSimulation(gs)
    rooms.set(tk, gs)
    emitVenueTableState(tk, gs!)
  }
  const opened = openBettingAfterQuestionOnVenue(venueCode)
  armHoleDealAfterQuestion(vn)
  return opened
}

/** Deal hole cards on every seated table in question setup (no blinds yet). */
export function autoDealHoleCardsOnVenue(venueCode: string): boolean {
  const vn = normalizeVenueCode(venueCode)
  const rows = venuePlayableSnapshots(vn)
  if (rows.length === 0) return false
  if (!rows.every((r) => r.gs.phase === 'question' && r.gs.round.question != null)) return false

  let anyDealt = false
  for (const { tk } of rows) {
    let gs = rooms.get(tk)
    if (!gs || gs.phase !== 'question' || gs.round.question == null || gs.players.length === 0) continue
    if (playersHaveHoleCards(gs)) continue
    gs = dealHoleCards(gs)
    anyDealt = true
    rooms.set(tk, gs)
    io.to(tk).emit('dealingCards')
    const holeTableNum = tableNumFromSessionKey(gs.code, tk)
    if (holeTableNum != null) {
      io.to(displayVenueRoom(vn)).emit('dealingCards', { tableNum: holeTableNum })
    }
    emitVenueTableState(tk, gs)
  }
  return anyDealt
}

/** Post blinds and open wagering round 1 after trivia is revealed. */
export function openBettingAfterQuestionOnVenue(venueCode: string): boolean {
  const vn = normalizeVenueCode(venueCode)
  const rows = venuePlayableSnapshots(vn)
  if (rows.length === 0) return false
  if (!rows.every((r) => r.gs.phase === 'question' && r.gs.round.question != null)) return false

  clearVenueWageringOrchestrationState(vn)
  let anyOpened = false
  for (const { tk } of rows) {
    let gs = rooms.get(tk)
    if (!gs || gs.phase !== 'question' || gs.round.question == null || gs.players.length === 0) continue
    if (!playersHaveHoleCards(gs)) continue
    gs = { ...gs, streetPlan: venueStreetPlan(vn) }
    gs = openBettingRound1(gs)
    if (gs.phase !== 'betting') continue
    anyOpened = true
    rooms.set(tk, gs)
    emitVenueTableState(tk, gs)
    playVirtualPlayers(tk, gs)
  }
  return anyOpened
}

/** Host controls that apply everywhere in the venue — rosters/hand/pot stay separate per session key. */
export const VENUE_SYNC_ACTION_TYPES = new Set<string>([
  'startGame',
  'setQuestion',
  'nextQuestionFromSetlist',
  'dealInitialCards',
  'setVenuePace',
  'setVenueHoleDeal',
  'dealCommunityCards',
  'startAnswering',
  'revealAnswer',
  'endRound',
  'newGame',
  'adminSetBlinds',
  'adminCloseBetting',
  'alignTablesToRoom',
  'setTablePhase',
  'nudgeActingPlayers',
  'lastCallForBets',
  'nudgeOpenGuesses',
  'assignTablesFromLobby',
  'movePlayerToTable',
  'quitEvent',
  'removePlayer',
  'setVenueHold',
  'setVenueShuffleEvery',
  'setVenueSkipNextShuffle',
  'setFeatureFlag',
  'setFeatureSafeMode',
  'skipReDeal',
  'shuffleTablesNow',
])

export async function prepareVenuePersistence(): Promise<string> {
  venueLibraries = await loadVenueLibraries()
  const dbMode = process.env.DATABASE_URL?.trim()
    ? 'PostgreSQL (DATABASE_URL)'
    : 'SQLite file (VENUE_DATABASE_PATH or default under apps/server/data)'
  console.log(`📚 Venue libraries: ${dbMode}`)
  loadVenuePlayheadFromDisk()
  initAnswerWindowEnvDefault()
  loadVenueAnswerWindowSettingsFromDisk()
  loadVenueBlindSettingsFromDisk()
  loadVenueFeatureFlagsFromDisk()
  loadVenueShuffleSettingsFromDisk()
  console.log(
    '⏱️ Trivia answer guide countdown: default from ANSWER_WINDOW_SECONDS (see server); a full set of guesses or the guide closes the window, then the answer reveals in 5 seconds.',
  )
  console.log(
    '💰 Venue blinds: defaults 10/20 with level schedule; overrides in data/venue-blind-settings.json.',
  )
  return dbMode
}
