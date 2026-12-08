import { randomBytes, randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gt, isNull, lte, sql } from 'drizzle-orm';
import {
  applyDecision,
  type DecisionInput,
  type DomainEvent,
  type FactionId,
  type GameState,
  type PlayerId,
  type VictoryResult,
} from '@root/engine';
import { hashRecoveryCode, verifyRecoveryCode } from '../auth/tokens.js';
import type { ServerDatabase } from '../db/client.js';
import { gameActions, gamePlayers, games, gameSnapshots, users } from '../db/schema.js';

export class PersistenceError extends Error {
  constructor(
    public readonly code:
      | 'INVALID_RECOVERY_CODE'
      | 'GAME_NOT_FOUND'
      | 'SPECTATORS_NOT_ALLOWED'
      | 'GAME_ALREADY_STARTED'
      | 'GAME_FULL'
      | 'NOT_IN_LOBBY'
      | 'FACTION_TAKEN'
      | 'STALE_SEQ'
      | 'UNDO_FORBIDDEN',
    message: string,
  ) {
    super(message);
    this.name = 'PersistenceError';
  }
}

export interface UserRecord {
  id: string;
  username: string;
  recoveryHash: string | null;
}

export interface GamePlayerRecord {
  playerId: PlayerId;
  gameId: string;
  userId: string | null;
  username: string;
  seatIndex: number;
  faction: FactionId | null;
  isBot: boolean;
  isReady: boolean;
  isHost: boolean;
}

export interface GameRecord {
  id: string;
  code: string;
  status: 'LOBBY' | 'IN_PROGRESS' | 'FINISHED' | 'ABORTED';
  mapId: string;
  playerCount: 2 | 3 | 4;
  allowSpectators: boolean;
  turnTimerSeconds: number | null;
  seed: string;
  engineVersion: number;
  currentSeq: number;
  irreversibleSeq: number;
  stateJson: GameState | null;
  winnerJson: VictoryResult | null;
  players: GamePlayerRecord[];
}

export interface JoinGameResult {
  gameId: string;
  code: string;
  role: 'PLAYER' | 'SPECTATOR';
  playerId: PlayerId | null;
  seatIndex: number | null;
  isHost: boolean;
}

export interface StoredActionRecord {
  seq: number;
  actorPlayerId: PlayerId;
  inputJson: DecisionInput;
  eventsJson: DomainEvent[];
  revealsHiddenInfo: boolean;
}

export interface GamePersistence {
  upsertUserSession(username: string, recoveryCode?: string): Promise<UserRecord>;
  getUserById(userId: string): Promise<UserRecord | null>;
  createGameLobby(opts: {
    hostUserId: string;
    playerCount: 2 | 3 | 4;
    mapId: string;
    allowSpectators: boolean;
    turnTimerSeconds: number | null;
    seed: string;
  }): Promise<{ gameId: string; code: string; playerId: PlayerId }>;
  joinGameByCode(opts: {
    code: string;
    userId: string;
    asSpectator?: boolean;
  }): Promise<JoinGameResult>;
  getGameRecord(gameId: string): Promise<GameRecord | null>;
  setPlayerFaction(gameId: string, playerId: PlayerId, faction: FactionId | null): Promise<void>;
  setPlayerReady(gameId: string, playerId: PlayerId, ready: boolean): Promise<void>;
  startGameLobby(
    gameId: string,
    initialState: GameState,
    initialEvents: DomainEvent[],
  ): Promise<void>;
  commitDecision(opts: {
    gameId: string;
    expectedSeq: number;
    actorPlayerId: PlayerId;
    input: DecisionInput;
    nextState: GameState;
    events: DomainEvent[];
  }): Promise<void>;
  getCanUndoToSeq(gameId: string, playerId: PlayerId | null): Promise<number | null>;
  undoToSeq(opts: {
    gameId: string;
    expectedSeq: number;
    actorPlayerId: PlayerId;
    targetSeq: number;
  }): Promise<GameState>;
  getActiveEventsSince(gameId: string, fromSeq: number): Promise<DomainEvent[]>;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  const bytes = randomBytes(4);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  }
  return `ROOT-${suffix}`;
}

export class PostgresGamePersistence implements GamePersistence {
  constructor(private readonly db: ServerDatabase) {}

  async upsertUserSession(username: string, recoveryCode?: string): Promise<UserRecord> {
    const clean = username.trim();
    const existing = await this.db
      .select()
      .from(users)
      .where(eq(users.username, clean))
      .limit(1);

    if (existing.length === 0) {
      const recoveryHash = recoveryCode ? hashRecoveryCode(recoveryCode) : null;
      const inserted = await this.db
        .insert(users)
        .values({ username: clean, recoveryHash })
        .returning();
      const row = inserted[0]!;
      return { id: row.id, username: row.username, recoveryHash: row.recoveryHash };
    }

    const row = existing[0]!;
    if (row.recoveryHash) {
      if (!recoveryCode || !verifyRecoveryCode(recoveryCode, row.recoveryHash)) {
        throw new PersistenceError(
          'INVALID_RECOVERY_CODE',
          'Este nombre de usuario requiere su código de recuperación.',
        );
      }
    } else if (recoveryCode) {
      const recoveryHash = hashRecoveryCode(recoveryCode);
      await this.db.update(users).set({ recoveryHash }).where(eq(users.id, row.id));
      return { id: row.id, username: row.username, recoveryHash };
    }

    return { id: row.id, username: row.username, recoveryHash: row.recoveryHash };
  }

  async getUserById(userId: string): Promise<UserRecord | null> {
    const rows = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
    const row = rows[0];
    return row ? { id: row.id, username: row.username, recoveryHash: row.recoveryHash } : null;
  }

  async createGameLobby(opts: {
    hostUserId: string;
    playerCount: 2 | 3 | 4;
    mapId: string;
    allowSpectators: boolean;
    turnTimerSeconds: number | null;
    seed: string;
  }): Promise<{ gameId: string; code: string; playerId: PlayerId }> {
    const code = generateRoomCode();
    return this.db.transaction(async (tx) => {
      const [g] = await tx
        .insert(games)
        .values({
          code,
          status: 'LOBBY',
          mapId: opts.mapId,
          playerCount: opts.playerCount,
          allowSpectators: opts.allowSpectators,
          turnTimerSeconds: opts.turnTimerSeconds,
          seed: opts.seed,
        })
        .returning();
      const [gp] = await tx
        .insert(gamePlayers)
        .values({
          gameId: g!.id,
          userId: opts.hostUserId,
          seatIndex: 0,
          isHost: true,
        })
        .returning();
      return { gameId: g!.id, code: g!.code, playerId: gp!.playerId };
    });
  }

  async joinGameByCode(opts: {
    code: string;
    userId: string;
    asSpectator?: boolean;
  }): Promise<JoinGameResult> {
    const upper = opts.code.trim().toUpperCase();
    return this.db.transaction(async (tx) => {
      const found = await tx
        .select()
        .from(games)
        .where(eq(games.code, upper))
        .for('update')
        .limit(1);
      const game = found[0];
      if (!game) throw new PersistenceError('GAME_NOT_FOUND', 'Sala no encontrada.');

      const seated = await tx
        .select()
        .from(gamePlayers)
        .where(eq(gamePlayers.gameId, game.id))
        .orderBy(asc(gamePlayers.seatIndex));

      const existing = seated.find((p) => p.userId === opts.userId);
      if (existing && !opts.asSpectator) {
        return {
          gameId: game.id,
          code: game.code,
          role: 'PLAYER',
          playerId: existing.playerId,
          seatIndex: existing.seatIndex,
          isHost: existing.isHost,
        };
      }

      if (opts.asSpectator) {
        if (!game.allowSpectators) {
          throw new PersistenceError(
            'SPECTATORS_NOT_ALLOWED',
            'Esta sala no permite espectadores.',
          );
        }
        return {
          gameId: game.id,
          code: game.code,
          role: 'SPECTATOR',
          playerId: null,
          seatIndex: null,
          isHost: false,
        };
      }

      if (game.status !== 'LOBBY') {
        if (game.allowSpectators) {
          return {
            gameId: game.id,
            code: game.code,
            role: 'SPECTATOR',
            playerId: null,
            seatIndex: null,
            isHost: false,
          };
        }
        throw new PersistenceError('GAME_ALREADY_STARTED', 'La partida ya comenzó.');
      }

      if (seated.length >= game.playerCount) {
        if (game.allowSpectators) {
          return {
            gameId: game.id,
            code: game.code,
            role: 'SPECTATOR',
            playerId: null,
            seatIndex: null,
            isHost: false,
          };
        }
        throw new PersistenceError('GAME_FULL', 'La sala está llena.');
      }

      const nextSeat = seated.length;
      const [inserted] = await tx
        .insert(gamePlayers)
        .values({
          gameId: game.id,
          userId: opts.userId,
          seatIndex: nextSeat,
          isHost: false,
        })
        .returning();

      return {
        gameId: game.id,
        code: game.code,
        role: 'PLAYER',
        playerId: inserted!.playerId,
        seatIndex: inserted!.seatIndex,
        isHost: false,
      };
    });
  }

  async getGameRecord(gameId: string): Promise<GameRecord | null> {
    const rows = await this.db.select().from(games).where(eq(games.id, gameId)).limit(1);
    const g = rows[0];
    if (!g) return null;

    const pRows = await this.db
      .select({
        playerId: gamePlayers.playerId,
        gameId: gamePlayers.gameId,
        userId: gamePlayers.userId,
        username: users.username,
        seatIndex: gamePlayers.seatIndex,
        faction: gamePlayers.faction,
        isBot: gamePlayers.isBot,
        isReady: gamePlayers.isReady,
        isHost: gamePlayers.isHost,
      })
      .from(gamePlayers)
      .leftJoin(users, eq(gamePlayers.userId, users.id))
      .where(eq(gamePlayers.gameId, gameId))
      .orderBy(asc(gamePlayers.seatIndex));

    return {
      id: g.id,
      code: g.code,
      status: g.status,
      mapId: g.mapId,
      playerCount: g.playerCount as 2 | 3 | 4,
      allowSpectators: g.allowSpectators,
      turnTimerSeconds: g.turnTimerSeconds,
      seed: g.seed,
      engineVersion: g.engineVersion,
      currentSeq: g.currentSeq,
      irreversibleSeq: g.irreversibleSeq,
      stateJson: g.stateJson,
      winnerJson: g.winnerJson,
      players: pRows.map((r) => ({
        playerId: r.playerId,
        gameId: r.gameId,
        userId: r.userId,
        username: r.username ?? 'Bot',
        seatIndex: r.seatIndex,
        faction: r.faction,
        isBot: r.isBot,
        isReady: r.isReady,
        isHost: r.isHost,
      })),
    };
  }

  async setPlayerFaction(
    gameId: string,
    playerId: PlayerId,
    faction: FactionId | null,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const gRows = await tx.select().from(games).where(eq(games.id, gameId)).limit(1);
      if (gRows[0]?.status !== 'LOBBY') {
        throw new PersistenceError('NOT_IN_LOBBY', 'La partida ya comenzó.');
      }
      if (faction) {
        const conflict = await tx
          .select()
          .from(gamePlayers)
          .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.faction, faction)))
          .limit(1);
        if (conflict[0] && conflict[0].playerId !== playerId) {
          throw new PersistenceError('FACTION_TAKEN', 'Esa facción ya fue elegida.');
        }
      }
      await tx
        .update(gamePlayers)
        .set({ faction })
        .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.playerId, playerId)));
    });
  }

  async setPlayerReady(gameId: string, playerId: PlayerId, ready: boolean): Promise<void> {
    await this.db
      .update(gamePlayers)
      .set({ isReady: ready })
      .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.playerId, playerId)));
  }

  async startGameLobby(
    gameId: string,
    initialState: GameState,
    initialEvents: DomainEvent[],
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(games)
        .set({
          status: 'IN_PROGRESS',
          currentSeq: initialState.meta.seq,
          irreversibleSeq: initialState.meta.irreversibleSeq,
          stateJson: initialState,
          updatedAt: new Date(),
        })
        .where(eq(games.id, gameId));

      await tx
        .insert(gameSnapshots)
        .values({
          gameId,
          seq: 0,
          stateJson: initialState,
        })
        .onConflictDoNothing();

      // Store initial seq=0 setup events as action seq=0 if present
      if (initialEvents.length > 0) {
        const firstPlayer = initialState.turn.order[0]!;
        await tx.insert(gameActions).values({
          gameId,
          seq: 0,
          actorPlayerId: firstPlayer,
          inputJson: { kind: 'CHOOSE_OPTION', optionId: 'START_GAME' },
          eventsJson: initialEvents,
          revealsHiddenInfo: true,
        });
      }
    });
  }

  async commitDecision(opts: {
    gameId: string;
    expectedSeq: number;
    actorPlayerId: PlayerId;
    input: DecisionInput;
    nextState: GameState;
    events: DomainEvent[];
  }): Promise<void> {
    await this.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(games)
        .where(eq(games.id, opts.gameId))
        .for('update')
        .limit(1);
      const game = rows[0];
      if (!game) throw new PersistenceError('GAME_NOT_FOUND', 'Partida no encontrada.');
      if (game.currentSeq !== opts.expectedSeq) {
        throw new PersistenceError(
          'STALE_SEQ',
          `Secuencia desactualizada (${opts.expectedSeq} != ${game.currentSeq}).`,
        );
      }

      const newSeq = opts.nextState.meta.seq;
      const revealsHiddenInfo = opts.events.some((e) => e.revealsHiddenInfo);

      await tx.insert(gameActions).values({
        gameId: opts.gameId,
        seq: newSeq,
        actorPlayerId: opts.actorPlayerId,
        inputJson: opts.input,
        eventsJson: opts.events,
        revealsHiddenInfo,
      });

      if (revealsHiddenInfo || newSeq % 25 === 0) {
        await tx
          .insert(gameSnapshots)
          .values({
            gameId: opts.gameId,
            seq: newSeq,
            stateJson: opts.nextState,
          })
          .onConflictDoNothing();
      }

      await tx
        .update(games)
        .set({
          currentSeq: newSeq,
          irreversibleSeq: opts.nextState.meta.irreversibleSeq,
          stateJson: opts.nextState,
          winnerJson: opts.nextState.winner,
          status: opts.nextState.winner ? 'FINISHED' : 'IN_PROGRESS',
          updatedAt: new Date(),
        })
        .where(eq(games.id, opts.gameId));
    });
  }

  async getCanUndoToSeq(gameId: string, playerId: PlayerId | null): Promise<number | null> {
    if (!playerId) return null;
    const gRows = await this.db.select().from(games).where(eq(games.id, gameId)).limit(1);
    const game = gRows[0];
    if (!game || game.currentSeq <= game.irreversibleSeq || game.currentSeq <= 0) return null;

    const lastActions = await this.db
      .select()
      .from(gameActions)
      .where(
        and(
          eq(gameActions.gameId, gameId),
          eq(gameActions.seq, game.currentSeq),
          isNull(gameActions.undoneAt),
        ),
      )
      .limit(1);
    const last = lastActions[0];
    if (!last || last.actorPlayerId !== playerId) return null;
    return game.currentSeq - 1;
  }

  async undoToSeq(opts: {
    gameId: string;
    expectedSeq: number;
    actorPlayerId: PlayerId;
    targetSeq: number;
  }): Promise<GameState> {
    return this.db.transaction(async (tx) => {
      const gRows = await tx
        .select()
        .from(games)
        .where(eq(games.id, opts.gameId))
        .for('update')
        .limit(1);
      const game = gRows[0];
      if (!game) throw new PersistenceError('GAME_NOT_FOUND', 'Partida no encontrada.');
      if (game.currentSeq !== opts.expectedSeq) {
        throw new PersistenceError('STALE_SEQ', 'Secuencia desactualizada para Undo.');
      }
      if (
        opts.targetSeq < game.irreversibleSeq ||
        opts.targetSeq >= game.currentSeq ||
        opts.targetSeq < 0
      ) {
        throw new PersistenceError(
          'UNDO_FORBIDDEN',
          'No se puede deshacer más allá de azar o información oculta revelada.',
        );
      }

      const actionsToUndo = await tx
        .select()
        .from(gameActions)
        .where(
          and(
            eq(gameActions.gameId, opts.gameId),
            gt(gameActions.seq, opts.targetSeq),
            isNull(gameActions.undoneAt),
          ),
        );

      if (actionsToUndo.some((a) => a.actorPlayerId !== opts.actorPlayerId)) {
        throw new PersistenceError(
          'UNDO_FORBIDDEN',
          'Solo podés deshacer tus propias decisiones recientes.',
        );
      }

      const snapRows = await tx
        .select()
        .from(gameSnapshots)
        .where(and(eq(gameSnapshots.gameId, opts.gameId), lte(gameSnapshots.seq, opts.targetSeq)))
        .orderBy(desc(gameSnapshots.seq))
        .limit(1);
      const snap = snapRows[0];
      if (!snap) {
        throw new PersistenceError('UNDO_FORBIDDEN', 'No existe snapshot para restaurar.');
      }

      let restored = structuredClone(snap.stateJson);
      if (snap.seq < opts.targetSeq) {
        const replayActions = await tx
          .select()
          .from(gameActions)
          .where(
            and(
              eq(gameActions.gameId, opts.gameId),
              gt(gameActions.seq, snap.seq),
              lte(gameActions.seq, opts.targetSeq),
              isNull(gameActions.undoneAt),
            ),
          )
          .orderBy(asc(gameActions.seq));

        for (const act of replayActions) {
          restored = applyDecision(restored, act.actorPlayerId, act.inputJson).state;
        }
      }

      await tx
        .update(gameActions)
        .set({ undoneAt: new Date() })
        .where(
          and(
            eq(gameActions.gameId, opts.gameId),
            gt(gameActions.seq, opts.targetSeq),
            isNull(gameActions.undoneAt),
          ),
        );

      await tx
        .update(games)
        .set({
          currentSeq: opts.targetSeq,
          stateJson: restored,
          winnerJson: restored.winner,
          status: restored.winner ? 'FINISHED' : 'IN_PROGRESS',
          updatedAt: new Date(),
        })
        .where(eq(games.id, opts.gameId));

      return restored;
    });
  }

  async getActiveEventsSince(gameId: string, fromSeq: number): Promise<DomainEvent[]> {
    const rows = await this.db
      .select()
      .from(gameActions)
      .where(
        and(
          eq(gameActions.gameId, gameId),
          gt(gameActions.seq, fromSeq),
          isNull(gameActions.undoneAt),
        ),
      )
      .orderBy(asc(gameActions.seq));
    return rows.flatMap((r) => r.eventsJson);
  }
}

export class MemoryGamePersistence implements GamePersistence {
  private usersById = new Map<string, UserRecord>();
  private usersByName = new Map<string, UserRecord>();
  private gamesById = new Map<string, GameRecord>();
  private gameIdByCode = new Map<string, string>();
  private actionsByGame = new Map<
    string,
    Array<StoredActionRecord & { undoneAt: Date | null }>
  >();
  private snapshotsByGame = new Map<string, Array<{ seq: number; state: GameState }>>();

  async upsertUserSession(username: string, recoveryCode?: string): Promise<UserRecord> {
    const clean = username.trim();
    const existing = this.usersByName.get(clean);
    if (!existing) {
      const user: UserRecord = {
        id: randomUUID(),
        username: clean,
        recoveryHash: recoveryCode ? hashRecoveryCode(recoveryCode) : null,
      };
      this.usersById.set(user.id, user);
      this.usersByName.set(clean, user);
      return user;
    }

    if (existing.recoveryHash) {
      if (!recoveryCode || !verifyRecoveryCode(recoveryCode, existing.recoveryHash)) {
        throw new PersistenceError(
          'INVALID_RECOVERY_CODE',
          'Este nombre de usuario requiere su código de recuperación.',
        );
      }
    } else if (recoveryCode) {
      existing.recoveryHash = hashRecoveryCode(recoveryCode);
    }
    return existing;
  }

  async getUserById(userId: string): Promise<UserRecord | null> {
    return this.usersById.get(userId) ?? null;
  }

  async createGameLobby(opts: {
    hostUserId: string;
    playerCount: 2 | 3 | 4;
    mapId: string;
    allowSpectators: boolean;
    turnTimerSeconds: number | null;
    seed: string;
  }): Promise<{ gameId: string; code: string; playerId: PlayerId }> {
    const gameId = randomUUID();
    const code = generateRoomCode();
    const hostUser = this.usersById.get(opts.hostUserId);
    const playerId = randomUUID();

    const record: GameRecord = {
      id: gameId,
      code,
      status: 'LOBBY',
      mapId: opts.mapId,
      playerCount: opts.playerCount,
      allowSpectators: opts.allowSpectators,
      turnTimerSeconds: opts.turnTimerSeconds,
      seed: opts.seed,
      engineVersion: 1,
      currentSeq: 0,
      irreversibleSeq: 0,
      stateJson: null,
      winnerJson: null,
      players: [
        {
          playerId,
          gameId,
          userId: opts.hostUserId,
          username: hostUser?.username ?? 'Host',
          seatIndex: 0,
          faction: null,
          isBot: false,
          isReady: false,
          isHost: true,
        },
      ],
    };

    this.gamesById.set(gameId, record);
    this.gameIdByCode.set(code, gameId);
    this.actionsByGame.set(gameId, []);
    this.snapshotsByGame.set(gameId, []);
    return { gameId, code, playerId };
  }

  async joinGameByCode(opts: {
    code: string;
    userId: string;
    asSpectator?: boolean;
  }): Promise<JoinGameResult> {
    const gameId = this.gameIdByCode.get(opts.code.trim().toUpperCase());
    if (!gameId) throw new PersistenceError('GAME_NOT_FOUND', 'Sala no encontrada.');
    const game = this.gamesById.get(gameId)!;

    const existing = game.players.find((p) => p.userId === opts.userId);
    if (existing && !opts.asSpectator) {
      return {
        gameId: game.id,
        code: game.code,
        role: 'PLAYER',
        playerId: existing.playerId,
        seatIndex: existing.seatIndex,
        isHost: existing.isHost,
      };
    }

    if (opts.asSpectator) {
      if (!game.allowSpectators) {
        throw new PersistenceError('SPECTATORS_NOT_ALLOWED', 'Esta sala no permite espectadores.');
      }
      return {
        gameId: game.id,
        code: game.code,
        role: 'SPECTATOR',
        playerId: null,
        seatIndex: null,
        isHost: false,
      };
    }

    if (game.status !== 'LOBBY') {
      if (game.allowSpectators) {
        return {
          gameId: game.id,
          code: game.code,
          role: 'SPECTATOR',
          playerId: null,
          seatIndex: null,
          isHost: false,
        };
      }
      throw new PersistenceError('GAME_ALREADY_STARTED', 'La partida ya comenzó.');
    }

    if (game.players.length >= game.playerCount) {
      if (game.allowSpectators) {
        return {
          gameId: game.id,
          code: game.code,
          role: 'SPECTATOR',
          playerId: null,
          seatIndex: null,
          isHost: false,
        };
      }
      throw new PersistenceError('GAME_FULL', 'La sala está llena.');
    }

    const user = this.usersById.get(opts.userId);
    const playerId = randomUUID();
    const seatIndex = game.players.length;
    game.players.push({
      playerId,
      gameId: game.id,
      userId: opts.userId,
      username: user?.username ?? `Jugador ${seatIndex + 1}`,
      seatIndex,
      faction: null,
      isBot: false,
      isReady: false,
      isHost: false,
    });

    return {
      gameId: game.id,
      code: game.code,
      role: 'PLAYER',
      playerId,
      seatIndex,
      isHost: false,
    };
  }

  async getGameRecord(gameId: string): Promise<GameRecord | null> {
    const g = this.gamesById.get(gameId);
    return g ? structuredClone(g) : null;
  }

  async setPlayerFaction(
    gameId: string,
    playerId: PlayerId,
    faction: FactionId | null,
  ): Promise<void> {
    const g = this.gamesById.get(gameId);
    if (!g || g.status !== 'LOBBY') {
      throw new PersistenceError('NOT_IN_LOBBY', 'La partida ya comenzó.');
    }
    if (faction && g.players.some((p) => p.playerId !== playerId && p.faction === faction)) {
      throw new PersistenceError('FACTION_TAKEN', 'Esa facción ya fue elegida.');
    }
    const p = g.players.find((pl) => pl.playerId === playerId);
    if (p) p.faction = faction;
  }

  async setPlayerReady(gameId: string, playerId: PlayerId, ready: boolean): Promise<void> {
    const g = this.gamesById.get(gameId);
    const p = g?.players.find((pl) => pl.playerId === playerId);
    if (p) p.isReady = ready;
  }

  async startGameLobby(
    gameId: string,
    initialState: GameState,
    initialEvents: DomainEvent[],
  ): Promise<void> {
    const g = this.gamesById.get(gameId)!;
    g.status = 'IN_PROGRESS';
    g.currentSeq = initialState.meta.seq;
    g.irreversibleSeq = initialState.meta.irreversibleSeq;
    g.stateJson = structuredClone(initialState);

    this.snapshotsByGame.get(gameId)!.push({ seq: 0, state: structuredClone(initialState) });
    if (initialEvents.length > 0) {
      this.actionsByGame.get(gameId)!.push({
        seq: 0,
        actorPlayerId: initialState.turn.order[0]!,
        inputJson: { kind: 'CHOOSE_OPTION', optionId: 'START_GAME' },
        eventsJson: structuredClone(initialEvents),
        revealsHiddenInfo: true,
        undoneAt: null,
      });
    }
  }

  async commitDecision(opts: {
    gameId: string;
    expectedSeq: number;
    actorPlayerId: PlayerId;
    input: DecisionInput;
    nextState: GameState;
    events: DomainEvent[];
  }): Promise<void> {
    const g = this.gamesById.get(opts.gameId);
    if (!g) throw new PersistenceError('GAME_NOT_FOUND', 'Partida no encontrada.');
    if (g.currentSeq !== opts.expectedSeq) {
      throw new PersistenceError(
        'STALE_SEQ',
        `Secuencia desactualizada (${opts.expectedSeq} != ${g.currentSeq}).`,
      );
    }

    const newSeq = opts.nextState.meta.seq;
    const revealsHiddenInfo = opts.events.some((e) => e.revealsHiddenInfo);
    this.actionsByGame.get(opts.gameId)!.push({
      seq: newSeq,
      actorPlayerId: opts.actorPlayerId,
      inputJson: structuredClone(opts.input),
      eventsJson: structuredClone(opts.events),
      revealsHiddenInfo,
      undoneAt: null,
    });

    if (revealsHiddenInfo || newSeq % 25 === 0) {
      this.snapshotsByGame.get(opts.gameId)!.push({
        seq: newSeq,
        state: structuredClone(opts.nextState),
      });
    }

    g.currentSeq = newSeq;
    g.irreversibleSeq = opts.nextState.meta.irreversibleSeq;
    g.stateJson = structuredClone(opts.nextState);
    g.winnerJson = opts.nextState.winner ? structuredClone(opts.nextState.winner) : null;
    g.status = opts.nextState.winner ? 'FINISHED' : 'IN_PROGRESS';
  }

  async getCanUndoToSeq(gameId: string, playerId: PlayerId | null): Promise<number | null> {
    if (!playerId) return null;
    const g = this.gamesById.get(gameId);
    if (!g || g.currentSeq <= g.irreversibleSeq || g.currentSeq <= 0) return null;
    const actions = this.actionsByGame.get(gameId) ?? [];
    const last = actions.find((a) => a.seq === g.currentSeq && a.undoneAt === null);
    if (!last || last.actorPlayerId !== playerId) return null;
    return g.currentSeq - 1;
  }

  async undoToSeq(opts: {
    gameId: string;
    expectedSeq: number;
    actorPlayerId: PlayerId;
    targetSeq: number;
  }): Promise<GameState> {
    const g = this.gamesById.get(opts.gameId);
    if (!g) throw new PersistenceError('GAME_NOT_FOUND', 'Partida no encontrada.');
    if (g.currentSeq !== opts.expectedSeq) {
      throw new PersistenceError('STALE_SEQ', 'Secuencia desactualizada para Undo.');
    }
    if (opts.targetSeq < g.irreversibleSeq || opts.targetSeq >= g.currentSeq || opts.targetSeq < 0) {
      throw new PersistenceError(
        'UNDO_FORBIDDEN',
        'No se puede deshacer más allá de azar o información oculta revelada.',
      );
    }

    const actions = this.actionsByGame.get(opts.gameId) ?? [];
    const toUndo = actions.filter((a) => a.undoneAt === null && a.seq > opts.targetSeq);
    if (toUndo.some((a) => a.actorPlayerId !== opts.actorPlayerId)) {
      throw new PersistenceError(
        'UNDO_FORBIDDEN',
        'Solo podés deshacer tus propias decisiones recientes.',
      );
    }

    const snaps = (this.snapshotsByGame.get(opts.gameId) ?? [])
      .filter((s) => s.seq <= opts.targetSeq)
      .sort((a, b) => b.seq - a.seq);
    const snap = snaps[0];
    if (!snap) {
      throw new PersistenceError('UNDO_FORBIDDEN', 'No existe snapshot para restaurar.');
    }

    let restored = structuredClone(snap.state);
    if (snap.seq < opts.targetSeq) {
      const replay = actions
        .filter((a) => a.undoneAt === null && a.seq > snap.seq && a.seq <= opts.targetSeq)
        .sort((a, b) => a.seq - b.seq);
      for (const act of replay) {
        restored = applyDecision(restored, act.actorPlayerId, act.inputJson).state;
      }
    }

    for (const a of toUndo) {
      a.undoneAt = new Date();
    }
    g.currentSeq = opts.targetSeq;
    g.stateJson = structuredClone(restored);
    g.winnerJson = restored.winner;
    g.status = restored.winner ? 'FINISHED' : 'IN_PROGRESS';
    return restored;
  }

  async getActiveEventsSince(gameId: string, fromSeq: number): Promise<DomainEvent[]> {
    const actions = this.actionsByGame.get(gameId) ?? [];
    return actions
      .filter((a) => a.undoneAt === null && a.seq > fromSeq)
      .sort((a, b) => a.seq - b.seq)
      .flatMap((a) => a.eventsJson);
  }
}
