import type { CardId, ClearingId, ItemId, LocationId, PlayerId } from './ids.js';

export type DecisionReason =
  | 'AMBUSH_DEFENDER'
  | 'AMBUSH_COUNTER'
  | 'BRUTAL_TACTICS'
  | 'SAPPERS'
  | 'ARMORERS_ATTACKER'
  | 'ARMORERS_DEFENDER'
  | 'ASSIGN_BATTLE_LOSSES'
  | 'ASSIGN_AMBUSH_LOSSES'
  | 'ORDER_TRIGGERS'
  | 'OUTRAGE_PAY_CARD'
  | 'FIELD_HOSPITALS'
  | 'WA_BASE_LOSS_DISCARD_SUPPORTERS'
  | 'CHOOSE_MOVE'
  | 'CHOOSE_LOCATION'
  | 'CHOOSE_CARDS'
  | 'CHOOSE_OPTION'
  | 'SETUP_MARQUISE_CORNER'
  | 'SETUP_MARQUISE_BUILDING'
  | 'SETUP_EYRIE_CORNER'
  | 'SETUP_EYRIE_LEADER'
  | 'SETUP_VAGABOND_CHARACTER'
  | 'SETUP_VAGABOND_FOREST'
  | 'PHASE_START_CARD'
  | 'DISCARD_TO_HAND_LIMIT'
  | 'CRAFT_SELECT_CARD'
  | 'DAYLIGHT_ACTION_HUB'
  | 'MARQUISE_WOOD_PLACEMENT'
  | 'MARQUISE_MARCH_MOVE'
  | 'MARQUISE_RECRUIT_PLACEMENT'
  | 'MARQUISE_BUILD_CLEARING'
  | 'MARQUISE_BUILD_TYPE'
  | 'MARQUISE_SPEND_WOOD'
  | 'MARQUISE_OVERWORK_CLEARING'
  | 'MARQUISE_OVERWORK_CARD'
  | 'MARQUISE_BATTLE_CLEARING'
  | 'MARQUISE_BATTLE_DEFENDER'
  | 'EYRIE_DECREE_CARD'
  | 'EYRIE_DECREE_COLUMN'
  | 'EYRIE_NEW_ROOST'
  | 'EYRIE_DECREE_SELECT_ENTRY'
  | 'EYRIE_DECREE_RECRUIT'
  | 'EYRIE_DECREE_MOVE'
  | 'EYRIE_DECREE_BATTLE_CLEARING'
  | 'EYRIE_DECREE_BATTLE_DEFENDER'
  | 'EYRIE_DECREE_BUILD'
  | 'EYRIE_TURMOIL_CHOOSE_LEADER'
  | 'TAX_COLLECTOR_CLEARING'
  | 'CODEBREAKERS_TARGET'
  | 'BETTER_BURROW_BANK_TARGET'
  | 'STAND_AND_DELIVER_TARGET'
  | 'COBBLER_MOVE'
  | 'COMMAND_WARREN_BATTLE'
  | 'TAKE_DOMINANCE_CARD'
  | 'TAKE_DOMINANCE_PAY_CARD'
  | 'ACTIVATE_DOMINANCE'
  | 'WA_REVOLT_CLEARING'
  | 'WA_REVOLT_SUPPORTERS'
  | 'WA_SPREAD_CLEARING'
  | 'WA_SPREAD_SUPPORTERS'
  | 'WA_DAYLIGHT_HUB'
  | 'WA_MOBILIZE_CARD'
  | 'WA_TRAIN_CARD'
  | 'WA_MILITARY_OPS_HUB'
  | 'WA_OP_MOVE'
  | 'WA_OP_RECRUIT'
  | 'WA_OP_ORGANIZE'
  | 'WA_OP_BATTLE_CLEARING'
  | 'WA_OP_BATTLE_DEFENDER'
  | 'VAGABOND_REFRESH_ITEM'
  | 'VAGABOND_SLIP'
  | 'VAGABOND_MOVE_DEST'
  | 'VAGABOND_MOVE_ALLY'
  | 'VAGABOND_BATTLE_DEFENDER'
  | 'VAGABOND_BATTLE_ALLY'
  | 'VAGABOND_AID_TARGET'
  | 'VAGABOND_AID_CARD'
  | 'VAGABOND_AID_ITEM'
  | 'VAGABOND_AID_TAKE_ITEM'
  | 'VAGABOND_QUEST_SELECT'
  | 'VAGABOND_QUEST_REWARD'
  | 'VAGABOND_STRIKE_TARGET'
  | 'VAGABOND_STRIKE_PIECE'
  | 'VAGABOND_REPAIR_ITEM'
  | 'VAGABOND_SPECIAL_TARGET'
  | 'VAGABOND_SPECIAL_CARD'
  | 'VAGABOND_SPECIAL_REPAIR'
  | 'VAGABOND_COALITION_PARTNER'
  | 'VAGABOND_DISCARD_SATCHEL';

export interface OptionItem {
  id: string;
  label: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface AllowedMoveSpec {
  from: LocationId;
  to: LocationId;
  minCount: number;
  maxCount: number;
  allyFactionPlayerId?: PlayerId;
  maxAllyCount?: number;
}

export type LossTarget =
  | {
      targetId: string;
      kind: 'BUILDING';
      clearingId: ClearingId;
      slotIndex: number;
      buildingType: string;
    }
  | {
      targetId: string;
      kind: 'TOKEN';
      clearingId: ClearingId;
      tokenType: string;
    }
  | {
      targetId: string;
      kind: 'ITEM';
      itemId: ItemId;
      itemType: string;
      zone: 'SATCHEL' | 'TRACK';
    }
  | {
      targetId: string;
      kind: 'ALLY_WARRIOR';
      allyPlayerId: PlayerId;
      clearingId: ClearingId;
    };

export interface TriggerSummary {
  triggerId: string;
  kind: string;
  description: string;
  targetPlayerId?: PlayerId;
  clearingId?: ClearingId;
}

export type PendingDecision =
  | {
      kind: 'CHOOSE_OPTION';
      playerId: PlayerId;
      reason: DecisionReason;
      options: OptionItem[];
      context?: Record<string, unknown>;
    }
  | {
      kind: 'CHOOSE_LOCATION';
      playerId: PlayerId;
      reason: DecisionReason;
      locationIds: LocationId[];
      context?: Record<string, unknown>;
    }
  | {
      kind: 'CHOOSE_CARDS';
      playerId: PlayerId;
      reason: DecisionReason;
      pool: CardId[];
      min: number;
      max: number;
      context?: Record<string, unknown>;
    }
  | {
      kind: 'CHOOSE_MOVE';
      playerId: PlayerId;
      reason: DecisionReason;
      allowedMoves: AllowedMoveSpec[];
      context?: Record<string, unknown>;
    }
  | {
      kind: 'ASSIGN_LOSSES';
      playerId: PlayerId;
      reason: DecisionReason;
      hitsRemaining: number;
      targets: LossTarget[];
      context?: Record<string, unknown>;
    }
  | {
      kind: 'ORDER_TRIGGERS';
      playerId: PlayerId;
      reason: 'ORDER_TRIGGERS';
      triggers: TriggerSummary[];
      context?: Record<string, unknown>;
    };

export type DecisionInput =
  | { kind: 'CHOOSE_OPTION'; optionId: string }
  | { kind: 'CHOOSE_LOCATION'; locationId: LocationId }
  | { kind: 'CHOOSE_CARDS'; cardIds: CardId[] }
  | {
      kind: 'CHOOSE_MOVE';
      from: LocationId;
      to: LocationId;
      count: number;
      allyCount?: number;
    }
  | { kind: 'ASSIGN_LOSSES'; targetIds: string[] }
  | { kind: 'ORDER_TRIGGERS'; orderedTriggerIds: string[] };

export type LegalInputs =
  | { kind: 'CHOOSE_OPTION'; optionIds: string[] }
  | { kind: 'CHOOSE_LOCATION'; locationIds: LocationId[] }
  | { kind: 'CHOOSE_CARDS'; pool: CardId[]; min: number; max: number }
  | { kind: 'CHOOSE_MOVE'; allowedMoves: AllowedMoveSpec[] }
  | { kind: 'ASSIGN_LOSSES'; hitsRemaining: number; targetIds: string[] }
  | { kind: 'ORDER_TRIGGERS'; triggerIds: string[] };
