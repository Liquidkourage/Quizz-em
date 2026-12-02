/// <reference path="./vite-import-meta.d.ts" />

import { io, Socket } from 'socket.io-client'
import { VENUE_NUMBERED_TABLE_MAX, type PlayerPhasePreviewId } from '@qhe/core'
import type {
  HostFeatureFlagsPayload,
  GameState,
  ClientHello,
  ServerAck,
  HostLibrarySnapshot,
  DisplayLayoutPayload,
  DisplayVenueWallSnapshot,
  HostVenueGameplayHintsPayload,
  HostVenueFeltBeatPayload,
  HostVenueFloorBriefPayload,
  HostDisplayRoster,
  PlayerGameStateWire,
  PlayerVenueBrief,
} from './index'
import { isVenueWallView, normalizeDisplayLayoutPayload } from './index'

let socket: Socket | null = null
let activePlayerId: string | null = null

/**
 * React subscribes once, then `connect()` may replace the socket (table change, pairing).
 * Keep callbacks here and hang them on every new socket so the desk does not go deaf.
 */
const persistentSocketListeners = new Map<string, Set<(...args: any[]) => void>>()

function subscribeSocket(event: string, callback: (...args: any[]) => void): () => void {
  let bucket = persistentSocketListeners.get(event)
  if (!bucket) {
    bucket = new Set()
    persistentSocketListeners.set(event, bucket)
  }
  bucket.add(callback)
  socket?.on(event, callback)
  return () => {
    bucket!.delete(callback)
    socket?.off(event, callback)
  }
}

function reattachPersistentSocketListeners(sock: Socket) {
  for (const [event, bucket] of persistentSocketListeners) {
    for (const callback of bucket) sock.on(event, callback)
  }
}

/**
 * HTTP long-polling opens the session so a venue that blocks WebSockets still joins.
 * Socket.IO then upgrades to websocket when the network allows it. Infinite retry with backoff.
 * Safe on one server process — do not run multiple replicas without sticky sessions.
 */
export const QHE_SOCKET_IO_OPTIONS = {
  transports: ['polling', 'websocket'] as Array<'polling' | 'websocket'>,
  upgrade: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  timeout: 20_000,
}

export type SocketConnectionStatus = 'connected' | 'reconnecting' | 'disconnected'

let connectionStatus: SocketConnectionStatus = 'disconnected'
const connectionStatusListeners = new Set<
  (status: SocketConnectionStatus, meta?: { attempt?: number }) => void
>()

function setConnectionStatus(next: SocketConnectionStatus, meta?: { attempt?: number }) {
  connectionStatus = next
  for (const cb of connectionStatusListeners) {
    try {
      cb(next, meta)
    } catch {
      /* ignore listener errors */
    }
  }
}

export function getSocketConnectionStatus(): SocketConnectionStatus {
  return connectionStatus
}

export function onSocketConnectionStatus(
  callback: (status: SocketConnectionStatus, meta?: { attempt?: number }) => void,
): () => void {
  connectionStatusListeners.add(callback)
  callback(connectionStatus)
  return () => {
    connectionStatusListeners.delete(callback)
  }
}

export function getActivePlayerId(): string | null {
  return activePlayerId
}

export function setActivePlayerId(playerId: string | null): void {
  activePlayerId = playerId
}

/** Same-origin demo bridge (e.g. host tab → display tab) when socket/server is unavailable. */
const DISPLAY_LAYOUT_LOCAL_BROADCAST_CHANNEL = 'qhe-display-layout-demo'

function isDisplayLayoutPayloadLocal(v: unknown): v is DisplayLayoutPayload {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  if (o.layout !== 'venueWall') return false
  if (o.wallView != null && !isVenueWallView(o.wallView)) return false
  if (o.focusTable === null) return true
  return (
    typeof o.focusTable === 'number' &&
    Number.isInteger(o.focusTable) &&
    o.focusTable >= 1 &&
    o.focusTable <= VENUE_NUMBERED_TABLE_MAX
  )
}

function postDisplayLayoutLocal(layout: DisplayLayoutPayload) {
  if (typeof BroadcastChannel === 'undefined') return
  try {
    const ch = new BroadcastChannel(DISPLAY_LAYOUT_LOCAL_BROADCAST_CHANNEL)
    ch.postMessage(layout)
    ch.close()
  } catch {
    /* private mode / quota */
  }
}

function socketOrigin(): string {
  const configured = import.meta.env?.VITE_SOCKET_URL as string | undefined
  if (configured && configured.length > 0) {
    return configured.replace(/\/$/, '')
  }
  if (import.meta.env?.DEV) {
    return 'http://localhost:7777'
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin
  }
  return 'http://localhost:7777'
}

export type ConnectOptions = {
  hostSecret?: string
  /** Role display: bootstrap when server has no persisted layout */
  displayVenueWall?: boolean
  displayFocusTable?: number | null
  /** Role display only: pairing flow — omit venue until host enters code */
  displayAwaitPairing?: boolean
  /** First `ack` after `hello` (player join failures stay on the join form). */
  onHelloAck?: (ack: ServerAck) => void
  /** Stable roster id for player reconnect (persisted on device). */
  playerId?: string
}

function attachConnectionLifecycle(sock: Socket) {
  sock.on('connect', () => setConnectionStatus('connected'))
  sock.on('disconnect', () => setConnectionStatus('disconnected'))
  sock.on('reconnect_attempt', (attempt: number) =>
    setConnectionStatus('reconnecting', { attempt: typeof attempt === 'number' ? attempt : 1 }),
  )
  sock.on('reconnect', () => setConnectionStatus('connected'))
  sock.on('connect_error', () => setConnectionStatus('reconnecting'))
  sock.on('reconnect_error', () => setConnectionStatus('reconnecting'))
}

export function connect(
  role: 'host' | 'player' | 'display',
  name: string,
  roomCode: string = 'HOST01',
  tableId: string = '1',
  options?: ConnectOptions
) {
  if (socket) {
    socket.disconnect()
  }

  if (role === 'player' && options?.playerId?.trim()) {
    activePlayerId = options.playerId.trim()
  }

  setConnectionStatus('reconnecting')
  socket = io(socketOrigin(), QHE_SOCKET_IO_OPTIONS)
  attachConnectionLifecycle(socket)
  reattachPersistentSocketListeners(socket)

  socket.on('connect', () => {
    console.log('Connected to server')

    const hello: ClientHello = {
      role,
      name,
      roomCode,
      tableId,
      ...(options?.hostSecret?.trim()
        ? { hostSecret: options.hostSecret.trim() }
        : {}),
      ...(role === 'display'
        ? {
            ...(typeof options?.displayVenueWall === 'boolean'
              ? { displayVenueWall: options.displayVenueWall }
              : {}),
            ...(options?.displayFocusTable !== undefined
              ? { displayFocusTable: options.displayFocusTable }
              : {}),
            ...(options?.displayAwaitPairing === true ? { displayAwaitPairing: true } : {}),
          }
        : {}),
      ...(role === 'player' && activePlayerId ? { playerId: activePlayerId } : {}),
    }

    if (options?.onHelloAck) {
      socket!.once('ack', options.onHelloAck)
    }

    socket!.emit('hello', hello)
    // Belt-and-suspenders: pull fresh venue state after every (re)connect.
    socket!.emit('action', { type: 'syncState' })
  })

  socket.on('disconnect', () => {
    console.log('Disconnected from server')
  })

  return () => {
    if (socket) {
      socket.disconnect()
      socket = null
    }
    setConnectionStatus('disconnected')
  }
}

/** Ask the server to re-push this client's authoritative snapshots (lockstep heal). */
export function requestSyncState() {
  if (!socket?.connected) return
  socket.emit('action', { type: 'syncState' })
}

/** Display presence ping — host/TV health; keeps venue wall alive across brief blips. */
export function emitDisplayHeartbeat() {
  if (!socket?.connected) return
  socket.emit('action', { type: 'displayHeartbeat' })
}

/**
 * Periodic syncState so host/player heal drift without waiting for the next game event.
 */
export function startConnectionKeepalive(opts?: { syncMs?: number }): () => void {
  const syncMs = opts?.syncMs ?? 30_000
  requestSyncState()
  const sync = window.setInterval(() => requestSyncState(), syncMs)
  return () => window.clearInterval(sync)
}

/**
 * While connected as a display, ping every `intervalMs` and request a full
 * venue snapshot on a slower cadence (GoT-style projector health + periodic sync).
 */
export function startDisplayConnectionKeepalive(opts?: {
  heartbeatMs?: number
  syncMs?: number
}): () => void {
  const heartbeatMs = opts?.heartbeatMs ?? 12_000
  const syncMs = opts?.syncMs ?? 30_000
  emitDisplayHeartbeat()
  requestSyncState()
  const hb = window.setInterval(() => emitDisplayHeartbeat(), heartbeatMs)
  const sync = window.setInterval(() => requestSyncState(), syncMs)
  return () => {
    window.clearInterval(hb)
    window.clearInterval(sync)
  }
}

export function onState(callback: (state: PlayerGameStateWire) => void) {
  return subscribeSocket('state', callback)
}

export function onPlayerVenueBrief(callback: (payload: PlayerVenueBrief) => void) {
  return subscribeSocket('playerVenueBrief', callback)
}

export function onToast(callback: (message: string) => void) {
  return subscribeSocket('toast', callback)
}

export function onPlayerNudge(callback: (message: string) => void) {
  return subscribeSocket('playerNudge', callback)
}

export function onDealingCards(callback: (payload?: { tableNum: number }) => void) {
  return subscribeSocket('dealingCards', callback)
}

export function onDealingCommunityCards(callback: (payload?: { tableNum: number }) => void) {
  return subscribeSocket('dealingCommunityCards', callback)
}

export function onSeated(callback: (info: { tableId: string }) => void) {
  return subscribeSocket('seated', callback)
}

export function onEventLeft(callback: (info: { message: string }) => void) {
  return subscribeSocket('eventLeft', callback)
}

export function onTookSeat(callback: (info: { playerId: string }) => void) {
  return subscribeSocket('tookSeat', callback)
}

export function onHostBoundTable(callback: (info: { tableId: string }) => void) {
  return subscribeSocket('hostBoundTable', callback)
}

export function onHostLibrary(callback: (snapshot: HostLibrarySnapshot) => void) {
  return subscribeSocket('hostLibrary', callback)
}

export function onHostVenueGameplayHints(callback: (payload: HostVenueGameplayHintsPayload) => void) {
  return subscribeSocket('hostVenueGameplayHints', callback)
}

export function onHostVenueFeltBeat(callback: (payload: HostVenueFeltBeatPayload) => void) {
  return subscribeSocket('hostVenueFeltBeat', callback)
}

export function onHostVenueFloorBrief(callback: (payload: HostVenueFloorBriefPayload) => void) {
  return subscribeSocket('hostVenueFloorBrief', callback)
}

export function onHostFeatureFlags(callback: (payload: HostFeatureFlagsPayload) => void) {
  return subscribeSocket('hostFeatureFlags', callback)
}

export function onDisplayLayout(callback: (layout: DisplayLayoutPayload) => void) {
  return subscribeSocket('displayLayout', callback)
}

export function onDisplayVenueSnapshot(callback: (payload: DisplayVenueWallSnapshot) => void) {
  return subscribeSocket('displayVenueSnapshot', callback)
}

export function onDisplayMosaicPreview(
  callback: (payload: { tableCount: number | null }) => void,
) {
  return subscribeSocket('displayMosaicPreview', callback)
}

export function displayMosaicPreview(tableCount: number | null) {
  if (!socket) return
  socket.emit('action', { type: 'displayMosaicPreview', payload: { tableCount } })
}

export function onPlayerPhasePreview(
  callback: (payload: { scene: PlayerPhasePreviewId | null }) => void,
) {
  return subscribeSocket('playerPhasePreview', callback)
}

export function showPlayerPhasePreview(scene: PlayerPhasePreviewId | null) {
  if (!socket) return
  socket.emit('action', { type: 'playerPhasePreview', payload: { scene } })
}

/** When `keepConnected`, drop pairing listeners only (venue handoff reuse). */
export type DisplayPairingTeardown = (opts?: { keepConnected?: boolean }) => void

export function connectDisplayAwaitingPairing(
  displayName: string,
  handlers: {
    onPairingCode: (code: string) => void
    onVenueAssigned: (venueCode: string) => void
  }
): DisplayPairingTeardown {
  if (socket) {
    socket.disconnect()
    socket = null
  }
  setConnectionStatus('reconnecting')
  socket = io(socketOrigin(), QHE_SOCKET_IO_OPTIONS)
  attachConnectionLifecycle(socket)
  reattachPersistentSocketListeners(socket)

  const onPairing = (p: { code: string }) => handlers.onPairingCode(p.code)
  const onAssigned = (p: { venueCode: string }) => handlers.onVenueAssigned(p.venueCode)

  socket.on('displayPairingCode', onPairing)
  socket.on('displayVenueAssigned', onAssigned)

  socket.on('connect', () => {
    socket!.emit(
      'hello',
      {
        role: 'display',
        name: displayName,
        roomCode: 'PAIRING',
        tableId: '1',
        displayAwaitPairing: true,
      } as ClientHello
    )
  })

  socket.on('disconnect', () => {
    console.log('Disconnected from server')
  })

  return (opts?: { keepConnected?: boolean }) => {
    if (!socket) return
    socket.off('displayPairingCode', onPairing)
    socket.off('displayVenueAssigned', onAssigned)
    if (!opts?.keepConnected) {
      socket.disconnect()
      socket = null
      setConnectionStatus('disconnected')
    }
  }
}

export function useSocket() {
  return socket
}

// Host actions
export function startGame(callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'startGame' })
  if (callback) {
    socket.once('ack', callback)
  }
}

export function setQuestion(callback?: (ack: ServerAck) => void): void
export function setQuestion(opts: { questionId?: string }, callback?: (ack: ServerAck) => void): void
export function setQuestion(
  optsOrCallback?: { questionId?: string } | ((ack: ServerAck) => void),
  maybeCallback?: (ack: ServerAck) => void
) {
  if (!socket) return
  let payload: Record<string, unknown> = {}
  let cb = maybeCallback
  if (typeof optsOrCallback === 'function') {
    cb = optsOrCallback
  } else if (optsOrCallback?.questionId != null && optsOrCallback.questionId !== '') {
    payload = { questionId: optsOrCallback.questionId }
  }
  socket.emit('action', { type: 'setQuestion', payload })
  if (cb) socket.once('ack', cb)
}

export function questionBankAdd(payload: {
  text: string
  answer: number
  category?: string
  difficulty?: number
}) {
  if (!socket) return
  socket.emit('action', { type: 'questionBankAdd', payload })
}

export function questionBankUpdate(payload: {
  id: string
  text?: string
  answer?: number
  category?: string | null
  difficulty?: number | null
}) {
  if (!socket) return
  socket.emit('action', { type: 'questionBankUpdate', payload })
}

export function questionBankDelete(id: string) {
  if (!socket) return
  socket.emit('action', { type: 'questionBankDelete', payload: { id } })
}

export function questionBankMove(id: string, direction: 'up' | 'down') {
  if (!socket) return
  socket.emit('action', { type: 'questionBankMove', payload: { id, direction } })
}

export function questionBankRestoreSamples() {
  if (!socket) return
  socket.emit('action', { type: 'questionBankResetSamples' })
}

export function questionBankImportRows(rows: unknown[], replace: boolean) {
  if (!socket) return
  socket.emit('action', { type: 'questionBankImportRows', payload: { rows, replace } })
}

export function selectTriviaSetlist(setlistId: string | null) {
  if (!socket) return
  if (setlistId == null || setlistId === '') {
    socket.emit('action', { type: 'selectTriviaSetlist', payload: {} })
  } else {
    socket.emit('action', { type: 'selectTriviaSetlist', payload: { setlistId } })
  }
}

export function nextQuestionFromSetlist() {
  if (!socket) return
  socket.emit('action', { type: 'nextQuestionFromSetlist' })
}

export function setlistCreate(name: string, questionIds?: string[]) {
  if (!socket) return
  socket.emit('action', {
    type: 'setlistCreate',
    payload: { name, ...(questionIds != null ? { questionIds } : {}) },
  })
}

export function setlistSave(payload: { id: string; name?: string; questionIds?: string[] }) {
  if (!socket) return
  socket.emit('action', { type: 'setlistSave', payload })
}

export function setlistDelete(id: string) {
  if (!socket) return
  socket.emit('action', { type: 'setlistDelete', payload: { id } })
}

export function dealCards(type: 'initial' | 'community', callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: type === 'initial' ? 'dealInitialCards' : 'dealCommunityCards' })
  if (callback) {
    socket.once('ack', callback)
  }
}

export function revealAnswer(callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'revealAnswer' })
  if (callback) {
    socket.once('ack', callback)
  }
}

export function endRound(callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'endRound' })
  if (callback) {
    socket.once('ack', callback)
  }
}

export function startAnswering(callback?: (ack: ServerAck) => void): void
export function startAnswering(
  opts: { answerWindowSeconds?: number },
  callback?: (ack: ServerAck) => void
): void
export function startAnswering(
  optsOrCallback?: { answerWindowSeconds?: number } | ((ack: ServerAck) => void),
  maybeCallback?: (ack: ServerAck) => void
) {
  if (!socket) return
  let cb = maybeCallback
  let seconds: number | undefined
  if (typeof optsOrCallback === 'function') {
    cb = optsOrCallback
  } else if (optsOrCallback && typeof optsOrCallback === 'object') {
    const s = optsOrCallback.answerWindowSeconds
    if (typeof s === 'number' && Number.isFinite(s)) seconds = s
  }
  socket.emit('action', {
    type: 'startAnswering',
    ...(seconds !== undefined ? { payload: { answerWindowSeconds: seconds } } : {}),
  })
  if (cb) socket.once('ack', cb)
}

/** Host-only: persist default answer countdown (seconds) for this venue; also in `hostLibrary`. */
export function setVenueAnswerWindowSeconds(seconds: number, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'setVenueAnswerWindow', payload: { seconds } })
  if (callback) socket.once('ack', callback)
}

/** Host-only: set venue-wide SB/BB (clears per-table overrides) and persist. */
export function setVenueBlinds(smallBlind: number, bigBlind: number, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'setVenueBlinds', payload: { smallBlind, bigBlind } })
  if (callback) socket.once('ack', callback)
}

/** Host-only: override blinds on one numbered table; persists until cleared or venue-wide set. */
export function setTableBlinds(
  tableNum: number,
  smallBlind: number,
  bigBlind: number,
  callback?: (ack: ServerAck) => void,
) {
  if (!socket) return
  socket.emit('action', {
    type: 'setTableBlinds',
    payload: { tableNum, smallBlind, bigBlind },
  })
  if (callback) socket.once('ack', callback)
}

/** Host-only: revert one table to venue-wide blind amounts. */
export function clearTableBlinds(tableNum: number, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'clearTableBlinds', payload: { tableNum } })
  if (callback) socket.once('ack', callback)
}

/** Host-only: configure auto level-up schedule (hands per level + optional level ladder). */
export function setVenueBlindStructure(
  handsPerBlindLevel: number,
  levels?: { smallBlind: number; bigBlind: number }[],
  callback?: (ack: ServerAck) => void,
) {
  if (!socket) return
  socket.emit('action', {
    type: 'setVenueBlindStructure',
    payload: { handsPerBlindLevel, levels },
  })
  if (callback) socket.once('ack', callback)
}

// Player actions
export function bet(amount: number, callback?: (ack: ServerAck) => void) {
  if (!socket || !activePlayerId) return
  socket.emit('action', { 
    type: 'bet', 
    payload: { playerId: activePlayerId, amount } 
  })
  if (callback) {
    socket.once('ack', callback)
  }
}

export function fold(callback?: (ack: ServerAck) => void) {
  if (!socket || !activePlayerId) return
  socket.emit('action', { 
    type: 'fold', 
    payload: { playerId: activePlayerId } 
  })
  if (callback) {
    socket.once('ack', callback)
  }
}

export function check(callback?: (ack: ServerAck) => void) {
  if (!socket || !activePlayerId) return
  socket.emit('action', {
    type: 'check',
    payload: { playerId: activePlayerId }
  })
  if (callback) socket.once('ack', callback)
}

export function callBet(callback?: (ack: ServerAck) => void) {
  if (!socket || !activePlayerId) return
  socket.emit('action', {
    type: 'call',
    payload: { playerId: activePlayerId }
  })
  if (callback) socket.once('ack', callback)
}

export function raiseBet(amount: number, callback?: (ack: ServerAck) => void) {
  if (!socket || !activePlayerId) return
  socket.emit('action', {
    type: 'raise',
    payload: { playerId: activePlayerId, amount }
  })
  if (callback) socket.once('ack', callback)
}

export function allIn(callback?: (ack: ServerAck) => void) {
  if (!socket || !activePlayerId) return
  socket.emit('action', {
    type: 'allIn',
    payload: { playerId: activePlayerId }
  })
  if (callback) socket.once('ack', callback)
}

export function submitAnswer(
  answer: number,
  composition?: Array<{ source: 'hole' | 'community'; index: number }>,
  callback?: (ack: ServerAck) => void
) {
  const cb = typeof composition === 'function' ? composition : callback
  const picks = typeof composition === 'function' ? undefined : composition
  if (!socket || !activePlayerId) {
    cb?.({ ok: false, message: 'Not connected.' })
    return
  }
  if (cb) socket.once('ack', cb)
  socket.emit('action', {
    type: 'submitAnswer',
    payload: {
      playerId: activePlayerId,
      answer,
      ...(picks != null && picks.length === 5 ? { composition: picks } : {}),
    },
  })
}

export function disconnect() {
  if (socket) {
    socket.disconnect()
    socket = null
  }
}

// Host admin actions
export function alignTablesToRoom(callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'alignTablesToRoom' })
  if (callback) socket.once('ack', callback)
}

export function setTablePhase(tableNum: number, signature: string, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'setTablePhase', payload: { tableNum, signature } })
  if (callback) socket.once('ack', callback)
}

export function adminCloseBetting(callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'adminCloseBetting' })
  if (callback) socket.once('ack', callback)
}

/** Fold the player to act at one table. Never the whole room. */
export function adminAdvanceTurn(tableNum: number, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'adminAdvanceTurnVenue', payload: { tableNum } })
  if (callback) socket.once('ack', callback)
}

/** Host: close further bets and raises. One table when `tableNum` is set; otherwise every open betting table. */
export function lastCallForBets(
  tableNum: number | null,
  closed = true,
  callback?: (ack: ServerAck) => void,
) {
  if (!socket) return
  socket.emit('action', {
    type: 'lastCallForBets',
    payload: { ...(tableNum != null ? { tableNum } : {}), closed },
  })
  if (callback) socket.once('ack', callback)
}

/** Host: 30s for the acting human, then auto check/fold. One table when `tableNum` is set; otherwise every table. */
export function nudgeActingPlayers(tableNum?: number, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit(
    'action',
    typeof tableNum === 'number'
      ? { type: 'nudgeActingPlayers', payload: { tableNum } }
      : { type: 'nudgeActingPlayers' },
  )
  if (callback) socket.once('ack', callback)
}

/** Host: 30s more for seats still guessing. A miss scores 0 and cannot win the pot. */
export function nudgeOpenGuesses(callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'nudgeOpenGuesses' })
  if (callback) socket.once('ack', callback)
}

export function adminSetBlinds(smallBlind: number, bigBlind: number, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'adminSetBlinds', payload: { smallBlind, bigBlind } })
  if (callback) socket.once('ack', callback)
}

export type LobbySeatPlan = {
  tableCount?: number
  assignments?: { playerId: string; tableNum: number }[]
}

/** No plan keeps the random split. A plan sets the table count and optional per-player tables. */
export function assignTablesFromLobby(plan?: LobbySeatPlan, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  const payload =
    plan && (plan.tableCount != null || (plan.assignments && plan.assignments.length > 0))
      ? plan
      : undefined
  socket.emit('action', {
    type: 'assignTablesFromLobby',
    ...(payload ? { payload } : {}),
  })
  if (callback) socket.once('ack', callback)
}

export function quitEvent(callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'quitEvent' })
  if (callback) socket.once('ack', callback)
}

export function removePlayer(playerId: string, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'removePlayer', payload: { playerId } })
  if (callback) socket.once('ack', callback)
}

export function movePlayerToTable(playerId: string, toTableNum: number, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'movePlayerToTable', payload: { playerId, toTableNum } })
  if (callback) socket.once('ack', callback)
}

export function undoPlayerBet(playerId: string, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'undoPlayerBet', payload: { playerId } })
  if (callback) socket.once('ack', callback)
}

export function replacePlayerGuess(playerId: string, answer: number, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'replacePlayerGuess', payload: { playerId, answer } })
  if (callback) socket.once('ack', callback)
}

export function excusePlayerGuess(playerId: string, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'excusePlayerGuess', payload: { playerId } })
  if (callback) socket.once('ack', callback)
}

export function handSeatToPhone(playerId: string, waitingPlayerId: string, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'handSeatToPhone', payload: { playerId, waitingPlayerId } })
  if (callback) socket.once('ack', callback)
}

export function setVenueHold(held: boolean, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'setVenueHold', payload: { held } })
  if (callback) socket.once('ack', callback)
}

/** Ask for a flag change. It applies when the next hand starts, except re-deal, which applies immediately. */
export function setFeatureFlag(id: string, on: boolean, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'setFeatureFlag', payload: { id, on } })
  if (callback) socket.once('ack', callback)
}

/** Safe mode turns every flag off at the next hand. Turning it off restores the requested flags. */
export function setFeatureSafeMode(on: boolean, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'setFeatureSafeMode', payload: { on } })
  if (callback) socket.once('ack', callback)
}

/** Take the re-deal off the public screens. The draw result, if already seated, stays. */
export function skipReDeal(callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'skipReDeal' })
  if (callback) socket.once('ack', callback)
}

export function setVenueShuffleEvery(every: number, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'setVenueShuffleEvery', payload: { every } })
  if (callback) socket.once('ack', callback)
}

export function setVenueSkipNextShuffle(skip: boolean, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'setVenueSkipNextShuffle', payload: { skip } })
  if (callback) socket.once('ack', callback)
}

export function shuffleTablesNow(callback?: (ack: ServerAck) => void) {
  if (!socket) return
  socket.emit('action', { type: 'shuffleTablesNow' })
  if (callback) socket.once('ack', callback)
}

/** Host-only: add CPU seats tracked as `vp:*` player ids (server autopilots betting and answers). */
export function addVirtualPlayers(count = 2) {
  if (!socket) return
  socket.emit('action', { type: 'addVirtualPlayers', payload: { count } })
}

export function clearVirtualPlayers() {
  if (!socket) return
  socket.emit('action', { type: 'clearVirtualPlayers' })
}

/** Host-only: fast-forward every CPU-only table to showdown (rehearsal preview). */
export function rehearsalSkipToShowdown() {
  if (!socket) return
  socket.emit('action', { type: 'rehearsalSkipToShowdown' })
}

/** Host-only (lobby): seed tables 1…N with 5–8 CPUs each for full-venue rehearsal. */
export function seedRehearsalVenue(tableCount: number = VENUE_NUMBERED_TABLE_MAX) {
  if (!socket) return
  const n = Math.max(
    1,
    Math.min(
      VENUE_NUMBERED_TABLE_MAX,
      Math.floor(Number.isFinite(tableCount) ? tableCount : VENUE_NUMBERED_TABLE_MAX)
    )
  )
  socket.emit('action', { type: 'seedRehearsalVenue', payload: { tableCount: n } })
}

/** Host-only (lobby): seed N CPU tables and jump straight to the venue-wall winner overlay. */
export function rehearsalPreviewWinnerScreen(tableCount: number = VENUE_NUMBERED_TABLE_MAX) {
  if (!socket) return
  const n = Math.max(
    1,
    Math.min(
      VENUE_NUMBERED_TABLE_MAX,
      Math.floor(Number.isFinite(tableCount) ? tableCount : VENUE_NUMBERED_TABLE_MAX)
    )
  )
  socket.emit('action', { type: 'rehearsalPreviewWinnerScreen', payload: { tableCount: n } })
}

/** Host-only: where TVs should point (venue wall vs single felt). */
export function displaySetLayout(layout: DisplayLayoutPayload) {
  const next = normalizeDisplayLayoutPayload(layout)
  if (socket) {
    socket.emit('action', { type: 'displaySetLayout', payload: next })
  }
  postDisplayLayoutLocal(next)
}

/** Display: apply host layout changes relayed locally (demo / no server). Cleanup on unsubscribe. */
export function subscribeDisplayLayoutLocal(
  callback: (layout: DisplayLayoutPayload) => void
): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {}
  let ch: BroadcastChannel
  try {
    ch = new BroadcastChannel(DISPLAY_LAYOUT_LOCAL_BROADCAST_CHANNEL)
  } catch {
    return () => {}
  }
  const onMessage = (ev: MessageEvent) => {
    if (!isDisplayLayoutPayloadLocal(ev.data)) return
    callback(ev.data)
  }
  ch.addEventListener('message', onMessage)
  return () => {
    ch.removeEventListener('message', onMessage)
    ch.close()
  }
}

export function onHostDisplays(callback: (payload: HostDisplayRoster) => void) {
  return subscribeSocket('hostDisplays', callback)
}

export function onDisplayReleased(callback: () => void) {
  return subscribeSocket('displayReleased', callback)
}

export function onDisplayVenueAssigned(callback: (payload: { venueCode: string }) => void) {
  return subscribeSocket('displayVenueAssigned', callback)
}

/** Host-only: public screens already on this room follow the new code. */
export function moveDisplaysToRoom(roomCode: string) {
  if (!socket) return
  const code = roomCode.trim().toUpperCase()
  if (!code) return
  socket.emit('action', { type: 'moveDisplaysToRoom', payload: { roomCode: code } })
}

/** Host-only: send one attached TV back to the pairing screen. */
export function releaseDisplay(socketId: string) {
  if (!socket) return
  const id = socketId.trim()
  if (!id) return
  socket.emit('action', { type: 'releaseDisplay', payload: { socketId: id } })
}

/** Host-only: attach a pairing TV (shows on /display pairing screen) to this venue. Code is 4 characters. */
export function pairDisplayWithHost(code: string, callback?: (ack: ServerAck) => void) {
  if (!socket) return
  const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)
  socket.emit('action', { type: 'pairDisplayWithHost', payload: { code: normalized } })
  if (callback) socket.once('ack', callback)
}
