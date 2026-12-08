import type {
  BuildingType,
  CardId,
  ClearingId,
  ClearingSuit,
  EyrieDecreeColumn,
  FactionId,
  ItemId,
  LocationId,
  PlayerId,
  QuestId,
  Suit,
  TokenType,
  VagabondCharacterId,
} from './ids.js';

export type BattleStep =
  | 'AMBUSH_DEFENDER'
  | 'AMBUSH_COUNTER'
  | 'ROLL_DICE'
  | 'CAP_HITS'
  | 'EXTRA_HITS'
  | 'MITIGATION'
  | 'DEAL_HITS'
  | 'SCORE_AND_CLEANUP';

export type RemovalCause =
  | 'BATTLE'
  | 'AMBUSH'
  | 'FAVOR'
  | 'REVOLT'
  | 'STRIKE'
  | 'TAX_COLLECTOR'
  | 'ORGANIZE'
  | 'OTHER';

export interface RemovedPieceRecord {
  ownerPlayerId: PlayerId;
  ownerFaction: FactionId;
  clearingId: ClearingId;
  pieceKind: 'WARRIOR' | 'BUILDING' | 'TOKEN';
  buildingType?: BuildingType;
  tokenType?: TokenType;
  slotIndex?: number;
}

export interface BattleContext {
  battleId: string;
  clearingId: ClearingId;
  attackerPlayerId: PlayerId;
  defenderPlayerId: PlayerId;
  allyPlayerId?: PlayerId;
  step: BattleStep;
  ambushCardId?: CardId;
  ambushCounterCardId?: CardId;
  attackerAmbushApplied?: boolean;
  rolledDice?: [number, number];
  attackerRolledHits: number;
  defenderRolledHits: number;
  attackerExtraHits: number;
  defenderExtraHits: number;
  attackerMitigatedRolledHits: boolean;
  defenderMitigatedRolledHits: boolean;
  extraHitsStepIndex: number; // 0 = Brutal Tactics, 1 = Sappers
  mitigationStepIndex: number; // 0 = Attacker Armorers, 1 = Defender Armorers
  attackerLossSelectionDone?: boolean;
  defenderLossSelectionDone?: boolean;
  pendingAttackerRemovals?: RemovedPieceRecord[];
  pendingDefenderRemovals?: RemovedPieceRecord[];
  pendingAttackerDamagedItems?: ItemId[];
  pendingDefenderDamagedItems?: ItemId[];
  enemyBuildingsAndTokensRemovedByAttacker: number;
  enemyBuildingsAndTokensRemovedByDefender: number;
  hostilePiecesRemovedByVagabond: number;
}

export type PendingTrigger =
  | {
      triggerId: string;
      kind: 'OUTRAGE';
      infractorPlayerId: PlayerId;
      alliancePlayerId: PlayerId;
      clearingId: ClearingId;
      cause: 'MOVE' | 'SYMPATHY_REMOVED';
    }
  | {
      triggerId: string;
      kind: 'FIELD_HOSPITALS';
      marquisePlayerId: PlayerId;
      clearingId: ClearingId;
      warriorCount: number;
    }
  | {
      triggerId: string;
      kind: 'WA_BASE_LOSS';
      alliancePlayerId: PlayerId;
      baseSuit: ClearingSuit;
    };

export type Frame =
  | {
      kind: 'TURN_LOOP';
    }
  | {
      kind: 'PHASE_DRIVER';
      phase: 'BIRDSONG' | 'DAYLIGHT' | 'EVENING';
      stage: 'START' | 'BODY' | 'END';
    }
  | {
      kind: 'ACTION_MOVE';
      playerId: PlayerId;
      from: LocationId;
      to: LocationId;
      count: number;
      allyPlayerId?: PlayerId;
      allyCount?: number;
      bootsSpent?: number;
    }
  | {
      kind: 'ACTION_BATTLE';
      ctx: BattleContext;
    }
  | {
      kind: 'APPLY_HITS';
      role: 'ATTACKER' | 'DEFENDER' | 'SINGLE';
      targetPlayerId: PlayerId;
      opponentPlayerId: PlayerId;
      clearingId: ClearingId;
      hitsRemaining: number;
      cause: RemovalCause;
      allyPlayerId?: PlayerId;
      applyImmediately: boolean;
      collectedRemovals: RemovedPieceRecord[];
      collectedDamagedItems: ItemId[];
    }
  | {
      kind: 'ORDER_TRIGGERS';
      playerId: PlayerId;
      triggers: PendingTrigger[];
    }
  | {
      kind: 'TRIGGER_OUTRAGE';
      infractorPlayerId: PlayerId;
      alliancePlayerId: PlayerId;
      clearingId: ClearingId;
      cause: 'MOVE' | 'SYMPATHY_REMOVED';
    }
  | {
      kind: 'TRIGGER_FIELD_HOSPITALS';
      marquisePlayerId: PlayerId;
      clearingId: ClearingId;
      warriorCount: number;
    }
  | {
      kind: 'TRIGGER_WA_BASE_LOSS';
      alliancePlayerId: PlayerId;
      baseSuit: ClearingSuit;
      stage: 'APPLY_PENALTY' | 'DISCARD_EXCESS';
    }
  // Setup frames
  | {
      kind: 'SETUP_MARQUISE';
      playerId: PlayerId;
      stage: 'CORNER' | 'SAWMILL' | 'WORKSHOP' | 'RECRUITER';
      keepClearingId?: ClearingId;
    }
  | {
      kind: 'SETUP_EYRIE';
      playerId: PlayerId;
      stage: 'CORNER' | 'LEADER';
      startClearingId?: ClearingId;
    }
  | {
      kind: 'SETUP_ALLIANCE';
      playerId: PlayerId;
    }
  | {
      kind: 'SETUP_VAGABOND';
      playerId: PlayerId;
      stage: 'CHARACTER' | 'FOREST';
    }
  // Lifecycle & Shared frames
  | {
      kind: 'TURN_ADVANCE';
    }
  | {
      kind: 'PHASE_START_CARDS';
      playerId: PlayerId;
      phase: 'BIRDSONG' | 'DAYLIGHT' | 'EVENING';
      cardIndex: number;
    }
  | {
      kind: 'DISCARD_TO_HAND_LIMIT';
      playerId: PlayerId;
      limit: number;
    }
  | {
      kind: 'PERSISTENT_CARD_ACTION';
      playerId: PlayerId;
      cardKind:
        | 'TAX_COLLECTOR'
        | 'CODEBREAKERS'
        | 'BETTER_BURROW_BANK'
        | 'ROYAL_CLAIM'
        | 'STAND_AND_DELIVER'
        | 'COBBLER'
        | 'COMMAND_WARREN';
      stage?: 'SELECT_CLEARING' | 'SELECT_DEFENDER';
      clearingId?: ClearingId;
    }
  | {
      kind: 'TAKE_DOMINANCE_FLOW';
      playerId: PlayerId;
      dominanceCardId?: CardId;
    }
  // Marquise frames
  | {
      kind: 'MARQUISE_BIRDSONG';
      playerId: PlayerId;
      remainingSawmillClearings: ClearingId[];
    }
  | {
      kind: 'MARQUISE_DAYLIGHT';
      playerId: PlayerId;
      stage: 'CRAFT' | 'ACTIONS';
    }
  | {
      kind: 'MARQUISE_MARCH';
      playerId: PlayerId;
      movesRemaining: number;
    }
  | {
      kind: 'MARQUISE_RECRUIT';
      playerId: PlayerId;
      remainingRecruiterClearings: ClearingId[];
    }
  | {
      kind: 'MARQUISE_BUILD';
      playerId: PlayerId;
      stage: 'CHOOSE_CLEARING' | 'CHOOSE_TYPE' | 'SPEND_WOOD';
      clearingId?: ClearingId;
      buildingType?: 'MARQUISE_SAWMILL' | 'MARQUISE_WORKSHOP' | 'MARQUISE_RECRUITER';
      woodCostRemaining?: number;
      connectedClearings?: ClearingId[];
    }
  | {
      kind: 'MARQUISE_OVERWORK';
      playerId: PlayerId;
      clearingId?: ClearingId;
    }
  | {
      kind: 'MARQUISE_BATTLE_SELECT';
      playerId: PlayerId;
      clearingId?: ClearingId;
    }
  | {
      kind: 'MARQUISE_EVENING';
      playerId: PlayerId;
    }
  // Eyrie frames
  | {
      kind: 'EYRIE_BIRDSONG';
      playerId: PlayerId;
      stage:
        | 'EMPTY_DRAW'
        | 'ADD_CARD_1'
        | 'ADD_CARD_1_COL'
        | 'ADD_CARD_2'
        | 'ADD_CARD_2_COL'
        | 'NEW_ROOST';
      pendingCardId?: CardId;
    }
  | {
      kind: 'EYRIE_DAYLIGHT';
      playerId: PlayerId;
      stage: 'CRAFT' | 'RESOLVE_DECREE';
      columnIndex: number;
    }
  | {
      kind: 'EYRIE_DECREE_STEP';
      playerId: PlayerId;
      column: EyrieDecreeColumn;
      entryId: string;
      suit: Suit;
      stage?: 'SELECT_CLEARING' | 'SELECT_DEFENDER';
      clearingId?: ClearingId;
    }
  | {
      kind: 'EYRIE_TURMOIL';
      playerId: PlayerId;
      stage: 'EXECUTE' | 'CHOOSE_LEADER';
    }
  | {
      kind: 'EYRIE_EVENING';
      playerId: PlayerId;
    }
  // Woodland Alliance frames
  | {
      kind: 'WA_BIRDSONG';
      playerId: PlayerId;
      stage: 'REVOLT' | 'REVOLT_PAY' | 'SPREAD' | 'SPREAD_PAY';
      pendingClearingId?: ClearingId;
    }
  | {
      kind: 'WA_DAYLIGHT';
      playerId: PlayerId;
      stage: 'HUB' | 'MOBILIZE' | 'TRAIN';
    }
  | {
      kind: 'WA_EVENING';
      playerId: PlayerId;
      opsRemaining: number;
      stage: 'HUB' | 'MOVE' | 'RECRUIT' | 'ORGANIZE' | 'BATTLE_CLEARING' | 'BATTLE_DEFENDER';
      clearingId?: ClearingId;
    }
  // Vagabond frames
  | {
      kind: 'VAGABOND_BIRDSONG';
      playerId: PlayerId;
      stage: 'REFRESH' | 'SLIP';
      refreshRemaining: number;
    }
  | {
      kind: 'VAGABOND_DAYLIGHT';
      playerId: PlayerId;
    }
  | {
      kind: 'VAGABOND_MOVE_FLOW';
      playerId: PlayerId;
      stage: 'DEST' | 'ALLY';
      to?: ClearingId;
    }
  | {
      kind: 'VAGABOND_BATTLE_FLOW';
      playerId: PlayerId;
      stage: 'DEFENDER' | 'ALLY';
      defenderId?: PlayerId;
    }
  | {
      kind: 'VAGABOND_AID_FLOW';
      playerId: PlayerId;
      stage: 'TARGET' | 'CARD' | 'ITEM' | 'TAKE_ITEM';
      targetPlayerId?: PlayerId;
      cardId?: CardId;
      exhaustItemId?: ItemId;
    }
  | {
      kind: 'VAGABOND_QUEST_FLOW';
      playerId: PlayerId;
      stage: 'SELECT' | 'REWARD';
      questId?: QuestId;
    }
  | {
      kind: 'VAGABOND_STRIKE_FLOW';
      playerId: PlayerId;
      stage: 'TARGET' | 'PIECE';
      targetPlayerId?: PlayerId;
    }
  | {
      kind: 'VAGABOND_REPAIR_FLOW';
      playerId: PlayerId;
      maxRepairs: number;
      fromSpecial?: boolean;
    }
  | {
      kind: 'VAGABOND_SPECIAL_FLOW';
      playerId: PlayerId;
      character: VagabondCharacterId;
    }
  | {
      kind: 'VAGABOND_COALITION_FLOW';
      playerId: PlayerId;
      cardId: CardId;
    }
  | {
      kind: 'VAGABOND_EVENING';
      playerId: PlayerId;
    }
  | {
      kind: 'VAGABOND_SATCHEL_DISCARD';
      playerId: PlayerId;
    };
