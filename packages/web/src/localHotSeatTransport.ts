import {
  applyDecision,
  createGame,
  createRngFromSeed,
  EngineValidationError,
  getLegalInputs,
  nextInt,
  projectState,
  redactEvent,
  type CreateGameConfig,
  type DecisionInput,
  type DomainEvent,
  type GameState,
  type LegalInputs,
  type PlayerId,
  type RngState,
} from '@root/engine';
import type { ServerMessage, TimerState } from '@root/shared';
import type { GameTransport } from './transport.js';

export type ViewerMode = 'AUTO' | 'SPECTATOR' | PlayerId;

interface HistorySnapshot {
  seq: number;
  state: GameState;
  actorId?: PlayerId; // actor who produced this state from seq-1
}

export class LocalHotSeatTransport implements GameTransport {
  private snapshots: HistorySnapshot[] = [];
  private rawEvents: DomainEvent[] = [];
  private currentState: GameState;
  private viewerMode: ViewerMode = 'AUTO';
  private botRng: RngState;
  private readonly turnTimerSeconds: number | null;
  private readonly listeners = new Set<(msg: ServerMessage) => void>();

  constructor(config: CreateGameConfig, turnTimerSeconds: number | null = null) {
    const initial = createGame(config);
    this.currentState = initial.state;
    this.snapshots = [{ seq: initial.state.meta.seq, state: initial.state }];
    this.rawEvents = [...initial.events];
    this.botRng = createRngFromSeed(`${config.seed}-ui-bot`);
    this.turnTimerSeconds = turnTimerSeconds;
  }

  subscribe(listener: (msg: ServerMessage) => void): () => void {
    this.listeners.add(listener);
    listener(this.buildStateSync());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getViewerMode(): ViewerMode {
    return this.viewerMode;
  }

  setViewerMode(mode: ViewerMode): void {
    this.viewerMode = mode;
    this.broadcast(this.buildStateSync());
  }

  getCurrentSeq(): number {
    return this.currentState.meta.seq;
  }

  private getResolvedViewerId(state: GameState = this.currentState): PlayerId | null {
    if (this.viewerMode === 'SPECTATOR') return null;
    if (this.viewerMode === 'AUTO') {
      return (
        state.pendingDecision?.playerId ??
        state.turn.order[state.turn.activePlayerIndex] ??
        null
      );
    }
    return this.viewerMode;
  }

  private getCanUndoToSeq(state: GameState, viewerId: PlayerId | null): number | null {
    if (viewerId === null || this.snapshots.length <= 1) return null;
    const prev = this.snapshots[this.snapshots.length - 2]!;
    const currentSnap = this.snapshots[this.snapshots.length - 1]!;
    if (prev.seq < state.meta.irreversibleSeq) return null;
    if (this.viewerMode !== 'AUTO' && currentSnap.actorId !== viewerId) return null;
    return prev.seq;
  }

  private getLegalInputsForViewer(
    state: GameState,
    viewerId: PlayerId | null,
  ): LegalInputs | null {
    if (!state.pendingDecision || viewerId === null) return null;
    if (state.pendingDecision.playerId !== viewerId) return null;
    return getLegalInputs(state);
  }

  private buildTimerState(): TimerState {
    return {
      deadlineAt: null,
      remainingSeconds: this.turnTimerSeconds,
      paused: false,
    };
  }

  private buildStateSync(): Extract<ServerMessage, { type: 'STATE_SYNC' }> {
    const viewerId = this.getResolvedViewerId();
    return {
      type: 'STATE_SYNC',
      seq: this.currentState.meta.seq,
      irreversibleSeq: this.currentState.meta.irreversibleSeq,
      canUndoToSeq: this.getCanUndoToSeq(this.currentState, viewerId),
      timerState: this.buildTimerState(),
      view: projectState(this.currentState, viewerId),
      legalInputs: this.getLegalInputsForViewer(this.currentState, viewerId),
      missedEvents: this.rawEvents.map((e) => redactEvent(e, viewerId)),
    };
  }

  private broadcast(msg: ServerMessage): void {
    for (const listener of this.listeners) {
      listener(msg);
    }
  }

  submitDecision(expectedSeq: number, input: DecisionInput): void {
    if (expectedSeq !== this.currentState.meta.seq) {
      this.broadcast({
        type: 'ACTION_REJECTED',
        requestId: `local-${Date.now()}`,
        code: 'STALE_SEQ',
        message: `Secuencia desactualizada (${expectedSeq} != ${this.currentState.meta.seq})`,
        currentSeq: this.currentState.meta.seq,
      });
      return;
    }

    if (this.viewerMode === 'SPECTATOR') {
      this.broadcast({
        type: 'ACTION_REJECTED',
        requestId: `local-${Date.now()}`,
        code: 'SPECTATOR_READONLY',
        message: 'El modo espectador es de solo lectura.',
        currentSeq: this.currentState.meta.seq,
      });
      return;
    }

    const pd = this.currentState.pendingDecision;
    if (!pd) {
      this.broadcast({
        type: 'ACTION_REJECTED',
        requestId: `local-${Date.now()}`,
        code: 'NOT_YOUR_TURN',
        message: 'No hay una decisión pendiente.',
        currentSeq: this.currentState.meta.seq,
      });
      return;
    }

    if (this.viewerMode !== 'AUTO' && this.viewerMode !== pd.playerId) {
      this.broadcast({
        type: 'ACTION_REJECTED',
        requestId: `local-${Date.now()}`,
        code: 'NOT_YOUR_TURN',
        message: `Le toca decidir a ${pd.playerId}.`,
        currentSeq: this.currentState.meta.seq,
      });
      return;
    }

    try {
      const res = applyDecision(this.currentState, pd.playerId, input);
      this.currentState = res.state;
      this.snapshots.push({
        seq: res.state.meta.seq,
        state: res.state,
        actorId: pd.playerId,
      });
      this.rawEvents.push(...res.events);

      const viewerId = this.getResolvedViewerId(res.state);
      this.broadcast({
        type: 'ACTION_APPLIED',
        seq: res.state.meta.seq,
        irreversibleSeq: res.state.meta.irreversibleSeq,
        canUndoToSeq: this.getCanUndoToSeq(res.state, viewerId),
        timerState: this.buildTimerState(),
        view: projectState(res.state, viewerId),
        legalInputs: this.getLegalInputsForViewer(res.state, viewerId),
        events: res.events.map((e) => redactEvent(e, viewerId)),
      });
    } catch (err) {
      const message =
        err instanceof EngineValidationError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Error desconocido';
      this.broadcast({
        type: 'ACTION_REJECTED',
        requestId: `local-${Date.now()}`,
        code: 'ILLEGAL_INPUT',
        message,
        currentSeq: this.currentState.meta.seq,
      });
    }
  }

  requestUndo(expectedSeq: number, targetSeq: number): void {
    if (expectedSeq !== this.currentState.meta.seq) {
      this.broadcast({
        type: 'ACTION_REJECTED',
        requestId: `undo-${Date.now()}`,
        code: 'STALE_SEQ',
        message: 'Secuencia desactualizada para Undo.',
        currentSeq: this.currentState.meta.seq,
      });
      return;
    }

    if (this.viewerMode === 'SPECTATOR') {
      this.broadcast({
        type: 'ACTION_REJECTED',
        requestId: `undo-${Date.now()}`,
        code: 'SPECTATOR_READONLY',
        message: 'El modo espectador no puede deshacer jugadas.',
        currentSeq: this.currentState.meta.seq,
      });
      return;
    }

    if (
      targetSeq < this.currentState.meta.irreversibleSeq ||
      targetSeq >= this.currentState.meta.seq
    ) {
      this.broadcast({
        type: 'ACTION_REJECTED',
        requestId: `undo-${Date.now()}`,
        code: 'UNDO_FORBIDDEN',
        message: 'No se puede deshacer más allá de una tirada de dados o revelación oculta.',
        currentSeq: this.currentState.meta.seq,
      });
      return;
    }

    const snapIdx = this.snapshots.findIndex((s) => s.seq === targetSeq);
    if (snapIdx === -1) {
      this.broadcast({
        type: 'ACTION_REJECTED',
        requestId: `undo-${Date.now()}`,
        code: 'UNDO_FORBIDDEN',
        message: `Snapshot ${targetSeq} no disponible.`,
        currentSeq: this.currentState.meta.seq,
      });
      return;
    }

    const undoneFromSeq = this.currentState.meta.seq;
    const restored = this.snapshots[snapIdx]!.state;
    this.currentState = structuredClone(restored);
    this.snapshots = this.snapshots.slice(0, snapIdx + 1);
    this.rawEvents = this.rawEvents.filter((e) => e.seq <= targetSeq);

    const viewerId = this.getResolvedViewerId(this.currentState);
    this.broadcast({
      type: 'UNDO_APPLIED',
      seq: this.currentState.meta.seq,
      irreversibleSeq: this.currentState.meta.irreversibleSeq,
      canUndoToSeq: this.getCanUndoToSeq(this.currentState, viewerId),
      timerState: this.buildTimerState(),
      view: projectState(this.currentState, viewerId),
      legalInputs: this.getLegalInputsForViewer(this.currentState, viewerId),
      undoneFromSeq,
    });
  }

  stepRandomBot(): void {
    const pd = this.currentState.pendingDecision;
    if (!pd || this.currentState.winner) return;

    const pick = (len: number): number => {
      const [idx, next] = nextInt(this.botRng, len);
      this.botRng = next;
      return idx;
    };

    let input: DecisionInput;
    switch (pd.kind) {
      case 'CHOOSE_OPTION':
        input = {
          kind: 'CHOOSE_OPTION',
          optionId: pd.options[pick(pd.options.length)]!.id,
        };
        break;
      case 'CHOOSE_LOCATION':
        input = {
          kind: 'CHOOSE_LOCATION',
          locationId: pd.locationIds[pick(pd.locationIds.length)]!,
        };
        break;
      case 'CHOOSE_CARDS': {
        const span = pd.max - pd.min + 1;
        const count = pd.min + (span > 1 ? pick(span) : 0);
        const pool = [...pd.pool];
        const cardIds: string[] = [];
        for (let i = 0; i < count && pool.length > 0; i++) {
          cardIds.push(pool.splice(pick(pool.length), 1)[0]!);
        }
        input = { kind: 'CHOOSE_CARDS', cardIds };
        break;
      }
      case 'CHOOSE_MOVE': {
        const spec = pd.allowedMoves[pick(pd.allowedMoves.length)]!;
        const span = spec.maxCount - spec.minCount + 1;
        const count = spec.minCount + (span > 1 ? pick(span) : 0);
        input = { kind: 'CHOOSE_MOVE', from: spec.from, to: spec.to, count };
        break;
      }
      case 'ASSIGN_LOSSES': {
        const pool = [...pd.targets];
        const targetIds: string[] = [];
        for (let i = 0; i < pd.hitsRemaining && pool.length > 0; i++) {
          targetIds.push(pool.splice(pick(pool.length), 1)[0]!.targetId);
        }
        input = { kind: 'ASSIGN_LOSSES', targetIds };
        break;
      }
      case 'ORDER_TRIGGERS': {
        const rem = [...pd.triggers];
        const orderedTriggerIds: string[] = [];
        while (rem.length > 0) {
          orderedTriggerIds.push(rem.splice(pick(rem.length), 1)[0]!.triggerId);
        }
        input = { kind: 'ORDER_TRIGGERS', orderedTriggerIds };
        break;
      }
    }

    const prevMode = this.viewerMode;
    if (this.viewerMode === 'SPECTATOR' || this.viewerMode !== pd.playerId) {
      this.viewerMode = 'AUTO';
    }
    this.submitDecision(this.currentState.meta.seq, input);
    if (prevMode !== this.viewerMode) {
      this.setViewerMode(prevMode);
    }
  }
}
