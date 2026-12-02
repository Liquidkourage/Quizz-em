import type { Socket } from 'socket.io'
import { mayLockGuess, type GameState, type Question } from '@qhe/core'
import { releasePhonesOnHardReset } from '../venue-hard-reset'
import * as g from '../game-ops'
import { denyUnlessOwnSeat } from '../own-seat'

function refuseFinishedTournament(socket: Socket, code: string): boolean {
  const winner = g.venueEndgameWinnerName(code)
  if (winner == null) return false
  socket.emit('toast', 'The tournament is over.')
  return true
}

export async function handleShowAction(
  socket: Socket,
  type: string,
  payload: any,
  sessionKey: string,
  gameStateIn: GameState,
): Promise<GameState | null> {
  let gameState = gameStateIn
  const holdBlocksShow = new Set([
    'startGame',
    'setQuestion',
    'nextQuestionFromSetlist',
    'dealInitialCards',
    'dealCommunityCards',
    'startAnswering',
    'revealAnswer',
    'endRound',
    'submitAnswer',
    'nudgeActingPlayers',
    'adminAdvanceTurn',
    'adminAdvanceTurnVenue',
    'rehearsalSkipToShowdown',
  ])
  if (holdBlocksShow.has(type) && g.isVenueHeld(gameState.code)) {
    const message = 'The room is on hold. Resume to continue.'
    socket.emit('toast', message)
    if (type === 'submitAnswer') socket.emit('ack', { ok: false, message })
    return gameState
  }
  switch (type) {

        case 'startGame': {
          if (!g.assertVenueHost(socket, gameState)) break
          const vnStart = g.normalizeVenueCode(gameState.code)
          const rowsStart = g.venuePlayableSnapshots(vnStart)
          if (rowsStart.length === 0) {
            socket.emit('toast', 'No playable tables yet — assign from lobby first.')
            break
          }
          const sig0 = g.phaseStrictSignature(rowsStart[0]!.gs)
          let startMisaligned = false
          for (let i = 1; i < rowsStart.length; i++) {
            if (g.phaseStrictSignature(rowsStart[i]!.gs) !== sig0) {
              g.toastVenueMisaligned(socket, rowsStart)
              startMisaligned = true
              break
            }
          }
          if (startMisaligned) break

          const sample = rowsStart[0]!.gs
          const allHaveQuestion = rowsStart.every((r) => r.gs.round.question != null)
          if (!allHaveQuestion) {
            socket.emit('toast', 'Show the question before dealing cards.')
            break
          }
          if (sample.phase !== 'question') {
            socket.emit(
              'toast',
              `Show the question before dealing cards (tables are ${g.humanReadableStrictState(sample)}).`,
            )
            break
          }
          g.clearVenueWageringOrchestrationState(gameState.code)
          const dealt = g.autoDealHoleCardsOnVenue(gameState.code)
          const opened = g.openBettingAfterQuestionOnVenue(gameState.code)
          socket.emit(
            'toast',
            opened
              ? 'Hole cards dealt — wagering round 1 open (all tables).'
              : dealt
                ? 'Hole cards dealt. Wagering did not open — check every table.'
                : 'Cards are already dealt.',
          )
          g.markVenueShowStarted(gameState.code)
          gameState = g.rooms.get(sessionKey)!
          break
        }

        case 'setQuestion': {
          if (!g.assertVenueHost(socket, gameState)) break
          if (refuseFinishedTournament(socket, gameState.code)) break
          const lockQ = g.requireVenueLockstepTables(
            socket,
            gameState.code,
            (gs) => gs.phase === 'lobby' || gs.phase === 'question',
            'stay together in lobby or deal setup before changing the question'
          )
          if (!lockQ) break
          const scoresBlock = g.venueScoresCue(g.normalizeVenueCode(gameState.code))
          if (scoresBlock.blocked && scoresBlock.hint) {
            socket.emit('toast', scoresBlock.hint)
            break
          }
          const lib = await g.ensureVenueLibrary(gameState.code)
          const bank = lib.questions
          const questionIdRaw = payload?.questionId
          const questionId = typeof questionIdRaw === 'string' ? questionIdRaw.trim() : ''
          let picked: Question | undefined
          if (questionId.length > 0) {
            picked = bank.find((q) => q.id === questionId)
            if (!picked) {
              socket.emit('toast', 'That question is not in your bank.')
              break
            }
          } else {
            picked = g.pickRandomQuestion(bank)
            if (!picked) {
              socket.emit('toast', 'Question bank is empty — add questions or restore the starter pack.')
              break
            }
          }
          const bettingOpened = g.applyQuestionToAllPlayable(gameState.code, picked)
          await g.emitHostLibrary(gameState.code)
          const afterQuestion = g.venuePlayableSnapshots(gameState.code)
          const holesReady =
            afterQuestion.length > 0 && afterQuestion.every((r) => g.playersHaveHoleCards(r.gs))
          socket.emit(
            'toast',
            bettingOpened
              ? 'Question revealed — wagering round 1 open (all tables).'
              : holesReady
                ? 'Question synced — wagering did not open. Deal again if the tables are still in setup.'
                : 'Question is on the tables. Deal cards when you’re ready.',
          )
          gameState = g.rooms.get(sessionKey)!
          break
        }

        case 'nextQuestionFromSetlist': {
          if (!g.assertVenueHost(socket, gameState)) break
          if (refuseFinishedTournament(socket, gameState.code)) break
          const lockSl = g.requireVenueLockstepTables(
            socket,
            gameState.code,
            (gs) => gs.phase === 'lobby' || gs.phase === 'question',
            'stay together in lobby or deal setup before the next setlist cue'
          )
          if (!lockSl) break
          const scoresBlockSl = g.venueScoresCue(g.normalizeVenueCode(gameState.code))
          if (scoresBlockSl.blocked && scoresBlockSl.hint) {
            socket.emit('toast', scoresBlockSl.hint)
            break
          }
          const venue = g.normalizeVenueCode(gameState.code)
          const lib = await g.ensureVenueLibrary(gameState.code)
          let ph = g.activePlayheadForLibrary(venue, lib)
          if (!ph.setlistId) {
            socket.emit('toast', 'Select a setlist for this game first.')
            break
          }
          const sl = lib.setlists.find((s) => s.id === ph.setlistId)
          if (!sl) {
            socket.emit('toast', 'Active setlist was removed — pick another.')
            g.rememberPlayhead(venue, { setlistId: null, nextIndex: 0 })
            await g.emitHostLibrary(venue)
            break
          }
          let dispatched = false
          while (ph.nextIndex < sl.questionIds.length) {
            const qid = sl.questionIds[ph.nextIndex]
            const pos = ph.nextIndex + 1
            ph = { ...ph, nextIndex: ph.nextIndex + 1 }
            g.rememberPlayhead(venue, ph)
            const qFound = lib.questions.find((q) => q.id === qid)
            if (qFound) {
              const bettingOpened = g.applyQuestionToAllPlayable(gameState.code, qFound)
              await g.emitHostLibrary(gameState.code)
              socket.emit(
                'toast',
                bettingOpened
                  ? `Setlist “${sl.name}”: question ${pos} of ${sl.questionIds.length} — wagering round 1 open.`
                  : `Setlist “${sl.name}”: question ${pos} of ${sl.questionIds.length} is on the tables. Deal cards when you’re ready.`,
              )
              gameState = g.rooms.get(sessionKey)!
              dispatched = true
              break
            }
          }
          if (!dispatched && ph.nextIndex >= sl.questionIds.length) {
            await g.emitHostLibrary(venue)
            socket.emit(
              'toast',
              `End of setlist “${sl.name}” (or remaining ids missing from bank). Pick another rundown or free play.`
            )
          }
          break
        }

        case 'dealInitialCards': {
          if (!g.assertVenueHost(socket, gameState)) break
          const lockDeal = g.requireVenueLockstepTables(
            socket,
            gameState.code,
            (gs) => gs.phase === 'question',
            'wait in deal setup before hole cards or opening wagering',
          )
          if (!lockDeal) break
          const vn = g.normalizeVenueCode(gameState.code)
          const rows = g.venuePlayableSnapshots(vn)
          const allHaveQuestion = rows.every((r) => r.gs.round.question != null)
          if (!allHaveQuestion) {
            socket.emit('toast', 'Show the question before dealing cards.')
            break
          }
          const allHaveHoles = rows.every((r) => g.playersHaveHoleCards(r.gs))
          if (allHaveQuestion && allHaveHoles) {
            if (!g.openBettingAfterQuestionOnVenue(gameState.code)) {
              socket.emit('toast', 'Could not open wagering — check every table has hole cards and a question.')
            }
          } else if (!allHaveHoles) {
            if (g.autoDealHoleCardsOnVenue(gameState.code)) {
              if (!(allHaveQuestion && g.openBettingAfterQuestionOnVenue(gameState.code))) {
                socket.emit('toast', 'Hole cards dealt — show the question again if wagering did not open.')
              }
            } else {
              socket.emit('toast', 'Could not deal — every seated table must be in question setup with a question showing.')
            }
          }
          gameState = g.rooms.get(sessionKey)!
          break
        }

        case 'setStreetPlan': {
          if (!g.assertVenueHost(socket, gameState)) break
          const streets = Array.isArray(payload?.streets) ? payload.streets : payload
          if (!g.setVenueStreetPlan(gameState.code, streets)) {
            socket.emit('toast', 'Public cards have to add up to 5.')
            break
          }
          socket.emit('toast', `Betting streets set: ${g.venueStreetPlan(gameState.code).join(', ')} public cards.`)
          gameState = g.rooms.get(sessionKey) ?? gameState
          break
        }

        case 'setVenueHoleDeal': {
          if (!g.assertVenueHost(socket, gameState)) break
          const choice = g.setVenueHoleDeal(gameState.code, payload?.holeDeal ?? payload)
          socket.emit(
            'toast',
            choice === 'auto'
              ? 'Hole cards and betting will open 10 seconds after each question.'
              : 'You will deal the hole cards.',
          )
          gameState = g.rooms.get(sessionKey) ?? gameState
          break
        }

        case 'setVenuePace': {
          if (!g.assertVenueHost(socket, gameState)) break
          const pace = g.setVenuePace(gameState.code, payload?.pace ?? payload)
          socket.emit(
            'toast',
            pace === 'async'
              ? 'Tables will move on their own after the question starts. They still wait together for the answer.'
              : 'Tables will wait for each other again.',
          )
          gameState = g.rooms.get(sessionKey) ?? gameState
          break
        }

        case 'dealCommunityCards': {
          if (!g.assertVenueHost(socket, gameState)) break
          if (g.venuePace(gameState.code) === 'async') {
            g.setVenuePace(gameState.code, 'async')
            gameState = g.rooms.get(sessionKey)!
            break
          }
          const lockBoard = g.requireAllSeatedTablesSatisfy(
            socket,
            gameState.code,
            (gs) => gs.phase === 'betting' && g.feltHasNextStreet(gs),
            'finish the current street before dealing the next public cards',
          )
          if (!lockBoard) break
          if (lockBoard.some((r) => r.gs.round.isBettingOpen !== false)) {
            socket.emit('toast', 'A player is still betting. Finish that round before revealing the board.')
            break
          }
          const vnBoard = g.normalizeVenueCode(gameState.code)
          if (g.dealCommunityBoardForVenue(vnBoard)) {
            g.emitDisplayVenueSnapshotNow(vnBoard)
          } else {
            socket.emit('toast', 'Board failed to deal — reload from host if this persists.')
          }
          gameState = g.rooms.get(sessionKey)!
          break
        }

        case 'startAnswering': {
          if (!g.assertVenueHost(socket, gameState)) break
          if (g.venuePace(gameState.code) === 'async') {
            g.setVenuePace(gameState.code, 'async')
            gameState = g.rooms.get(sessionKey)!
            break
          }
          const lockAns = g.requireVenueLockstepTables(
            socket,
            gameState.code,
            (gs) =>
              gs.phase === 'betting' &&
              gs.round.isBettingOpen === false &&
              !g.feltHasNextStreet(gs) &&
              (gs.round.communityCards?.length ?? 0) >= 5,
            'finish the last betting street with all 5 public cards out before trivia answers open',
          )
          if (!lockAns) break
          const vn = g.normalizeVenueCode(gameState.code)
          g.clearVenueWageringOrchestrationState(vn)
          const durationSec = g.resolveAnswerWindowSecondsForStart(vn, payload)
          const durationMs = durationSec * 1000
          const deadlineMs2 = Date.now() + durationMs
          g.beginAnswerWindow(vn, deadlineMs2)
          for (const { tk } of lockAns) {
            let gs = g.rooms.get(tk)!
            gs = {
              ...gs,
              phase: 'answering',
              round: { ...gs.round, answerDeadline: deadlineMs2 }
            }
            gs = g.playVirtualPlayers(tk, gs)
            g.rooms.set(tk, gs)
            g.emitVenueTableState(tk, gs, { skipOrchestration: true })
          }
          g.closeGuessingIfReady(vn)
          gameState = g.rooms.get(sessionKey)!
          break
        }

        case 'setVenueAnswerWindow': {
          if (!g.assertVenueHost(socket, gameState)) break
          const vn = g.normalizeVenueCode(gameState.code)
          const raw = Number((payload as { seconds?: unknown })?.seconds)
          if (!Number.isFinite(raw)) {
            socket.emit(
              'toast',
              `Set answer window to a number between ${g.ANSWER_WINDOW_MIN_SEC} and ${g.ANSWER_WINDOW_MAX_SEC} seconds.`,
            )
            break
          }
          const sec = g.setVenueAnswerWindowSecondsPersist(vn, raw)
          await g.emitHostLibrary(vn)
          socket.emit(
            'toast',
            `Default trivia answer window for ${vn} is now ${sec}s (${g.ANSWER_WINDOW_MIN_SEC}–${g.ANSWER_WINDOW_MAX_SEC}).`,
          )
          gameState = g.rooms.get(sessionKey)!
          break
        }

        case 'submitAnswer': {
          const submitAnswerAction = payload as g.SubmitAnswerAction
          if (denyUnlessOwnSeat(socket, submitAnswerAction.playerId)) break
          const answeringSeat = gameState.players.find((player) => player.id === submitAnswerAction.playerId)
          const accepting = mayLockGuess(gameState, answeringSeat)
          if (!accepting) {
            socket.emit('toast', 'Not accepting answers right now.')
            socket.emit('ack', { ok: false, message: 'Not accepting answers right now.' })
            break
          }
          // The guide and a full set of guesses close the window, then the answer reveals itself.
          if (
            !g.isSubmittedAnswerComposableFromDeal(
              gameState,
              submitAnswerAction.playerId,
              submitAnswerAction.answer
            )
          ) {
            socket.emit(
              'toast',
              'That number cannot be built from your two hole cards and the five board cards (exactly five digit picks, optional decimal).'
            )
            socket.emit('ack', {
              ok: false,
              message: 'Answer is not constructible from the dealt digit cards.',
            })
            break
          }
          gameState = g.submitAnswer(
            gameState,
            submitAnswerAction.playerId,
            submitAnswerAction.answer,
            submitAnswerAction.composition
          )
          socket.emit('ack', { ok: true, message: 'Answer recorded.' })
          break
        }
          
        case 'alignTablesToRoom': {
          if (!g.assertVenueHost(socket, gameState)) break
          const vnAlign = g.normalizeVenueCode(gameState.code)
          const aligned = g.alignOutlierTablesInRooms(vnAlign)
          if (!aligned.ok) {
            socket.emit('toast', aligned.toast)
            break
          }
          const wanted = new Set(aligned.tables)
          for (const row of g.venuePlayableSnapshots(vnAlign)) {
            if (!wanted.has(row.n)) continue
            g.emitVenueTableState(row.tk, row.gs, { skipOrchestration: true })
          }
          g.emitDisplayVenueSnapshotNow(vnAlign)
          if (aligned.tables.length === 0) socket.emit('toast', 'Tables already match.')
          gameState = g.rooms.get(sessionKey)!
          break
        }

        case 'setTablePhase': {
          if (!g.assertVenueHost(socket, gameState)) break
          const tableNum = Number(payload?.tableNum)
          const signature = typeof payload?.signature === 'string' ? payload.signature : ''
          const vnSet = g.normalizeVenueCode(gameState.code)
          const set = g.setOneTablePhase(vnSet, tableNum, signature)
          if (!set.ok) {
            socket.emit('toast', set.toast)
            break
          }
          const row = g.venuePlayableSnapshots(vnSet).find((r) => r.n === set.tableNum)
          if (row) g.emitVenueTableState(row.tk, row.gs, { skipOrchestration: true })
          g.emitDisplayVenueSnapshotNow(vnSet)
          gameState = g.rooms.get(sessionKey)!
          break
        }

        case 'revealAnswer': {
          if (!g.assertVenueHost(socket, gameState)) break
          const vnRev = g.normalizeVenueCode(gameState.code)
          if (!g.revealVenueAnswersTogether(socket, vnRev)) break
          g.scheduleVenueRevealToShowdown(vnRev)
          gameState = g.rooms.get(sessionKey)!
          break
        }

        case 'endRound': {
          if (!g.assertVenueHost(socket, gameState)) break
          const winnerScreens = g.venueWinnerScreensBlockPayout(gameState.code)
          if (winnerScreens) {
            socket.emit('toast', winnerScreens)
            break
          }
          const lockEnd = g.requireVenueLockstepTables(
            socket,
            gameState.code,
            (gs) => gs.phase === 'showdown' || gs.phase === 'reveal',
            'bring every felt to reveal/showdown before paying / resetting the wave',
          )
          if (!lockEnd) break
          g.clearVenueWageringOrchestrationState(gameState.code)
          g.clearVenueRevealBeatTimer(gameState.code)
          g.clearVenueWinnerScreens(gameState.code)
          const vnEnd = g.normalizeVenueCode(gameState.code)
          const handResultRows: { tableNum: number; before: GameState; after: GameState }[] = []
          for (const { tk, n } of lockEnd) {
            const gs = g.rooms.get(tk)
            if (!gs) continue
            handResultRows.push({ tableNum: n, before: gs, after: g.endRound(gs) })
          }
          const handBusts = g.recordVenueHostHandResults(vnEnd, handResultRows)
          g.setVenueLastHandDisplay(vnEnd, handBusts)
          for (let i = 0; i < handResultRows.length; i++) {
            const tk = lockEnd[i]!.tk
            g.rooms.set(tk, handResultRows[i]!.after)
            g.emitVenueTableState(tk, handResultRows[i]!.after, { skipWall: true, skipOrchestration: true })
          }
          const levelMsg = g.recordVenueHandCompleted(vnEnd)
          g.syncVenueBlindsToAllSessions(vnEnd)
          await g.emitHostLibrary(vnEnd)
          const shuffleTick = g.recordVenueShuffleHandCompleted(vnEnd)
          const condenseResult = g.runVenueCondenseAfterRound(vnEnd, gameState.hostId, false, {
            skipWall: true,
          })
          g.attachVenueLastHandSeating(vnEnd, g.venueSeatingAnnouncementFromResult(condenseResult))
          g.runVenueReDealIfDue(vnEnd, shuffleTick.handsCompletedAtVenue)
          g.emitDisplayVenueSnapshotNow(vnEnd)
          for (const msg of condenseResult.hostToasts) socket.emit('toast', msg)
          if (levelMsg) socket.emit('toast', levelMsg)
          gameState = g.rooms.get(sessionKey)!
          break
        }

        case 'newGame': {
          if (!g.assertVenueHost(socket, gameState)) break
          const vn = g.normalizeVenueCode(gameState.code)
          g.clearVenueHold(vn)
          g.clearVenueWageringOrchestrationState(vn)
          g.clearVenueRevealBeatTimer(vn)
          g.clearVenueWinnerScreens(vn)
          g.clearVenueScoresWatch(vn)
          const hostIdSnap = gameState.hostId
          const lobbyKey = g.tableSessionKey(vn, g.LOBBY_TABLE_ID)
          const droppedPlayerIds: string[] = []
          for (const tk of g.allVenueSessionKeys(vn)) {
            const seated = g.rooms.get(tk)
            if (!seated) continue
            for (const p of seated.players) droppedPlayerIds.push(p.id)
          }
          releasePhonesOnHardReset({
            playerIds: droppedPlayerIds,
            sessionKeys: g.allVenueSessionKeys(vn),
            playerVenueRoom: g.playerVenueRoom(vn),
            socketForPlayer: (playerId) => g.getSocketForPlayer(playerId),
            emitToRoom: (room, event, payload) => {
              g.io.to(room).emit(event, payload)
            },
          })
          for (const tk of g.allTableSessionsInVenue(vn)) {
            g.rooms.delete(tk)
          }
          const freshLobby = g.applyEffectiveBlindsToGameState(
            {
              ...g.createEmptyGame(vn, hostIdSnap, g.LOBBY_TABLE_ID),
              smallBlind: gameState.smallBlind,
              bigBlind: gameState.bigBlind,
            },
            vn,
            lobbyKey,
          )
          g.rooms.set(lobbyKey, freshLobby)
          const hostSock = g.io.sockets.sockets.get(hostIdSnap)
          if (hostSock) {
            for (const r of [...hostSock.rooms]) {
              if (r === hostSock.id) continue
              if (typeof r === 'string' && r.startsWith(g.venueSessionKeyPrefix(vn))) {
                hostSock.leave(r)
              }
            }
            hostSock.join(lobbyKey)
            ;(hostSock.data as { sessionKey?: string }).sessionKey = lobbyKey
          }
          g.emitVenueTableState(lobbyKey, freshLobby)
          socket.emit('toast', 'New game — numbered tables cleared; lobby reset.')
          g.venueAudienceWelcomeExpired.delete(vn)
          g.venueSeatingChartPinnedUntilMs.delete(vn)
          g.clearVenueHostLog(vn)
          g.clearPlayerSocketsForIds(droppedPlayerIds)
          g.resetVenueShuffleCounter(vn)
          g.rewindVenuePlayhead(vn)
          await g.emitHostLibrary(vn)
          g.emitDisplayVenueSnapshotNow(gameState.code)
          gameState = g.rooms.get(lobbyKey)!
          break
        }

        case 'assignTablesFromLobby': {
          const refuseSeat = (message: string) => {
            socket.emit('toast', message)
            socket.emit('ack', { ok: false, message })
          }
          if (!g.assertVenueHost(socket, gameState)) {
            socket.emit('ack', { ok: false, message: 'Only the host can seat players.' })
            break
          }
          if (!g.isLobbySessionKey(sessionKey)) {
            refuseSeat('Run “Assign” from the lobby session only (join host as table LOBBY).')
            break
          }
          if (gameState.phase !== 'lobby') {
            refuseSeat('Assign only while still in lobby phase.')
            break
          }
          const lobbyKey = sessionKey
          const lobbyGs = g.rooms.get(lobbyKey)!
          const roster = [...lobbyGs.players]
          if (roster.length === 0) {
            refuseSeat('No players in the lobby.')
            break
          }
          const hostIdSnap = lobbyGs.hostId
          const N = roster.length
          const seatPlan = payload as
            | {
                tableCount?: number
                assignments?: { playerId?: string; tableNum?: number }[]
              }
            | undefined
          const requestedCount = Number(seatPlan?.tableCount)
          const pins = Array.isArray(seatPlan?.assignments)
            ? seatPlan.assignments
                .map((row) => ({
                  playerId: typeof row?.playerId === 'string' ? row.playerId : '',
                  tableNum: Number(row?.tableNum),
                }))
                .filter((row) => row.playerId.length > 0 && Number.isFinite(row.tableNum))
            : []
          const hostChoseSeating = Number.isFinite(requestedCount) || pins.length > 0

          let groups: typeof roster[]
          let tableCount: number
          if (!hostChoseSeating) {
            tableCount = g.computeOptimalTableCount(
              N,
              g.VENUE_CONDENSE_MAX_SEATS,
              g.VENUE_CONDENSE_MIN_SEATS,
            )
            tableCount = Math.min(tableCount, g.VENUE_NUMBERED_TABLE_MAX)
            const sizes = g.splitIntoTableSizes(N, tableCount)
            const shuffled = g.shuffle(roster)
            groups = []
            let offset = 0
            for (const size of sizes) {
              groups.push(shuffled.slice(offset, offset + size))
              offset += size
            }
          } else {
            tableCount = Number.isFinite(requestedCount)
              ? Math.floor(requestedCount)
              : g.computeOptimalTableCount(
                  N,
                  g.VENUE_CONDENSE_MAX_SEATS,
                  g.VENUE_CONDENSE_MIN_SEATS,
                )
            tableCount = Math.min(Math.max(1, tableCount), g.VENUE_NUMBERED_TABLE_MAX)
            const plan = g.planLobbyTableGroups(
              g.shuffle(roster),
              tableCount,
              pins,
              g.VENUE_CONDENSE_MAX_SEATS,
            )
            if (!plan.ok) {
              refuseSeat(plan.message)
              break
            }
            groups = plan.groups
            tableCount = groups.length
          }

          const sizes = groups.map((slice) => slice.length)
          for (let ti = 0; ti < groups.length; ti++) {
            const slice = groups[ti]!
            const tid = String(ti + 1)
            const tk = g.tableSessionKey(lobbyGs.code, tid)
            let gsNew = g.applyEffectiveBlindsToGameState(
              {
                ...g.createEmptyGame(lobbyGs.code, hostIdSnap, tid),
                smallBlind: lobbyGs.smallBlind,
                bigBlind: lobbyGs.bigBlind,
                players: slice,
              },
              lobbyGs.code,
              tk,
            )
            /** Humans expect lobby after assign until the host starts play — VP auto-run skips unless the table is CPU-only. */
            if (g.tableIsCpuOnly(gsNew)) {
              gsNew = g.runVirtualPlayerSimulation(gsNew)
            }
            g.rooms.set(tk, gsNew)
            for (const p of slice) {
              if (p.id.startsWith('vp:')) continue
              const sock = g.getSocketForPlayer(p.id)
              if (sock) {
                sock.leave(lobbyKey)
                sock.join(tk)
                ;(sock.data as { sessionKey?: string }).sessionKey = tk
                sock.emit('seated', { tableId: tid })
              }
            }
            g.emitVenueTableState(tk, gsNew)
          }

          const emptyLobby = g.applyEffectiveBlindsToGameState(
            {
              ...g.createEmptyGame(g.normalizeVenueCode(lobbyGs.code), hostIdSnap, g.LOBBY_TABLE_ID),
              smallBlind: lobbyGs.smallBlind,
              bigBlind: lobbyGs.bigBlind,
            },
            g.normalizeVenueCode(lobbyGs.code),
            lobbyKey,
          )
          g.rooms.set(lobbyKey, emptyLobby)
          g.emitStateToSession(lobbyKey, emptyLobby)

          const t1Key = g.tableSessionKey(lobbyGs.code, '1')
          const hostSock = g.io.sockets.sockets.get(hostIdSnap)
          if (hostSock) {
            hostSock.leave(lobbyKey)
            hostSock.join(t1Key)
            ;(hostSock.data as { sessionKey?: string }).sessionKey = t1Key
            g.bindSocketAsVenueHost(hostSock, lobbyGs.code)
            hostSock.emit('hostBoundTable', { tableId: '1' })
            const seatedHostView = g.rooms.get(t1Key)
            if (seatedHostView) {
              g.emitStateToSocket(hostSock, seatedHostView, {
                serverNowMs: Date.now(),
                playerOnline: g.buildPlayerOnlineMap(seatedHostView),
                turnDeadlineMs: g.syncHumanTurnDeadline(t1Key, seatedHostView),
              })
            }
          }

          const placedByHost = pins.filter((pin) => roster.some((player) => player.id === pin.playerId)).length
          const seatMessage = hostChoseSeating
            ? `Seated ${N} players across ${tableCount} tables (${sizes.join(', ')})${
                placedByHost > 0 ? `, ${placedByHost} placed by you` : ''
              }. You are now on table 1.`
            : `Seated ${N} players randomly across ${tableCount} tables (${sizes.join(', ')}). You are now on table 1.`
          socket.emit('toast', seatMessage)
          socket.emit('ack', { ok: true, message: seatMessage })
          g.markVenueShowStarted(lobbyGs.code)
          g.venueSeatingChartPinnedUntilMs.set(
            g.normalizeVenueCode(lobbyGs.code),
            Date.now() + g.SEATING_CHART_MIN_VISIBLE_MS,
          )
          g.emitDisplayVenueSnapshotNow(lobbyGs.code)
          gameState = g.rooms.get(t1Key)!
          break
        }

        case 'quitEvent': {
          const playerId = g.playerIdForSocket(socket.id)
          if (!playerId) {
            socket.emit('toast', 'You are not in this event.')
            socket.emit('ack', { ok: false, message: 'You are not in this event.' })
            break
          }
          const left = g.releaseSeatedPlayer(gameState.code, playerId, 'quit')
          socket.emit('toast', left.message)
          socket.emit('ack', { ok: left.ok, message: left.message })
          gameState = g.rooms.get(sessionKey) ?? gameState
          break
        }

        case 'removePlayer': {
          if (!g.assertVenueHost(socket, gameState)) break
          const playerId =
            typeof (payload as { playerId?: unknown })?.playerId === 'string'
              ? (payload as { playerId: string }).playerId
              : ''
          const removed = g.releaseSeatedPlayer(gameState.code, playerId, 'remove')
          socket.emit('toast', removed.message)
          socket.emit('ack', { ok: removed.ok, message: removed.message })
          gameState = g.rooms.get(sessionKey) ?? gameState
          break
        }

        case 'movePlayerToTable': {
          if (!g.assertVenueHost(socket, gameState)) break
          const playerId = typeof (payload as { playerId?: unknown })?.playerId === 'string'
            ? (payload as { playerId: string }).playerId
            : ''
          const toTableNum = Number((payload as { toTableNum?: unknown })?.toTableNum)
          const moved = g.moveSeatedPlayer(gameState.code, playerId, toTableNum)
          socket.emit('toast', moved.message)
          socket.emit('ack', { ok: moved.ok, message: moved.message })
          gameState = g.rooms.get(sessionKey) ?? gameState
          break
        }

        case 'undoPlayerBet': {
          if (!g.assertVenueHost(socket, gameState)) break
          const playerId = typeof (payload as { playerId?: unknown })?.playerId === 'string'
            ? (payload as { playerId: string }).playerId
            : ''
          const undone = g.undoPlayerBet(gameState.code, playerId)
          socket.emit('toast', undone.message)
          socket.emit('ack', { ok: undone.ok, message: undone.message })
          gameState = g.rooms.get(sessionKey) ?? gameState
          break
        }

        case 'replacePlayerGuess': {
          if (!g.assertVenueHost(socket, gameState)) break
          const playerId = typeof (payload as { playerId?: unknown })?.playerId === 'string'
            ? (payload as { playerId: string }).playerId
            : ''
          const answer = Number((payload as { answer?: unknown })?.answer)
          const replaced = g.replacePlayerGuess(gameState.code, playerId, answer)
          socket.emit('toast', replaced.message)
          socket.emit('ack', { ok: replaced.ok, message: replaced.message })
          gameState = g.rooms.get(sessionKey) ?? gameState
          break
        }

        case 'excusePlayerGuess': {
          if (!g.assertVenueHost(socket, gameState)) break
          const playerId = typeof (payload as { playerId?: unknown })?.playerId === 'string'
            ? (payload as { playerId: string }).playerId
            : ''
          const excused = g.excusePlayerGuess(gameState.code, playerId)
          socket.emit('toast', excused.message)
          socket.emit('ack', { ok: excused.ok, message: excused.message })
          gameState = g.rooms.get(sessionKey) ?? gameState
          break
        }

        case 'handSeatToPhone': {
          if (!g.assertVenueHost(socket, gameState)) break
          const playerId = typeof (payload as { playerId?: unknown })?.playerId === 'string'
            ? (payload as { playerId: string }).playerId
            : ''
          const waitingPlayerId = typeof (payload as { waitingPlayerId?: unknown })?.waitingPlayerId === 'string'
            ? (payload as { waitingPlayerId: string }).waitingPlayerId
            : ''
          const handed = g.handSeatToPhone(gameState.code, playerId, waitingPlayerId)
          socket.emit('toast', handed.message)
          socket.emit('ack', { ok: handed.ok, message: handed.message })
          gameState = g.rooms.get(sessionKey) ?? gameState
          break
        }

        case 'setVenueHold': {
          if (!g.assertVenueHost(socket, gameState)) break
          const held = (payload as { held?: unknown })?.held === true
          const nowHeld = g.setVenueRoomHold(gameState.code, held)
          const message = nowHeld ? 'Room on hold. Phones and TVs are waiting.' : 'Room resumed.'
          socket.emit('toast', message)
          socket.emit('ack', { ok: true, message })
          break
        }

        case 'setFeatureFlag': {
          if (!g.assertVenueHost(socket, gameState)) break
          const { id, on } = (payload ?? {}) as { id?: unknown; on?: unknown }
          const ok = typeof id === 'string' && g.setFeatureFlagAndBroadcast(gameState.code, id, on === true)
          socket.emit('ack', ok ? { ok: true, message: 'Saved. It applies when the next hand starts.' } : { ok: false, message: 'Unknown flag.' })
          break
        }

        case 'setFeatureSafeMode': {
          if (!g.assertVenueHost(socket, gameState)) break
          const on = (payload as { on?: unknown })?.on === true
          g.setFeatureSafeModeAndBroadcast(gameState.code, on)
          socket.emit('ack', {
            ok: true,
            message: on ? 'Safe mode on. Every flag turns off when the next hand starts.' : 'Safe mode off. Flags return at the next hand.',
          })
          break
        }

        case 'skipReDeal': {
          if (!g.assertVenueHost(socket, gameState)) break
          g.dismissVenueReDeal(gameState.code)
          socket.emit('ack', { ok: true, message: 'The re-deal left the screens.' })
          break
        }

        case 'setVenueShuffleEvery': {
          if (!g.assertVenueHost(socket, gameState)) break
          const every = g.setVenueShuffleEveryAndBroadcast(
            gameState.code,
            (payload as { every?: unknown })?.every,
          )
          socket.emit('ack', { ok: true, message: `Tables shuffle every ${every} hands.` })
          break
        }

        case 'setVenueSkipNextShuffle': {
          if (!g.assertVenueHost(socket, gameState)) break
          const skip = (payload as { skip?: unknown })?.skip === true
          g.setVenueSkipNextShuffleAndBroadcast(gameState.code, skip)
          socket.emit('ack', {
            ok: true,
            message: skip
              ? 'Next shuffle skipped. These tables stay through that break.'
              : 'Next shuffle is back on schedule.',
          })
          break
        }

        case 'shuffleTablesNow': {
          if (!g.assertVenueHost(socket, gameState)) break
          const shuffled = g.shuffleVenueTablesNow(gameState.code, gameState.hostId)
          socket.emit('toast', shuffled.message)
          socket.emit('ack', { ok: shuffled.ok, message: shuffled.message })
          gameState = g.rooms.get(sessionKey) ?? gameState
          break
        }

        case 'seedRehearsalVenue': {
          if (!g.assertVenueHost(socket, gameState)) break
          if (!g.isLobbySessionKey(sessionKey)) {
            socket.emit(
              'toast',
              'Run “Seed rehearsal” from the lobby session (join host as table LOBBY).',
            )
            break
          }
          const tableCount = g.normalizeRehearsalTableCount(
            (payload as { tableCount?: number })?.tableCount,
          )
          const seeded = g.seedRehearsalVenueRooms(gameState, tableCount)
          g.moveVenueHostToTableOne(seeded.vn, gameState.hostId, sessionKey)
          g.markVenueShowStarted(seeded.vn)
          g.venueAudienceWelcomeExpired.add(seeded.vn)
          g.emitDisplayVenueSnapshotNow(seeded.vn)
          gameState = g.rooms.get(seeded.t1Key)!
          break
        }

        case 'rehearsalPreviewWinnerScreen': {
          if (!g.assertVenueHost(socket, gameState)) break
          const tableCount = g.normalizeRehearsalTableCount(
            (payload as { tableCount?: number })?.tableCount,
          )
          const seeded = g.seedRehearsalVenueRooms(gameState, tableCount)
          const t1Key = g.moveVenueHostToTableOne(seeded.vn, gameState.hostId, sessionKey)
          const { advanced } = await g.fastForwardVenueRehearsalToShowdown(seeded.vn)
          if (advanced === 0) {
            socket.emit('toast', `Rehearsal: ${seeded.tableCount} table(s) already in showdown.`)
          }
          gameState = g.rooms.get(t1Key)!
          break
        }

        case 'rehearsalSkipToShowdown': {
          if (!g.assertVenueHost(socket, gameState)) break
          const vnSkip = g.normalizeVenueCode(gameState.code)
          const rowsSkip = g.venuePlayableSnapshots(vnSkip)
          if (rowsSkip.length === 0) {
            socket.emit('toast', 'No tables yet — seed rehearsal or assign from lobby first.')
            break
          }
          if (!rowsSkip.every((r) => g.tableIsCpuOnly(r.gs))) {
            socket.emit(
              'toast',
              'Skip to winner screen works in CPU-only rehearsal — run Seed rehearsal first (no human seats).',
            )
            break
          }
          const { advanced, already } = await g.fastForwardVenueRehearsalToShowdown(vnSkip)
          if (advanced === 0) socket.emit('toast', `All ${already} table(s) already in showdown.`)
          gameState = g.rooms.get(sessionKey)!
          break
        }

        case 'addVirtualPlayers': {
          if (!g.assertVenueHost(socket, gameState)) break
          const raw = Number((payload as { count?: number })?.count ?? 2)
          const asked = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 2
          gameState = g.spawnVirtualPlayers(gameState, asked)
          break
        }

        case 'clearVirtualPlayers': {
          if (!g.assertVenueHost(socket, gameState)) break
          const cleared = g.liveVirtualCount(gameState)
          gameState = g.removeAllVirtualPlayers(gameState)
          if (cleared === 0) socket.emit('toast', 'No virtual seats to remove.')
          break
        }

    default:
      return null
  }
  return gameState
}
