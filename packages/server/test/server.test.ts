import { afterEach, describe, expect, it } from 'vitest';
import type { ServerMessage } from '@root/shared';
import {
  createServerApp,
  MemoryGamePersistence,
  RoomManager,
  type ClientSocket,
} from '../src/index.js';

class MockSocket implements ClientSocket {
  public readonly sent: ServerMessage[] = [];
  public closed = false;

  send(data: string): void {
    this.sent.push(JSON.parse(data) as ServerMessage);
  }

  close(): void {
    this.closed = true;
  }

  last(): ServerMessage {
    const m = this.sent[this.sent.length - 1];
    if (!m) throw new Error('No messages sent');
    return m;
  }
}

describe('Server REST + RoomManager WebSocket Multiplayer', () => {
  const managers: RoomManager[] = [];

  afterEach(() => {
    for (const m of managers) m.dispose();
    managers.length = 0;
  });

  function setupTestServer() {
    const persistence = new MemoryGamePersistence();
    const authSecret = 'test-secret-key';
    const roomManager = new RoomManager(persistence, authSecret);
    managers.push(roomManager);
    const app = createServerApp({ persistence, roomManager, authSecret });
    return { app, persistence, roomManager };
  }

  it('handles friend auth, room creation, joining, lobby setup, per-socket redaction, concurrency, Undo, and Spectator readonly', async () => {
    const { app, roomManager } = setupTestServer();

    // 1. Auth 3 users: Alice (host), Bob (player 2), Charlie (spectator)
    const auth = async (username: string) => {
      const res = await app.request('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      expect(res.status).toBe(200);
      return (await res.json()) as { token: string; user: { id: string; username: string } };
    };

    const alice = await auth('Alice');
    const bob = await auth('Bob');
    const charlie = await auth('Charlie');

    // Verify /api/auth/me
    const meRes = await app.request('/api/auth/me', {
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    expect(meRes.status).toBe(200);

    // 2. Alice creates a 2P room with spectators allowed & 120s turn timer
    const createRes = await app.request('/api/games', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alice.token}`,
      },
      body: JSON.stringify({
        playerCount: 2,
        mapId: 'AUTUMN',
        allowSpectators: true,
        turnTimer: { enabled: true, secondsPerTurn: 120 },
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { gameId: string; code: string; playerId: string };

    // 3. Bob joins as Player 2, Charlie joins as Spectator
    const bobJoinRes = await app.request(`/api/games/${created.code}/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bob.token}`,
      },
      body: JSON.stringify({}),
    });
    expect(bobJoinRes.status).toBe(200);
    const bobJoined = (await bobJoinRes.json()) as { role: string; playerId: string };
    expect(bobJoined.role).toBe('PLAYER');

    const charlieJoinRes = await app.request(`/api/games/${created.code}/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${charlie.token}`,
      },
      body: JSON.stringify({ asSpectator: true }),
    });
    expect(charlieJoinRes.status).toBe(200);
    const charlieJoined = (await charlieJoinRes.json()) as { role: string };
    expect(charlieJoined.role).toBe('SPECTATOR');

    // 4. Connect all 3 WebSockets
    const wsAlice = new MockSocket();
    const wsBob = new MockSocket();
    const wsCharlie = new MockSocket();

    roomManager.onConnect(created.gameId, wsAlice, null);
    roomManager.onConnect(created.gameId, wsBob, null);
    roomManager.onConnect(created.gameId, wsCharlie, null);

    await roomManager.onMessage(
      created.gameId,
      wsAlice,
      JSON.stringify({ type: 'HELLO', token: alice.token }),
    );
    await roomManager.onMessage(
      created.gameId,
      wsBob,
      JSON.stringify({ type: 'HELLO', token: bob.token }),
    );
    await roomManager.onMessage(
      created.gameId,
      wsCharlie,
      JSON.stringify({ type: 'HELLO', token: charlie.token, asSpectator: true }),
    );

    expect(wsAlice.sent[0]).toMatchObject({ type: 'SESSION_OK', role: 'PLAYER', isHost: true });
    expect(wsCharlie.sent[0]).toMatchObject({ type: 'SESSION_OK', role: 'SPECTATOR', playerId: null });

    // 5. Lobby faction selection & ready -> Start Game
    await roomManager.onMessage(
      created.gameId,
      wsAlice,
      JSON.stringify({ type: 'SELECT_FACTION', faction: 'MARQUISE' }),
    );
    await roomManager.onMessage(
      created.gameId,
      wsBob,
      JSON.stringify({ type: 'SELECT_FACTION', faction: 'EYRIE' }),
    );
    await roomManager.onMessage(
      created.gameId,
      wsBob,
      JSON.stringify({ type: 'TOGGLE_READY', ready: true }),
    );
    await roomManager.onMessage(
      created.gameId,
      wsAlice,
      JSON.stringify({ type: 'START_GAME' }),
    );

    const syncAlice = wsAlice.last();
    const syncBob = wsBob.last();
    const syncCharlie = wsCharlie.last();

    expect(syncAlice.type).toBe('STATE_SYNC');
    expect(syncBob.type).toBe('STATE_SYNC');
    expect(syncCharlie.type).toBe('STATE_SYNC');

    if (
      syncAlice.type === 'STATE_SYNC' &&
      syncBob.type === 'STATE_SYNC' &&
      syncCharlie.type === 'STATE_SYNC'
    ) {
      // Alice sees ONLY her own hand; Bob sees ONLY his own hand; Charlie sees NEITHER!
      expect(syncAlice.view.players[created.playerId]!.hand).toHaveLength(3);
      expect(syncAlice.view.players[bobJoined.playerId]!.hand).toBeUndefined();
      expect(syncBob.view.players[bobJoined.playerId]!.hand).toHaveLength(3);
      expect(syncBob.view.players[created.playerId]!.hand).toBeUndefined();
      expect(syncCharlie.view.players[created.playerId]!.hand).toBeUndefined();
      expect(syncCharlie.view.players[bobJoined.playerId]!.hand).toBeUndefined();
      expect(syncAlice.legalInputs?.kind).toBe('CHOOSE_LOCATION');
      expect(syncBob.legalInputs).toBeNull();
      expect(syncCharlie.legalInputs).toBeNull();
      expect(syncAlice.timerState.remainingSeconds).toBeGreaterThan(0);
    }

    // 6. Spectator cannot submit decisions
    await roomManager.onMessage(
      created.gameId,
      wsCharlie,
      JSON.stringify({
        type: 'SUBMIT_DECISION',
        requestId: 'spec-1',
        expectedSeq: 0,
        input: { kind: 'CHOOSE_LOCATION', locationId: 'C1' },
      }),
    );
    expect(wsCharlie.last()).toMatchObject({
      type: 'ACTION_REJECTED',
      code: 'SPECTATOR_READONLY',
    });

    // 7. Bob cannot act on Alice's turn
    await roomManager.onMessage(
      created.gameId,
      wsBob,
      JSON.stringify({
        type: 'SUBMIT_DECISION',
        requestId: 'bob-wrong',
        expectedSeq: 0,
        input: { kind: 'CHOOSE_LOCATION', locationId: 'C1' },
      }),
    );
    expect(wsBob.last()).toMatchObject({
      type: 'ACTION_REJECTED',
      code: 'NOT_YOUR_TURN',
    });

    // 8. Alice places Keep in C1 (seq 0 -> 1)
    await roomManager.onMessage(
      created.gameId,
      wsAlice,
      JSON.stringify({
        type: 'SUBMIT_DECISION',
        requestId: 'alice-1',
        expectedSeq: 0,
        input: { kind: 'CHOOSE_LOCATION', locationId: 'C1' },
      }),
    );
    expect(wsAlice.last()).toMatchObject({
      type: 'ACTION_APPLIED',
      seq: 1,
      canUndoToSeq: 0,
    });

    // Duplicate stale seq -> STALE_SEQ
    await roomManager.onMessage(
      created.gameId,
      wsAlice,
      JSON.stringify({
        type: 'SUBMIT_DECISION',
        requestId: 'alice-stale',
        expectedSeq: 0,
        input: { kind: 'CHOOSE_LOCATION', locationId: 'C1' },
      }),
    );
    expect(wsAlice.last()).toMatchObject({
      type: 'ACTION_REJECTED',
      code: 'STALE_SEQ',
      currentSeq: 1,
    });

    // 9. Alice Undos seq 1 -> 0
    await roomManager.onMessage(
      created.gameId,
      wsAlice,
      JSON.stringify({
        type: 'REQUEST_UNDO',
        requestId: 'undo-1',
        expectedSeq: 1,
        targetSeq: 0,
      }),
    );
    expect(wsAlice.last()).toMatchObject({
      type: 'UNDO_APPLIED',
      seq: 0,
      undoneFromSeq: 1,
    });

    // 10. Alice finishes Marquise setup -> Bob's turn for Eyrie Leader; Bob cannot undo Alice's setup!
    for (const loc of ['C1', 'C1', 'C5', 'C9']) {
      const seq = (wsAlice.last() as Extract<ServerMessage, { type: 'STATE_SYNC' | 'ACTION_APPLIED' | 'UNDO_APPLIED' }>).seq;
      await roomManager.onMessage(
        created.gameId,
        wsAlice,
        JSON.stringify({
          type: 'SUBMIT_DECISION',
          requestId: `mq-${loc}`,
          expectedSeq: seq,
          input: { kind: 'CHOOSE_LOCATION', locationId: loc },
        }),
      );
    }

    // Now it's Bob's turn (seq 4) to pick Eyrie leader
    expect(wsBob.last()).toMatchObject({
      type: 'ACTION_APPLIED',
      seq: 4,
      canUndoToSeq: null, // Alice made seq 4, so Bob cannot undo it!
    });

    await roomManager.onMessage(
      created.gameId,
      wsBob,
      JSON.stringify({
        type: 'REQUEST_UNDO',
        requestId: 'bob-undo-alice',
        expectedSeq: 4,
        targetSeq: 3,
      }),
    );
    expect(wsBob.last()).toMatchObject({
      type: 'ACTION_REJECTED',
      code: 'UNDO_FORBIDDEN',
    });

    // 11. Reconnection test: Alice reconnects with lastKnownSeq=2 and gets missedEvents for seq 3..4
    const wsAlice2 = new MockSocket();
    roomManager.onConnect(created.gameId, wsAlice2, null);
    await roomManager.onMessage(
      created.gameId,
      wsAlice2,
      JSON.stringify({ type: 'HELLO', token: alice.token, lastKnownSeq: 2 }),
    );
    const reconnectSync = wsAlice2.last();
    expect(reconnectSync.type).toBe('STATE_SYNC');
    if (reconnectSync.type === 'STATE_SYNC') {
      expect(reconnectSync.seq).toBe(4);
      expect(reconnectSync.missedEvents.every((e) => e.seq > 2)).toBe(true);
      expect(reconnectSync.missedEvents.length).toBeGreaterThanOrEqual(2);
    }

    // 12. Room Chat: both players and spectators can send chat messages
    await roomManager.onMessage(
      created.gameId,
      wsCharlie,
      JSON.stringify({ type: 'SEND_CHAT', text: '¡Buena jugada!' }),
    );
    expect(wsAlice.last()).toMatchObject({
      type: 'CHAT_MESSAGE',
      senderName: 'Charlie',
      role: 'SPECTATOR',
      text: '¡Buena jugada!',
    });
    expect(wsBob.last()).toMatchObject({
      type: 'CHAT_MESSAGE',
      senderName: 'Charlie',
      text: '¡Buena jugada!',
    });

    // 13. HTTP history endpoint works and redacts for spectator
    const histRes = await app.request(`/api/games/${created.gameId}/history?fromSeq=-1`);
    expect(histRes.status).toBe(200);
    const hist = (await histRes.json()) as { viewerId: string | null; events: unknown[] };
    expect(hist.viewerId).toBeNull();
    expect(hist.events.length).toBeGreaterThan(0);
  });
});
