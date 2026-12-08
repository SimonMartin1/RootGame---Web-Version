import type { DecisionInput } from '@root/engine';
import type { ServerMessage } from '@root/shared';

export interface GameTransport {
  subscribe(listener: (msg: ServerMessage) => void): () => void;
  submitDecision(expectedSeq: number, input: DecisionInput): void;
  requestUndo(expectedSeq: number, targetSeq: number): void;
}
