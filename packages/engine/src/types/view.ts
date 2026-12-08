import type {
  BuildingType,
  CardId,
  ClearingId,
  ClearingSuit,
  EyrieDecreeColumn,
  EyrieLeaderId,
  FactionId,
  ItemId,
  LocationId,
  PlayerId,
  QuestId,
  Suit,
  TokenType,
  VagabondCharacterId,
  VagabondRelationship,
} from './ids.js';
import type { DecisionReason, PendingDecision } from './decisions.js';
import type { VictoryResult } from './events.js';
import type {
  DecreeEntry,
  ItemInstance,
  MarquiseFactionState,
  VagabondItemState,
} from './state.js';

export type RedactedClearingSlot =
  | { kind: 'EMPTY' }
  | { kind: 'RUIN' }
  | { kind: 'BUILDING'; owner: PlayerId; type: BuildingType };

export interface RedactedClearingState {
  warriors: Partial<Record<FactionId, number>>;
  slots: RedactedClearingSlot[];
  tokens: Partial<Record<TokenType, number>>;
}

export interface RedactedPlayerState {
  id: PlayerId;
  seatIndex: number;
  faction: FactionId;
  vp: number | null;
  activeDominance: { cardId: CardId; suit: Suit } | null;
  coalitionPartnerId: PlayerId | null;
  handCount: number;
  hand?: CardId[]; // only populated if viewerId === player.id
  craftedCards: CardId[];
  craftedItems: ItemId[];
}

export interface RedactedAllianceState {
  warriorSupply: number;
  officers: number;
  sympathyRemaining: number;
  basesRemaining: Record<ClearingSuit, boolean>;
  supportersCount: number;
  supporters?: CardId[]; // only populated if viewer is Alliance player
}

export interface RedactedEyrieState {
  warriorSupply: number;
  roostsRemaining: number;
  currentLeader: EyrieLeaderId | null;
  availableLeaders: EyrieLeaderId[];
  decree: Record<EyrieDecreeColumn, DecreeEntry[]>;
}

export interface RedactedVagabondState {
  character: VagabondCharacterId | null;
  items: Record<ItemId, VagabondItemState>;
  relationships: Record<PlayerId, VagabondRelationship>;
  questDeckCount: number;
  activeQuests: QuestId[];
  completedQuests: Record<ClearingSuit, number>;
}

export type RedactedPendingDecision =
  | PendingDecision
  | {
      kind: 'REDACTED';
      playerId: PlayerId;
      reason: DecisionReason;
    };

export interface PlayerView {
  viewerId: PlayerId | null; // null = spectator
  meta: {
    gameId: string;
    engineVersion: number;
    mapId: 'AUTUMN';
    playerCount: 2 | 3 | 4;
    seq: number;
    irreversibleSeq: number;
  };
  turn: {
    order: PlayerId[];
    activePlayerIndex: number;
    roundNumber: number;
    phase: 'SETUP' | 'BIRDSONG' | 'DAYLIGHT' | 'EVENING';
  };
  board: {
    clearings: Record<ClearingId, RedactedClearingState>;
    vagabondLocation: LocationId | null;
  };
  zones: {
    drawPileCount: number;
    discardPile: CardId[];
    availableDominance: CardId[];
    craftedItemSupply: ItemId[];
    removedItems: ItemId[];
    items: Record<ItemId, ItemInstance>;
  };
  players: Record<PlayerId, RedactedPlayerState>;
  factions: {
    marquise?: MarquiseFactionState;
    eyrie?: RedactedEyrieState;
    alliance?: RedactedAllianceState;
    vagabond?: RedactedVagabondState;
  };
  pendingDecision: RedactedPendingDecision | null;
  winner: VictoryResult | null;
}
