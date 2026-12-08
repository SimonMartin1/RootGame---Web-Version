import type {
  BuildingType,
  CardId,
  ClearingId,
  ClearingSuit,
  EyrieDecreeColumn,
  EyrieLeaderId,
  FactionId,
  ItemId,
  ItemType,
  LocationId,
  PlayerId,
  QuestId,
  Suit,
  TokenType,
  VagabondCharacterId,
  VagabondRelationship,
} from './ids.js';
import type { PendingDecision } from './decisions.js';
import type { VictoryResult } from './events.js';
import type { Frame } from './frames.js';

export interface RngState {
  s0: number;
  s1: number;
  s2: number;
  s3: number;
}

export type ClearingSlot =
  | { kind: 'EMPTY' }
  | { kind: 'RUIN'; hiddenItemId: ItemId }
  | { kind: 'BUILDING'; owner: PlayerId; type: BuildingType };

export interface ClearingState {
  warriors: Partial<Record<FactionId, number>>;
  slots: ClearingSlot[];
  tokens: Partial<Record<TokenType, number>>;
}

export interface ItemInstance {
  id: ItemId;
  type: ItemType;
  origin: 'SUPPLY' | 'RUIN' | 'VAGABOND';
}

export interface PlayerState {
  id: PlayerId;
  seatIndex: number;
  faction: FactionId;
  vp: number | null;
  activeDominance: { cardId: CardId; suit: Suit } | null;
  coalitionPartnerId: PlayerId | null;
  hand: CardId[];
  craftedCards: CardId[];
  craftedItems: ItemId[];
}

export type DecreeEntry =
  | { entryId: string; kind: 'VIZIER' }
  | { entryId: string; kind: 'CARD'; cardId: CardId };

export interface MarquiseFactionState {
  warriorSupply: number;
  woodSupply: number;
  keepDestroyed: boolean;
  buildingsRemaining: {
    sawmill: number;
    workshop: number;
    recruiter: number;
  };
}

export interface EyrieFactionState {
  warriorSupply: number;
  roostsRemaining: number;
  currentLeader: EyrieLeaderId | null;
  availableLeaders: EyrieLeaderId[];
  decree: Record<EyrieDecreeColumn, DecreeEntry[]>;
  resolvedDecreeEntryIds: string[];
}

export interface AllianceFactionState {
  warriorSupply: number;
  officers: number;
  sympathyRemaining: number;
  basesRemaining: Record<ClearingSuit, boolean>;
  supporters: CardId[];
}

export interface VagabondItemState {
  zone: 'SATCHEL' | 'TRACK' | 'DAMAGED';
  status: 'READY' | 'EXHAUSTED';
}

export interface VagabondFactionState {
  character: VagabondCharacterId | null;
  items: Record<ItemId, VagabondItemState>;
  relationships: Record<PlayerId, VagabondRelationship>;
  questDeck: QuestId[];
  activeQuests: QuestId[];
  completedQuests: Record<ClearingSuit, number>;
}

export interface FactionStates {
  marquise?: MarquiseFactionState;
  eyrie?: EyrieFactionState;
  alliance?: AllianceFactionState;
  vagabond?: VagabondFactionState;
}

export interface GameState {
  meta: {
    gameId: string;
    engineVersion: number;
    mapId: 'AUTUMN';
    playerCount: 2 | 3 | 4;
    seq: number;
    irreversibleSeq: number;
  };
  rng: RngState;
  turn: {
    order: PlayerId[];
    activePlayerIndex: number;
    roundNumber: number;
    phase: 'SETUP' | 'BIRDSONG' | 'DAYLIGHT' | 'EVENING';
    flags: {
      usedCraftLocations: string[];
      usedPersistentCards: CardId[];
      marquiseActionsRemaining: number;
      marquiseRecruitedThisTurn: boolean;
      eyrieBirdAddedToDecreeThisTurn: boolean;
      vagabondAidsThisTurn: Partial<Record<PlayerId, number>>;
    };
  };
  board: {
    clearings: Record<ClearingId, ClearingState>;
    vagabondLocation: LocationId | null;
  };
  zones: {
    drawPile: CardId[];
    discardPile: CardId[];
    availableDominance: CardId[];
    craftedItemSupply: ItemId[];
    removedItems: ItemId[];
    items: Record<ItemId, ItemInstance>;
  };
  players: Record<PlayerId, PlayerState>;
  factions: FactionStates;
  execStack: Frame[];
  pendingDecision: PendingDecision | null;
  winner: VictoryResult | null;
}
