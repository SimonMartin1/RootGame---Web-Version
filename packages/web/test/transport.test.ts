import { describe, expect, it } from 'vitest';
import type { ServerMessage } from '@root/shared';
import { LocalHotSeatTransport } from '../src/localHotSeatTransport.js';

describe('LocalHotSeatTransport', () => {
  it('supports 4P hot-seat decisions, reversible Undo, rejecting Undo past irreversibleSeq, Spectator projection, and stepRandomBot', () => {
    const transport = new LocalHotSeatTransport(
      {
        gameId: 'hs-1',
        seed: 'hs-seed',
        players: [
          { id: 'p1', faction: 'MARQUISE' },
          { id: 'p2', faction: 'EYRIE' },
          { id: 'p3', faction: 'ALLIANCE' },
          { id: 'p4', faction: 'VAGABOND' },
        ],
      },
      120,
    );

    const messages: ServerMessage[] = [];
    const unsub = transport.subscribe((m) => messages.push(m));

    const initial = messages[0]!;
    expect(initial.type).toBe('STATE_SYNC');
    if (initial.type === 'STATE_SYNC') {
      expect(initial.seq).toBe(0);
      expect(initial.timerState.remainingSeconds).toBe(120);
      expect(initial.view.pendingDecision?.playerId).toBe('p1');
      expect(initial.canUndoToSeq).toBeNull();
    }

    // Submit Marquise corner setup (reversible)
    transport.submitDecision(0, { kind: 'CHOOSE_LOCATION', locationId: 'C1' });
    const afterCorner = messages[messages.length - 1]!;
    expect(afterCorner.type).toBe('ACTION_APPLIED');
    if (afterCorner.type === 'ACTION_APPLIED') {
      expect(afterCorner.seq).toBe(1);
      expect(afterCorner.canUndoToSeq).toBe(0);
    }

    // Undo back to seq 0
    transport.requestUndo(1, 0);
    const afterUndo = messages[messages.length - 1]!;
    expect(afterUndo.type).toBe('UNDO_APPLIED');
    if (afterUndo.type === 'UNDO_APPLIED') {
      expect(afterUndo.seq).toBe(0);
      expect(afterUndo.canUndoToSeq).toBeNull();
    }

    // Step bot forward until an irreversible event (like dice roll or card draw) or 40 steps
    for (let i = 0; i < 40; i++) {
      transport.stepRandomBot();
    }

    // Attempt Undo past irreversibleSeq -> must be rejected with UNDO_FORBIDDEN
    const curSeq = transport.getCurrentSeq();
    transport.requestUndo(curSeq, 0);
    const undoDenied = messages[messages.length - 1]!;
    expect(undoDenied.type).toBe('ACTION_REJECTED');
    if (undoDenied.type === 'ACTION_REJECTED') {
      expect(undoDenied.code).toBe('UNDO_FORBIDDEN');
    }

    // Switch to Spectator -> all hands, supporters, and pendingDecision pools hidden, readonly enforced
    transport.setViewerMode('SPECTATOR');
    const specMsg = messages[messages.length - 1]!;
    expect(specMsg.type).toBe('STATE_SYNC');
    if (specMsg.type === 'STATE_SYNC') {
      expect(specMsg.view.viewerId).toBeNull();
      expect(specMsg.legalInputs).toBeNull();
      expect(specMsg.canUndoToSeq).toBeNull();
      for (const p of Object.values(specMsg.view.players)) {
        expect(p.hand).toBeUndefined();
      }
      expect(specMsg.view.factions.alliance?.supporters).toBeUndefined();
    }

    transport.submitDecision(transport.getCurrentSeq(), {
      kind: 'CHOOSE_OPTION',
      optionId: 'ANY',
    });
    const rejected = messages[messages.length - 1]!;
    expect(rejected.type).toBe('ACTION_REJECTED');
    if (rejected.type === 'ACTION_REJECTED') {
      expect(rejected.code).toBe('SPECTATOR_READONLY');
    }

    unsub();
  });
});
