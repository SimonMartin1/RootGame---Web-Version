import { z } from 'zod';
import type {
  DecisionInput,
  FactionId,
  LegalInputs,
  PlayerId,
  PlayerView,
  RedactedEvent,
} from '@root/engine';

export const FactionIdSchema = z.enum(['MARQUISE', 'EYRIE', 'ALLIANCE', 'VAGABOND']);
export const MapIdSchema = z.literal('AUTUMN');

export const TimerConfigSchema = z.object({
  enabled: z.boolean(),
  secondsPerTurn: z.number().int().min(30).max(3600),
});
export type TimerConfig = z.infer<typeof TimerConfigSchema>;

export const TimerStateSchema = z.object({
  deadlineAt: z.string().datetime().nullable(),
  remainingSeconds: z.number().int().min(0).nullable(),
  paused: z.boolean(),
});
export type TimerState = z.infer<typeof TimerStateSchema>;

export const CreateGameRequestSchema = z.object({
  playerCount: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  mapId: MapIdSchema.default('AUTUMN'),
  allowSpectators: z.boolean().default(true),
  turnTimer: TimerConfigSchema.nullable().default(null),
});
export type CreateGameRequest = z.infer<typeof CreateGameRequestSchema>;

export const AuthSessionRequestSchema = z.object({
  username: z.string().trim().min(2).max(32),
  recoveryCode: z.string().trim().min(4).max(64).optional(),
});
export type AuthSessionRequest = z.infer<typeof AuthSessionRequestSchema>;

export const LocationIdSchema = z.enum([
  'C1',
  'C2',
  'C3',
  'C4',
  'C5',
  'C6',
  'C7',
  'C8',
  'C9',
  'C10',
  'C11',
  'C12',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
]);

export const DecisionInputSchema: z.ZodType<DecisionInput> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('CHOOSE_OPTION'), optionId: z.string().min(1) }),
  z.object({ kind: z.literal('CHOOSE_LOCATION'), locationId: LocationIdSchema }),
  z.object({ kind: z.literal('CHOOSE_CARDS'), cardIds: z.array(z.string().min(1)) }),
  z.object({
    kind: z.literal('CHOOSE_MOVE'),
    from: LocationIdSchema,
    to: LocationIdSchema,
    count: z.number().int().min(1),
    allyCount: z.number().int().min(0).optional(),
  }),
  z.object({ kind: z.literal('ASSIGN_LOSSES'), targetIds: z.array(z.string().min(1)) }),
  z.object({ kind: z.literal('ORDER_TRIGGERS'), orderedTriggerIds: z.array(z.string().min(1)) }),
]);

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('HELLO'),
    token: z.string().optional(),
    asSpectator: z.boolean().optional(),
    lastKnownSeq: z.number().int().min(0).optional(),
  }),
  z.object({
    type: z.literal('PING'),
    ts: z.number(),
  }),
  z.object({
    type: z.literal('SELECT_FACTION'),
    faction: FactionIdSchema.nullable(),
  }),
  z.object({
    type: z.literal('TOGGLE_READY'),
    ready: z.boolean(),
  }),
  z.object({
    type: z.literal('START_GAME'),
  }),
  z.object({
    type: z.literal('SUBMIT_DECISION'),
    requestId: z.string().min(1),
    expectedSeq: z.number().int().min(0),
    input: DecisionInputSchema,
  }),
  z.object({
    type: z.literal('REQUEST_UNDO'),
    requestId: z.string().min(1),
    expectedSeq: z.number().int().min(0),
    targetSeq: z.number().int().min(0),
  }),
  z.object({
    type: z.literal('SYNC_REQUEST'),
    lastKnownSeq: z.number().int().min(0).optional(),
  }),
  z.object({
    type: z.literal('SEND_CHAT'),
    text: z.string().trim().min(1).max(240),
  }),
  z.object({ type: z.literal('LEAVE_GAME') }),
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export interface LobbyPlayer {
  playerId: PlayerId;
  username: string;
  seatIndex: number;
  faction: FactionId | null;
  isBot: boolean;
  isReady: boolean;
  isHost: boolean;
  isConnected: boolean;
}

export type RejectCode =
  | 'STALE_SEQ'
  | 'NOT_YOUR_TURN'
  | 'ILLEGAL_INPUT'
  | 'UNDO_FORBIDDEN'
  | 'SPECTATOR_READONLY'
  | 'INVALID_PAYLOAD';

export type ServerMessage =
  | {
      type: 'SESSION_OK';
      role: 'PLAYER' | 'SPECTATOR';
      playerId: PlayerId | null;
      seatIndex: number | null;
      isHost: boolean;
    }
  | { type: 'PONG'; ts: number }
  | {
      type: 'PLAYER_PRESENCE';
      connectedPlayerIds: PlayerId[];
      spectatorCount: number;
    }
  | {
      type: 'LOBBY_STATE';
      code: string;
      status: 'LOBBY';
      allowSpectators: boolean;
      turnTimer: TimerConfig | null;
      players: LobbyPlayer[];
      reachSum: number;
      canStart: boolean;
    }
  | {
      type: 'STATE_SYNC';
      seq: number;
      irreversibleSeq: number;
      canUndoToSeq: number | null;
      timerState: TimerState;
      view: PlayerView;
      legalInputs: LegalInputs | null;
      missedEvents: RedactedEvent[];
    }
  | {
      type: 'ACTION_APPLIED';
      requestId?: string;
      seq: number;
      irreversibleSeq: number;
      canUndoToSeq: number | null;
      timerState: TimerState;
      view: PlayerView;
      legalInputs: LegalInputs | null;
      events: RedactedEvent[];
    }
  | {
      type: 'UNDO_APPLIED';
      requestId?: string;
      seq: number;
      irreversibleSeq: number;
      canUndoToSeq: number | null;
      timerState: TimerState;
      view: PlayerView;
      legalInputs: LegalInputs | null;
      undoneFromSeq: number;
    }
  | {
      type: 'TIMER_EXPIRED';
      seq: number;
      timedOutPlayerId: PlayerId;
      timerState: TimerState;
    }
  | {
      type: 'CHAT_MESSAGE';
      id: string;
      senderName: string;
      faction: FactionId | null;
      role: 'PLAYER' | 'SPECTATOR';
      text: string;
      ts: number;
    }
  | {
      type: 'ACTION_REJECTED';
      requestId: string;
      code: RejectCode;
      message: string;
      currentSeq: number;
    };
