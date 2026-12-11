import type { DecisionInput, FactionId } from '@root/engine';
import type { ClientMessage, ServerMessage } from '@root/shared';
import type { GameTransport } from './transport.js';

export interface WebSocketTransportOptions {
  gameId: string;
  token: string | null;
  asSpectator: boolean;
  onConnectionChange?: (connected: boolean) => void;
}

export class WebSocketTransport implements GameTransport {
  private ws: WebSocket | null = null;
  private closedManually = false;
  private lastKnownSeq: number | undefined = undefined;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private readonly listeners = new Set<(msg: ServerMessage) => void>();

  constructor(private readonly opts: WebSocketTransportOptions) {
    this.connect();
  }

  private connect(): void {
    if (this.closedManually) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/games/${this.opts.gameId}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.opts.onConnectionChange?.(true);
      this.sendRaw({
        type: 'HELLO',
        ...(this.opts.token ? { token: this.opts.token } : {}),
        asSpectator: this.opts.asSpectator,
        ...(this.lastKnownSeq !== undefined ? { lastKnownSeq: this.lastKnownSeq } : {}),
      });
      if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        this.sendRaw({ type: 'PING', ts: Date.now() });
      }, 25000);
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data)) as ServerMessage;
        if (msg.type === 'STATE_SYNC' || msg.type === 'ACTION_APPLIED' || msg.type === 'UNDO_APPLIED') {
          this.lastKnownSeq = msg.seq;
        }
        for (const listener of this.listeners) {
          listener(msg);
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = () => {
      this.opts.onConnectionChange?.(false);
      if (this.pingTimer !== null) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (!this.closedManually) {
        this.reconnectTimer = window.setTimeout(() => this.connect(), 1500);
      }
    };
  }

  private sendRaw(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  subscribe(listener: (msg: ServerMessage) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  submitDecision(expectedSeq: number, input: DecisionInput): void {
    this.sendRaw({
      type: 'SUBMIT_DECISION',
      requestId: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      expectedSeq,
      input,
    });
  }

  requestUndo(expectedSeq: number, targetSeq: number): void {
    this.sendRaw({
      type: 'REQUEST_UNDO',
      requestId: `undo-${Date.now()}`,
      expectedSeq,
      targetSeq,
    });
  }

  selectFaction(faction: FactionId | null): void {
    this.sendRaw({ type: 'SELECT_FACTION', faction });
  }

  toggleReady(ready: boolean): void {
    this.sendRaw({ type: 'TOGGLE_READY', ready });
  }

  startGame(): void {
    this.sendRaw({ type: 'START_GAME' });
  }

  sendChat(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    this.sendRaw({ type: 'SEND_CHAT', text: trimmed });
  }

  leaveGame(): void {
    this.sendRaw({ type: 'LEAVE_GAME' });
  }

  dispose(): void {
    this.closedManually = true;
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
    this.ws?.close();
    this.ws = null;
    this.listeners.clear();
  }
}
