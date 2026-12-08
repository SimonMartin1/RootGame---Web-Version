import { randomBytes } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { redactEvent } from '@root/engine';
import { AuthSessionRequestSchema, CreateGameRequestSchema } from '@root/shared';
import {
  extractTokenFromHeaders,
  signSessionToken,
  verifySessionToken,
} from './auth/tokens.js';
import {
  PersistenceError,
  type GamePersistence,
  type UserRecord,
} from './repositories/persistence.js';
import type { RoomManager } from './rooms/roomManager.js';

export interface WebSocketUpgradeDep {
  (
    handler: (c: Context) => {
      onOpen?: (evt: Event, ws: any) => void;
      onMessage?: (evt: MessageEvent, ws: any) => void;
      onClose?: (evt: CloseEvent, ws: any) => void;
    },
  ): any;
}

export interface CreateServerAppDeps {
  persistence: GamePersistence;
  roomManager: RoomManager;
  authSecret: string;
  upgradeWebSocket?: WebSocketUpgradeDep;
}

async function resolveSessionUser(
  c: Context,
  persistence: GamePersistence,
  authSecret: string,
): Promise<UserRecord | null> {
  const token = extractTokenFromHeaders(c.req.raw.headers);
  const payload = verifySessionToken(token, authSecret);
  if (!payload) return null;
  return persistence.getUserById(payload.userId);
}

function persistenceStatus(code: PersistenceError['code']): 400 | 401 | 403 | 404 | 409 {
  switch (code) {
    case 'INVALID_RECOVERY_CODE':
      return 401;
    case 'GAME_NOT_FOUND':
      return 404;
    case 'SPECTATORS_NOT_ALLOWED':
      return 403;
    case 'GAME_ALREADY_STARTED':
    case 'GAME_FULL':
    case 'NOT_IN_LOBBY':
    case 'FACTION_TAKEN':
    case 'STALE_SEQ':
      return 409;
    case 'UNDO_FORBIDDEN':
      return 400;
  }
}

export function createServerApp(deps: CreateServerAppDeps): Hono {
  const app = new Hono();
  const { persistence, roomManager, authSecret } = deps;

  app.get('/api/health', (c) => c.json({ ok: true }));

  app.post('/api/auth/session', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = AuthSessionRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Datos inválidos' }, 400);
    }

    try {
      const user = await persistence.upsertUserSession(
        parsed.data.username,
        parsed.data.recoveryCode,
      );
      const token = signSessionToken(
        { userId: user.id, username: user.username, iat: Date.now() },
        authSecret,
      );
      const isHttps = c.req.header('x-forwarded-proto') === 'https';
      const cookieParts = [
        `root_session=${encodeURIComponent(token)}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        'Max-Age=2592000',
        ...(isHttps ? ['Secure'] : []),
      ];
      c.header('Set-Cookie', cookieParts.join('; '));
      return c.json({
        token,
        user: {
          id: user.id,
          username: user.username,
          hasRecoveryCode: user.recoveryHash !== null,
        },
      });
    } catch (err) {
      if (err instanceof PersistenceError) {
        return c.json({ error: err.message, code: err.code }, persistenceStatus(err.code));
      }
      throw err;
    }
  });

  app.get('/api/auth/me', async (c) => {
    const user = await resolveSessionUser(c, persistence, authSecret);
    if (!user) return c.json({ error: 'No autenticado' }, 401);
    return c.json({
      user: {
        id: user.id,
        username: user.username,
        hasRecoveryCode: user.recoveryHash !== null,
      },
    });
  });

  app.post('/api/games', async (c) => {
    const user = await resolveSessionUser(c, persistence, authSecret);
    if (!user) return c.json({ error: 'No autenticado' }, 401);

    const body = await c.req.json().catch(() => ({}));
    const parsed = CreateGameRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Configuración inválida' }, 400);
    }

    const turnTimerSeconds =
      parsed.data.turnTimer?.enabled ? parsed.data.turnTimer.secondsPerTurn : null;
    const seed = `root-${randomBytes(6).toString('hex')}`;

    const created = await persistence.createGameLobby({
      hostUserId: user.id,
      playerCount: parsed.data.playerCount,
      mapId: parsed.data.mapId,
      allowSpectators: parsed.data.allowSpectators,
      turnTimerSeconds,
      seed,
    });

    return c.json(
      {
        gameId: created.gameId,
        code: created.code,
        role: 'PLAYER' as const,
        playerId: created.playerId,
        seatIndex: 0,
        isHost: true,
      },
      201,
    );
  });

  app.post('/api/games/:code/join', async (c) => {
    const user = await resolveSessionUser(c, persistence, authSecret);
    if (!user) return c.json({ error: 'No autenticado' }, 401);

    const code = c.req.param('code');
    const body = await c.req.json().catch(() => ({}));
    const asSpectator = Boolean((body as { asSpectator?: boolean })?.asSpectator);

    try {
      const joined = await persistence.joinGameByCode({
        code,
        userId: user.id,
        asSpectator,
      });
      return c.json(joined);
    } catch (err) {
      if (err instanceof PersistenceError) {
        return c.json({ error: err.message, code: err.code }, persistenceStatus(err.code));
      }
      throw err;
    }
  });

  app.get('/api/games/:id', async (c) => {
    const game = await persistence.getGameRecord(c.req.param('id'));
    if (!game) return c.json({ error: 'Sala no encontrada' }, 404);
    return c.json({
      id: game.id,
      code: game.code,
      status: game.status,
      mapId: game.mapId,
      playerCount: game.playerCount,
      allowSpectators: game.allowSpectators,
      turnTimerSeconds: game.turnTimerSeconds,
      currentSeq: game.currentSeq,
      players: game.players.map((p) => ({
        playerId: p.playerId,
        username: p.username,
        seatIndex: p.seatIndex,
        faction: p.faction,
        isReady: p.isReady,
        isHost: p.isHost,
      })),
    });
  });

  app.get('/api/games/:id/history', async (c) => {
    const user = await resolveSessionUser(c, persistence, authSecret);
    const game = await persistence.getGameRecord(c.req.param('id'));
    if (!game) return c.json({ error: 'Partida no encontrada' }, 404);

    const seated = user ? game.players.find((p) => p.userId === user.id) : undefined;
    if (!seated && !game.allowSpectators) {
      return c.json({ error: 'No autorizado' }, 403);
    }

    const fromSeq = Number(c.req.query('fromSeq') ?? -1);
    const viewerId = seated?.playerId ?? null;
    const rawEvents = await persistence.getActiveEventsSince(
      game.id,
      Number.isFinite(fromSeq) ? fromSeq : -1,
    );
    return c.json({
      viewerId,
      events: rawEvents.map((e) => redactEvent(e, viewerId)),
    });
  });

  if (deps.upgradeWebSocket) {
    registerWebSocketRoutes(app, roomManager, deps.upgradeWebSocket);
  }

  return app;
}

export function registerWebSocketRoutes(
  app: Hono,
  roomManager: RoomManager,
  upgradeWebSocket: WebSocketUpgradeDep,
): void {
  app.get(
    '/ws/games/:gameId',
    upgradeWebSocket((c) => {
      const gameId = c.req.param('gameId') ?? '';
      const cookieToken = extractTokenFromHeaders(c.req.raw.headers);
      return {
        onOpen(_evt, ws) {
          roomManager.onConnect(gameId, ws, cookieToken);
        },
        onMessage(evt, ws) {
          const data = typeof evt.data === 'string' ? evt.data : String(evt.data);
          void roomManager.onMessage(gameId, ws, data);
        },
        onClose(_evt, ws) {
          void roomManager.onDisconnect(gameId, ws);
        },
      };
    }),
  );
}
