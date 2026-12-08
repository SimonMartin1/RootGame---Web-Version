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
  VagabondRelationship,
} from './ids.js';
import type { RemovalCause, RemovedPieceRecord } from './frames.js';

export type VictoryKind = 'POINTS' | 'DOMINANCE' | 'COALITION';

export interface VictoryResult {
  winnerIds: PlayerId[];
  kind: VictoryKind;
  suit?: Suit;
}

export type DomainEvent =
  | {
      seq: number;
      type: 'PIECES_MOVED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      faction: FactionId;
      from: LocationId;
      to: LocationId;
      count: number;
      allyPlayerId?: PlayerId;
      allyCount?: number;
    }
  | {
      seq: number;
      type: 'BATTLE_STARTED';
      revealsHiddenInfo: false;
      battleId: string;
      clearingId: ClearingId;
      attackerPlayerId: PlayerId;
      defenderPlayerId: PlayerId;
    }
  | {
      seq: number;
      type: 'AMBUSH_PLAYED';
      revealsHiddenInfo: false;
      battleId: string;
      playerId: PlayerId;
      cardId: CardId;
    }
  | {
      seq: number;
      type: 'AMBUSH_CANCELED';
      revealsHiddenInfo: false;
      battleId: string;
      defenderCardId: CardId;
      attackerCardId: CardId;
    }
  | {
      seq: number;
      type: 'DICE_ROLLED';
      revealsHiddenInfo: true;
      battleId: string;
      dice: [number, number];
      attackerRolledHits: number;
      defenderRolledHits: number;
    }
  | {
      seq: number;
      type: 'BATTLE_MODIFIER_USED';
      revealsHiddenInfo: false;
      battleId: string;
      playerId: PlayerId;
      cardName: 'BRUTAL_TACTICS' | 'SAPPERS' | 'COMMANDER';
      extraHits: number;
    }
  | {
      seq: number;
      type: 'BATTLE_MITIGATION_USED';
      revealsHiddenInfo: false;
      battleId: string;
      playerId: PlayerId;
      cardId: CardId;
    }
  | {
      seq: number;
      type: 'PIECES_REMOVED_BATCH';
      revealsHiddenInfo: false;
      clearingId: ClearingId;
      cause: RemovalCause;
      removed: RemovedPieceRecord[];
    }
  | {
      seq: number;
      type: 'VAGABOND_ITEMS_DAMAGED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      itemIds: ItemId[];
    }
  | {
      seq: number;
      type: 'VP_SCORED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      amount: number;
      newTotal: number;
      reason: string;
    }
  | {
      seq: number;
      type: 'CARDS_DRAWN';
      revealsHiddenInfo: true;
      playerId: PlayerId;
      destination: 'HAND' | 'SUPPORTERS';
      cardIds: CardId[];
      deckReshuffled: boolean;
    }
  | {
      seq: number;
      type: 'CARD_DISCARDED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      cardId: CardId;
      from: 'HAND' | 'CRAFTED' | 'SUPPORTERS' | 'DECREE';
    }
  | {
      seq: number;
      type: 'DOMINANCE_RETURNED_TO_AVAILABLE';
      revealsHiddenInfo: false;
      cardId: CardId;
    }
  | {
      seq: number;
      type: 'HAND_REVEALED';
      revealsHiddenInfo: true;
      ownerId: PlayerId;
      viewerTargetId: PlayerId;
      cardIds: CardId[];
    }
  | {
      seq: number;
      type: 'OUTRAGE_CARD_GIVEN';
      revealsHiddenInfo: false;
      fromPlayerId: PlayerId;
      alliancePlayerId: PlayerId;
      clearingId: ClearingId;
      cardId: CardId;
      discardedForLimit: boolean;
    }
  | {
      seq: number;
      type: 'FIELD_HOSPITALS_USED';
      revealsHiddenInfo: false;
      marquisePlayerId: PlayerId;
      fromClearingId: ClearingId;
      keepClearingId: ClearingId;
      cardId: CardId;
      restoredCount: number;
    }
  | {
      seq: number;
      type: 'WA_BASE_LOST';
      revealsHiddenInfo: false;
      alliancePlayerId: PlayerId;
      baseSuit: ClearingSuit;
      discardedSupportersCount: number;
      officersReturned: number;
    }
  | {
      seq: number;
      type: 'VAGABOND_RELATIONSHIP_CHANGED';
      revealsHiddenInfo: false;
      targetPlayerId: PlayerId;
      previous: VagabondRelationship;
      next: VagabondRelationship;
    }
  | {
      seq: number;
      type: 'GAME_WON';
      revealsHiddenInfo: false;
      result: VictoryResult;
    }
  | {
      seq: number;
      type: 'GAME_CREATED';
      revealsHiddenInfo: true;
      gameId: string;
      playerOrder: PlayerId[];
    }
  | {
      seq: number;
      type: 'SETUP_STEP_COMPLETED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      faction: FactionId;
      detail: string;
    }
  | {
      seq: number;
      type: 'TURN_STARTED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      roundNumber: number;
    }
  | {
      seq: number;
      type: 'PHASE_CHANGED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      phase: 'BIRDSONG' | 'DAYLIGHT' | 'EVENING';
    }
  | {
      seq: number;
      type: 'CARD_CRAFTED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      cardId: CardId;
      itemId?: ItemId;
      vpGained: number;
    }
  | {
      seq: number;
      type: 'BUILDING_PLACED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      clearingId: ClearingId;
      buildingType: BuildingType;
      slotIndex: number;
    }
  | {
      seq: number;
      type: 'TOKEN_PLACED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      clearingId: ClearingId;
      tokenType: TokenType;
      count: number;
    }
  | {
      seq: number;
      type: 'WARRIORS_PLACED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      clearingId: ClearingId;
      count: number;
      source?: 'PLACE' | 'RECRUIT';
    }
  | {
      seq: number;
      type: 'EYRIE_LEADER_CHOSEN';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      leaderId: EyrieLeaderId;
    }
  | {
      seq: number;
      type: 'EYRIE_DECREE_ADDED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      column: EyrieDecreeColumn;
      cardId: CardId;
    }
  | {
      seq: number;
      type: 'EYRIE_TURMOIL';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      birdCount: number;
      vpLost: number;
      purgedCardIds: CardId[];
    }
  | {
      seq: number;
      type: 'DOMINANCE_ACTIVATED';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      cardId: CardId;
      suit: Suit;
    }
  | {
      seq: number;
      type: 'DOMINANCE_TAKEN';
      revealsHiddenInfo: false;
      playerId: PlayerId;
      dominanceCardId: CardId;
      spentCardId: CardId;
    }
  | {
      seq: number;
      type: 'CARD_STOLEN';
      revealsHiddenInfo: true;
      fromPlayerId: PlayerId;
      toPlayerId: PlayerId;
      cardId: CardId;
    }
  | {
      seq: number;
      type: 'WA_REVOLT';
      revealsHiddenInfo: false;
      alliancePlayerId: PlayerId;
      clearingId: ClearingId;
      baseSuit: ClearingSuit;
      warriorsPlaced: number;
      officerGained: boolean;
    }
  | {
      seq: number;
      type: 'WA_SYMPATHY_SPREAD';
      revealsHiddenInfo: false;
      alliancePlayerId: PlayerId;
      clearingId: ClearingId;
      supportersSpent: number;
      vpGained: number;
    }
  | {
      seq: number;
      type: 'WA_MOBILIZED';
      revealsHiddenInfo: false;
      alliancePlayerId: PlayerId;
      cardId: CardId;
    }
  | {
      seq: number;
      type: 'WA_TRAINED';
      revealsHiddenInfo: false;
      alliancePlayerId: PlayerId;
      cardId: CardId;
    }
  | {
      seq: number;
      type: 'WA_ORGANIZED';
      revealsHiddenInfo: false;
      alliancePlayerId: PlayerId;
      clearingId: ClearingId;
      vpGained: number;
    }
  | {
      seq: number;
      type: 'RUIN_EXPLORED';
      revealsHiddenInfo: true;
      vagabondPlayerId: PlayerId;
      clearingId: ClearingId;
      itemId: ItemId;
      itemType: ItemType;
    }
  | {
      seq: number;
      type: 'VAGABOND_AIDED';
      revealsHiddenInfo: false;
      vagabondPlayerId: PlayerId;
      targetPlayerId: PlayerId;
      cardId: CardId;
      takenItemId?: ItemId;
    }
  | {
      seq: number;
      type: 'VAGABOND_QUEST_COMPLETED';
      revealsHiddenInfo: false;
      vagabondPlayerId: PlayerId;
      questId: QuestId;
      reward: 'VP' | 'DRAW_2';
    }
  | {
      seq: number;
      type: 'VAGABOND_STRIKE';
      revealsHiddenInfo: false;
      vagabondPlayerId: PlayerId;
      targetPlayerId: PlayerId;
      clearingId: ClearingId;
    }
  | {
      seq: number;
      type: 'VAGABOND_ITEM_REPAIRED';
      revealsHiddenInfo: false;
      vagabondPlayerId: PlayerId;
      itemIds: ItemId[];
    }
  | {
      seq: number;
      type: 'VAGABOND_ITEM_REMOVED';
      revealsHiddenInfo: false;
      vagabondPlayerId: PlayerId;
      itemId: ItemId;
    }
  | {
      seq: number;
      type: 'VAGABOND_COALITION_FORMED';
      revealsHiddenInfo: false;
      vagabondPlayerId: PlayerId;
      partnerPlayerId: PlayerId;
      cardId: CardId;
    };

export type RedactedEvent =
  | Exclude<
      DomainEvent,
      | { type: 'CARDS_DRAWN' }
      | { type: 'HAND_REVEALED' }
      | { type: 'OUTRAGE_CARD_GIVEN' }
      | { type: 'CARD_STOLEN' }
      | { type: 'WA_MOBILIZED' }
      | { type: 'VAGABOND_AIDED' }
    >
  | {
      seq: number;
      type: 'CARDS_DRAWN';
      revealsHiddenInfo: true;
      playerId: PlayerId;
      destination: 'HAND' | 'SUPPORTERS';
      count: number;
      cardIds?: CardId[];
      deckReshuffled: boolean;
    }
  | {
      seq: number;
      type: 'HAND_REVEALED';
      revealsHiddenInfo: true;
      ownerId: PlayerId;
      viewerTargetId: PlayerId;
      count: number;
      cardIds?: CardId[];
    }
  | {
      seq: number;
      type: 'OUTRAGE_CARD_GIVEN';
      revealsHiddenInfo: false;
      fromPlayerId: PlayerId;
      alliancePlayerId: PlayerId;
      clearingId: ClearingId;
      count: 1;
      cardId?: CardId;
      discardedForLimit: boolean;
    }
  | {
      seq: number;
      type: 'CARD_STOLEN';
      revealsHiddenInfo: true;
      fromPlayerId: PlayerId;
      toPlayerId: PlayerId;
      count: 1;
      cardId?: CardId;
    }
  | {
      seq: number;
      type: 'WA_MOBILIZED';
      revealsHiddenInfo: false;
      alliancePlayerId: PlayerId;
      count: 1;
      cardId?: CardId;
    }
  | {
      seq: number;
      type: 'VAGABOND_AIDED';
      revealsHiddenInfo: false;
      vagabondPlayerId: PlayerId;
      targetPlayerId: PlayerId;
      count: 1;
      cardId?: CardId;
      takenItemId?: ItemId;
    };
