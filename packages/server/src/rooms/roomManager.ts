import {
  applyDecision,
  createGame,
  EngineValidationError,
  FACTION_REACH,
  getLegalInputs,
  projectState,
  redactEvent,
  type FactionId,
  type GameState,
  type PlayerId,
} from '@root/engine';
import {
  ClientMessageSchema,
  type ClientMessage,
  type LobbyPlayer,
  type RejectCode,
  type ServerMessage,
  type TimerState,
} from '@root/shared';
import { verifySessionToken } from '../auth/tokens.js';
import {
  PersistenceError,
  type GamePersistence,
  type GameRecord,
} from '../repositories/persistence.js';

export interface ClientSocket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

interface SocketConnection {
  socket: ClientSocket;
  cookieToken: string | null;
  authenticated: boolean;
  userId: string | null;
  username: string | null;
  role: 'PLAYER' | 'SPECTATOR';
  playerId: PlayerId | null;
  seatIndex: number | null;
  isHost: boolean;
}

interface RoomRuntime {
  mutex: Promise<void>;
  connections: Set<SocketConnection>;
  timerHandle: ReturnType<typeof setTimeout> | null;
  timerDeadlineAt: string | null;
  timerActorId: PlayerId | null;
}

export class RoomManager {
  private readonly rooms = new Map<string, RoomRuntime>();

  constructor(
    private readonly persistence: GamePersistence,
    private readonly authSecret: string,
  ) {}

  private getOrCreateRoom(gameId: string): RoomRuntime {
    let room = this.rooms.get(gameId);
    if (!room) {
      room = {
        mutex: Promise.resolve(),
        connections: new Set(),
        timerHandle: null,
        timerDeadlineAt: null,
        timerActorId: null,
      };
      this.rooms.set(gameId, room);
    }
    return room;
  }

  private enqueue<T>(gameId: string, fn: () => Promise<T>): Promise<T> {
    const room = this.getOrCreateRoom(gameId);
    const next = room.mutex.then(fn, fn);
    room.mutex = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  onConnect(gameId: string, socket: ClientSocket, cookieToken: string | null): void {
    const room = this.getOrCreateRoom(gameId);
    room.connections.add({
      socket,
      cookieToken,
      authenticated: false,
      userId: null,
      username: null,
      role: 'SPECTATOR',
      playerId: null,
      seatIndex: null,
      isHost: false,
    });
  }

  async onDisconnect(gameId: string, socket: ClientSocket): Promise<void> {
    const room = this.rooms.get(gameId);
    if (!room) return;
    for (const conn of room.connections) {
      if (conn.socket === socket) {
        room.connections.delete(conn);
        break;
      }
    }
    if (room.connections.size > 0) {
      await this.broadcastPresence(gameId);
      const game = await this.persistence.getGameRecord(gameId);
      if (game?.status === 'LOBBY') {
        await this.broadcastLobby(game);
      }
    }
  }

  async onMessage(gameId: string, socket: ClientSocket, rawData: string): Promise<void> {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawData);
    } catch {
      this.send(socket, {
        type: 'ACTION_REJECTED',
        requestId: 'parse',
        code: 'INVALID_PAYLOAD',
        message: 'JSON inválido.',
        currentSeq: 0,
      });
      return;
    }

    const parsed = ClientMessageSchema.safeParse(parsedJson);
    if (!parsed.success) {
      this.send(socket, {
        type: 'ACTION_REJECTED',
        requestId: 'schema',
        code: 'INVALID_PAYLOAD',
        message: parsed.error.issues[0]?.message ?? 'Mensaje inválido.',
        currentSeq: 0,
      });
      return;
    }

    const msg = parsed.data;
    if (msg.type === 'PING') {
      this.send(socket, { type: 'PONG', ts: msg.ts });
      return;
    }

    await this.enqueue(gameId, () => this.handleRoomMessage(gameId, socket, msg));
  }

  private send(socket: ClientSocket, msg: ServerMessage): void {
    try {
      socket.send(JSON.stringify(msg));
    } catch {
      // ignore closed socket write
    }
  }

  private getConnection(gameId: string, socket: ClientSocket): SocketConnection | null {
    const room = this.rooms.get(gameId);
    if (!room) return null;
    for (const conn of room.connections) {
      if (conn.socket === socket) return conn;
    }
    return null;
  }

  private getPresencePayload(gameId: string): {
    connectedPlayerIds: PlayerId[];
    spectatorCount: number;
  } {
    const room = this.rooms.get(gameId);
    if (!room) return { connectedPlayerIds: [], spectatorCount: 0 };
    const connectedPlayerIds = new Set<PlayerId>();
    let spectatorCount = 0;
    for (const c of room.connections) {
      if (!c.authenticated) continue;
      if (c.role === 'PLAYER' && c.playerId) {
        connectedPlayerIds.add(c.playerId);
      } else if (c.role === 'SPECTATOR') {
        spectatorCount += 1;
      }
    }
    return {
      connectedPlayerIds: [...connectedPlayerIds],
      spectatorCount,
    };
  }

  private async broadcastPresence(gameId: string): Promise<void> {
    const room = this.rooms.get(gameId);
    if (!room) return;
    const payload = this.getPresencePayload(gameId);
    for (const conn of room.connections) {
      if (conn.authenticated) {
        this.send(conn.socket, { type: 'PLAYER_PRESENCE', ...payload });
      }
    }
  }

  private buildTimerState(gameId: string, game: GameRecord): TimerState {
    if (!game.turnTimerSeconds || game.status !== 'IN_PROGRESS') {
      return { deadlineAt: null, remainingSeconds: null, paused: false };
    }
    const room = this.rooms.get(gameId);
    if (!room?.timerDeadlineAt) {
      return {
        deadlineAt: null,
        remainingSeconds: game.turnTimerSeconds,
        paused: false,
      };
    }
    const msLeft = Math.max(0, Date.parse(room.timerDeadlineAt) - Date.now());
    return {
      deadlineAt: room.timerDeadlineAt,
      remainingSeconds: Math.ceil(msLeft / 1000),
      paused: false,
    };
  }

  private refreshTurnTimer(gameId: string, game: GameRecord, state: GameState): void {
    const room = this.getOrCreateRoom(gameId);
    const nextActor = state.pendingDecision?.playerId ?? null;
    if (state.winner || !game.turnTimerSeconds || !nextActor) {
      if (room.timerHandle) clearTimeout(room.timerHandle);
      room.timerHandle = null;
      room.timerDeadlineAt = null;
      room.timerActorId = null;
      return;
    }

    if (room.timerActorId === nextActor && room.timerDeadlineAt) {
      return;
    }

    if (room.timerHandle) clearTimeout(room.timerHandle);
    const ms = game.turnTimerSeconds * 1000;
    const deadlineAt = new Date(Date.now() + ms).toISOString();
    room.timerActorId = nextActor;
    room.timerDeadlineAt = deadlineAt;

    const scheduledSeq = state.meta.seq;
    room.timerHandle = setTimeout(() => {
      void this.enqueue(gameId, async () => {
        const latest = await this.persistence.getGameRecord(gameId);
        if (!latest || latest.status !== 'IN_PROGRESS' || latest.currentSeq !== scheduledSeq) {
          return;
        }
        const timerState = this.buildTimerState(gameId, latest);
        const r = this.rooms.get(gameId);
        if (!r) return;
        for (const conn of r.connections) {
          if (conn.authenticated) {
            this.send(conn.socket, {
              type: 'TIMER_EXPIRED',
              seq: latest.currentSeq,
              timedOutPlayerId: nextActor,
              timerState,
            });
          }
        }
      });
    }, ms);
  }

  private async broadcastLobby(game: GameRecord): Promise<void> {
    const room = this.rooms.get(game.id);
    if (!room) return;

    const { connectedPlayerIds } = this.getPresencePayload(game.id);
    const connectedSet = new Set(connectedPlayerIds);

    const lobbyPlayers: LobbyPlayer[] = game.players.map((p) => ({
      playerId: p.playerId,
      username: p.username,
      seatIndex: p.seatIndex,
      faction: p.faction,
      isBot: p.isBot,
      isReady: p.isReady,
      isHost: p.isHost,
      isConnected: connectedSet.has(p.playerId),
    }));

    const chosenFactions = game.players
      .map((p) => p.faction)
      .filter((f): f is FactionId => f !== null);
    const uniqueFactions = new Set(chosenFactions).size === chosenFactions.length;
    const reachSum = chosenFactions.reduce((acc, f) => acc + FACTION_REACH[f], 0);
    const canStart =
      game.players.length >= 2 &&
      game.players.every((p) => p.faction !== null && (p.isReady || p.isHost)) &&
      uniqueFactions;

    const msg: ServerMessage = {
      type: 'LOBBY_STATE',
      code: game.code,
      status: 'LOBBY',
      allowSpectators: game.allowSpectators,
      turnTimer: game.turnTimerSeconds
        ? { enabled: true, secondsPerTurn: game.turnTimerSeconds }
        : null,
      players: lobbyPlayers,
      reachSum,
      canStart,
    };

    for (const conn of room.connections) {
      if (conn.authenticated) this.send(conn.socket, msg);
    }
  }

  private async sendStateSyncToConnection(
    conn: SocketConnection,
    game: GameRecord,
    lastKnownSeq?: number,
  ): Promise<void> {
    const state = game.stateJson;
    if (!state) return;

    const viewerId = conn.role === 'PLAYER' ? conn.playerId : null;
    const canUndoToSeq =
      conn.role === 'PLAYER'
        ? await this.persistence.getCanUndoToSeq(game.id, conn.playerId)
        : null;
    const legalInputs =
      viewerId !== null && state.pendingDecision?.playerId === viewerId
        ? getLegalInputs(state)
        : null;
    const rawMissed = await this.persistence.getActiveEventsSince(
      game.id,
      lastKnownSeq ?? -1,
    );

    this.send(conn.socket, {
      type: 'STATE_SYNC',
      seq: state.meta.seq,
      irreversibleSeq: state.meta.irreversibleSeq,
      canUndoToSeq,
      timerState: this.buildTimerState(game.id, game),
      view: projectState(state, viewerId),
      legalInputs,
      missedEvents: rawMissed.map((e) => redactEvent(e, viewerId)),
    });
  }

  private reject(
    socket: ClientSocket,
    requestId: string,
    code: RejectCode,
    message: string,
    currentSeq: number,
  ): void {
    this.send(socket, {
      type: 'ACTION_REJECTED',
      requestId,
      code,
      message,
      currentSeq,
    });
  }

  private async handleRoomMessage(
    gameId: string,
    socket: ClientSocket,
    msg: Exclude<ClientMessage, { type: 'PING' }>,
  ): Promise<void> {
    const conn = this.getConnection(gameId, socket);
    if (!conn) return;

    const game = await this.persistence.getGameRecord(gameId);
    if (!game) {
      this.reject(socket, 'room', 'INVALID_PAYLOAD', 'Sala inexistente.', 0);
      socket.close(4004, 'Room not found');
      return;
    }

    if (msg.type === 'HELLO') {
      const token = msg.token ?? conn.cookieToken;
      const payload = verifySessionToken(token, this.authSecret);
      if (!payload) {
        this.reject(socket, 'hello', 'INVALID_PAYLOAD', 'Sesión inválida o expirada.', game.currentSeq);
        socket.close(4001, 'Unauthorized');
        return;
      }

      const seated = game.players.find((p) => p.userId === payload.userId);
      if (seated && !msg.asSpectator) {
        conn.role = 'PLAYER';
        conn.playerId = seated.playerId;
        conn.seatIndex = seated.seatIndex;
        conn.isHost = seated.isHost;
      } else {
        if (!game.allowSpectators) {
          this.reject(
            socket,
            'hello',
            'SPECTATOR_READONLY',
            'Esta sala no permite espectadores.',
            game.currentSeq,
          );
          socket.close(4003, 'Spectators not allowed');
          return;
        }
        conn.role = 'SPECTATOR';
        conn.playerId = null;
        conn.seatIndex = null;
        conn.isHost = false;
      }

      conn.authenticated = true;
      conn.userId = payload.userId;
      conn.username = payload.username;

      this.send(socket, {
        type: 'SESSION_OK',
        role: conn.role,
        playerId: conn.playerId,
        seatIndex: conn.seatIndex,
        isHost: conn.isHost,
      });

      await this.broadcastPresence(gameId);

      if (game.status === 'LOBBY') {
        await this.broadcastLobby(game);
      } else if (game.stateJson) {
        this.refreshTurnTimer(gameId, game, game.stateJson);
        await this.sendStateSyncToConnection(conn, game, msg.lastKnownSeq);
      }
      return;
    }

    if (!conn.authenticated) {
      this.reject(socket, 'auth', 'INVALID_PAYLOAD', 'Debe enviar HELLO primero.', game.currentSeq);
      return;
    }

    if (msg.type === 'SYNC_REQUEST') {
      if (game.status === 'LOBBY') {
        await this.broadcastLobby(game);
      } else {
        await this.sendStateSyncToConnection(conn, game, msg.lastKnownSeq);
      }
      return;
    }

    if (msg.type === 'SEND_CHAT') {
      const room = this.rooms.get(gameId);
      if (!room) return;
      const playerRec = conn.playerId
        ? game.players.find((p) => p.playerId === conn.playerId)
        : undefined;
      const chatMsg: ServerMessage = {
        type: 'CHAT_MESSAGE',
        id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        senderName: conn.username ?? 'Jugador',
        faction: playerRec?.faction ?? null,
        role: conn.role,
        text: msg.text,
        ts: Date.now(),
      };
      for (const c of room.connections) {
        if (c.authenticated) this.send(c.socket, chatMsg);
      }
      return;
    }

    if (msg.type === 'LEAVE_GAME') {
      const room = this.rooms.get(gameId);
      if (!room) return;
      const playerRec = conn.playerId
        ? game.players.find((p) => p.playerId === conn.playerId)
        : undefined;
      const notice: ServerMessage = {
        type: 'CHAT_MESSAGE',
        id: `leave-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        senderName: conn.username ?? 'Jugador',
        faction: playerRec?.faction ?? null,
        role: conn.role,
        text: 'abandonó la partida.',
        ts: Date.now(),
      };
      for (const c of room.connections) {
        if (c.authenticated && c.socket !== socket) this.send(c.socket, notice);
      }
      room.connections.delete(conn);
      socket.close(1000, 'Player left game');
      await this.broadcastPresence(gameId);
      return;
    }

    if (conn.role === 'SPECTATOR' || !conn.playerId) {
      const reqId = 'requestId' in msg ? msg.requestId : 'lobby';
      this.reject(
        socket,
        reqId,
        'SPECTATOR_READONLY',
        'Los espectadores no pueden modificar la partida.',
        game.currentSeq,
      );
      return;
    }

    if (msg.type === 'SELECT_FACTION') {
      try {
        await this.persistence.setPlayerFaction(gameId, conn.playerId, msg.faction);
        const updated = (await this.persistence.getGameRecord(gameId))!;
        await this.broadcastLobby(updated);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'No se pudo cambiar la facción.';
        this.reject(socket, 'lobby', 'INVALID_PAYLOAD', message, game.currentSeq);
      }
      return;
    }

    if (msg.type === 'TOGGLE_READY') {
      await this.persistence.setPlayerReady(gameId, conn.playerId, msg.ready);
      const updated = (await this.persistence.getGameRecord(gameId))!;
      await this.broadcastLobby(updated);
      return;
    }

    if (msg.type === 'START_GAME') {
      if (!conn.isHost) {
        this.reject(socket, 'start', 'NOT_YOUR_TURN', 'Solo el anfitrión puede iniciar.', 0);
        return;
      }
      if (game.status !== 'LOBBY') {
        this.reject(socket, 'start', 'STALE_SEQ', 'La partida ya comenzó.', game.currentSeq);
        return;
      }
      if (game.players.length < 2 || game.players.some((p) => !p.faction)) {
        this.reject(
          socket,
          'start',
          'INVALID_PAYLOAD',
          'Todos los jugadores sentados deben elegir facción (mínimo 2).',
          0,
        );
        return;
      }
      const res = createGame({
        gameId: game.id,
        seed: game.seed,
        players: game.players.map((p) => ({ id: p.playerId, faction: p.faction! })),
      });
      await this.persistence.startGameLobby(gameId, res.state, res.events);
      const started = (await this.persistence.getGameRecord(gameId))!;
      this.refreshTurnTimer(gameId, started, res.state);

      const room = this.rooms.get(gameId);
      if (room) {
        for (const c of room.connections) {
          if (c.authenticated) {
            await this.sendStateSyncToConnection(c, started, -1);
          }
        }
      }
      return;
    }

    if (msg.type === 'SUBMIT_DECISION') {
      const state = game.stateJson;
      if (!state || game.status !== 'IN_PROGRESS') {
        this.reject(socket, msg.requestId, 'STALE_SEQ', 'La partida no está en curso.', game.currentSeq);
        return;
      }
      if (msg.expectedSeq !== state.meta.seq) {
        this.reject(
          socket,
          msg.requestId,
          'STALE_SEQ',
          `Secuencia desactualizada (${msg.expectedSeq} != ${state.meta.seq}).`,
          state.meta.seq,
        );
        return;
      }
      if (state.pendingDecision?.playerId !== conn.playerId) {
        this.reject(
          socket,
          msg.requestId,
          'NOT_YOUR_TURN',
          'No es tu turno de decidir.',
          state.meta.seq,
        );
        return;
      }

      try {
        const res = applyDecision(state, conn.playerId, msg.input);
        await this.persistence.commitDecision({
          gameId,
          expectedSeq: msg.expectedSeq,
          actorPlayerId: conn.playerId,
          input: msg.input,
          nextState: res.state,
          events: res.events,
        });

        const updatedGame = (await this.persistence.getGameRecord(gameId))!;
        this.refreshTurnTimer(gameId, updatedGame, res.state);
        const timerState = this.buildTimerState(gameId, updatedGame);

        const room = this.rooms.get(gameId);
        if (room) {
          for (const c of room.connections) {
            if (!c.authenticated) continue;
            const viewerId = c.role === 'PLAYER' ? c.playerId : null;
            const canUndoToSeq =
              c.role === 'PLAYER'
                ? await this.persistence.getCanUndoToSeq(gameId, c.playerId)
                : null;
            const legalInputs =
              viewerId !== null && res.state.pendingDecision?.playerId === viewerId
                ? getLegalInputs(res.state)
                : null;
            this.send(c.socket, {
              type: 'ACTION_APPLIED',
              ...(c.playerId === conn.playerId ? { requestId: msg.requestId } : {}),
              seq: res.state.meta.seq,
              irreversibleSeq: res.state.meta.irreversibleSeq,
              canUndoToSeq,
              timerState,
              view: projectState(res.state, viewerId),
              legalInputs,
              events: res.events.map((e) => redactEvent(e, viewerId)),
            });
          }
        }
      } catch (err) {
        const code: RejectCode =
          err instanceof PersistenceError && err.code === 'STALE_SEQ'
            ? 'STALE_SEQ'
            : err instanceof EngineValidationError
              ? 'ILLEGAL_INPUT'
              : 'ILLEGAL_INPUT';
        this.reject(
          socket,
          msg.requestId,
          code,
          err instanceof Error ? err.message : 'Jugada inválida.',
          state.meta.seq,
        );
      }
      return;
    }

    if (msg.type === 'REQUEST_UNDO') {
      const state = game.stateJson;
      if (!state) {
        this.reject(socket, msg.requestId, 'UNDO_FORBIDDEN', 'Partida no iniciada.', 0);
        return;
      }
      try {
        const undoneFromSeq = state.meta.seq;
        const restored = await this.persistence.undoToSeq({
          gameId,
          expectedSeq: msg.expectedSeq,
          actorPlayerId: conn.playerId,
          targetSeq: msg.targetSeq,
        });

        const updatedGame = (await this.persistence.getGameRecord(gameId))!;
        this.refreshTurnTimer(gameId, updatedGame, restored);
        const timerState = this.buildTimerState(gameId, updatedGame);

        const room = this.rooms.get(gameId);
        if (room) {
          for (const c of room.connections) {
            if (!c.authenticated) continue;
            const viewerId = c.role === 'PLAYER' ? c.playerId : null;
            const canUndoToSeq =
              c.role === 'PLAYER'
                ? await this.persistence.getCanUndoToSeq(gameId, c.playerId)
                : null;
            const legalInputs =
              viewerId !== null && restored.pendingDecision?.playerId === viewerId
                ? getLegalInputs(restored)
                : null;
            this.send(c.socket, {
              type: 'UNDO_APPLIED',
              ...(c.playerId === conn.playerId ? { requestId: msg.requestId } : {}),
              seq: restored.meta.seq,
              irreversibleSeq: restored.meta.irreversibleSeq,
              canUndoToSeq,
              timerState,
              view: projectState(restored, viewerId),
              legalInputs,
              undoneFromSeq,
            });
          }
        }
      } catch (err) {
        const code: RejectCode =
          err instanceof PersistenceError && err.code === 'STALE_SEQ'
            ? 'STALE_SEQ'
            : 'UNDO_FORBIDDEN';
        this.reject(
          socket,
          msg.requestId,
          code,
          err instanceof Error ? err.message : 'No se pudo deshacer.',
          state.meta.seq,
        );
      }
    }
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      if (room.timerHandle) clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    this.rooms.clear();
  }
}
