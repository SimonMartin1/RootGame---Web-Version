export type PlayerId = string;

export type FactionId = 'MARQUISE' | 'EYRIE' | 'ALLIANCE' | 'VAGABOND';

export type ClearingSuit = 'FOX' | 'RABBIT' | 'MOUSE';
export type Suit = ClearingSuit | 'BIRD';

export type ClearingId =
  | 'C1'
  | 'C2'
  | 'C3'
  | 'C4'
  | 'C5'
  | 'C6'
  | 'C7'
  | 'C8'
  | 'C9'
  | 'C10'
  | 'C11'
  | 'C12';

export type ForestId = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6' | 'F7';
export type LocationId = ClearingId | ForestId;

export type CardId = string;
export type ItemId = string;
export type QuestId = string;

export type ItemType =
  | 'BOOT'
  | 'BAG'
  | 'CROSSBOW'
  | 'HAMMER'
  | 'SWORD'
  | 'TEA'
  | 'COIN'
  | 'TORCH';

export type BuildingType =
  | 'MARQUISE_SAWMILL'
  | 'MARQUISE_WORKSHOP'
  | 'MARQUISE_RECRUITER'
  | 'EYRIE_ROOST'
  | 'ALLIANCE_BASE_FOX'
  | 'ALLIANCE_BASE_RABBIT'
  | 'ALLIANCE_BASE_MOUSE';

export type TokenType = 'MARQUISE_WOOD' | 'MARQUISE_KEEP' | 'ALLIANCE_SYMPATHY';

export type EyrieLeaderId = 'BUILDER' | 'CHARISMATIC' | 'COMMANDER' | 'DESPOT';

export type VagabondCharacterId = 'THIEF' | 'TINKER' | 'RANGER';

export type EyrieDecreeColumn = 'RECRUIT' | 'MOVE' | 'BATTLE' | 'BUILD';

export type VagabondRelationship =
  | 'INDIFFERENT'
  | 'LEVEL_1'
  | 'LEVEL_2'
  | 'ALLIED'
  | 'HOSTILE';

export type HookId =
  | 'MARQUISE_KEEP_PROTECTION'
  | 'MARQUISE_FIELD_HOSPITALS'
  | 'EYRIE_LORDS_OF_THE_FOREST'
  | 'EYRIE_DISDAIN_FOR_TRADE'
  | 'EYRIE_COMMANDER_ATTACK_HIT'
  | 'EYRIE_DESPOT_INFAMY_VP'
  | 'ALLIANCE_GUERRILLA_WAR'
  | 'ALLIANCE_OUTRAGE'
  | 'ALLIANCE_MARTIAL_LAW'
  | 'ALLIANCE_BASE_LOSS'
  | 'VAGABOND_NIMBLE'
  | 'VAGABOND_HOSTILE_MOVE'
  | 'VAGABOND_BATTLE_SWORDS'
  | 'VAGABOND_HOSTILE_AND_INFAMY'
  | 'CARD_ARMORERS'
  | 'CARD_SAPPERS'
  | 'CARD_BRUTAL_TACTICS'
  | 'CARD_ROYAL_CLAIM'
  | 'CARD_STAND_AND_DELIVER'
  | 'CARD_TAX_COLLECTOR'
  | 'CARD_CODEBREAKERS'
  | 'CARD_SCOUTING_PARTY'
  | 'CARD_BETTER_BURROW_BANK'
  | 'CARD_COBBLER'
  | 'CARD_COMMAND_WARREN'
  | 'BASE_DOMINANCE_RECYCLE'
  | 'BASE_VICTORY_CHECK';
