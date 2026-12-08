import type {
  ClearingSuit,
  EyrieDecreeColumn,
  EyrieLeaderId,
  FactionId,
  HookId,
  ItemType,
  QuestId,
  VagabondCharacterId,
} from '../types/ids.js';

export const FACTION_REACH: Record<FactionId, number> = {
  MARQUISE: 10,
  EYRIE: 7,
  VAGABOND: 5,
  ALLIANCE: 3,
};

export const RECOMMENDED_MIN_REACH: Record<2 | 3 | 4, number> = {
  2: 17,
  3: 18,
  4: 21,
};

export const MARQUISE_BUILDING_TRACK = [
  { column: 1, woodCost: 0, sawmillVp: 0, workshopVp: 0, recruiterVp: 0, recruiterDrawBonus: 0 },
  { column: 2, woodCost: 1, sawmillVp: 1, workshopVp: 2, recruiterVp: 1, recruiterDrawBonus: 0 },
  { column: 3, woodCost: 2, sawmillVp: 2, workshopVp: 2, recruiterVp: 2, recruiterDrawBonus: 1 },
  { column: 4, woodCost: 3, sawmillVp: 3, workshopVp: 3, recruiterVp: 3, recruiterDrawBonus: 0 },
  { column: 5, woodCost: 3, sawmillVp: 4, workshopVp: 4, recruiterVp: 3, recruiterDrawBonus: 1 },
  { column: 6, woodCost: 4, sawmillVp: 5, workshopVp: 5, recruiterVp: 4, recruiterDrawBonus: 0 },
] as const;

export const EYRIE_ROOST_TRACK = [
  { roostsOnMap: 1, vp: 0, drawBonus: 0 },
  { roostsOnMap: 2, vp: 1, drawBonus: 0 },
  { roostsOnMap: 3, vp: 2, drawBonus: 1 },
  { roostsOnMap: 4, vp: 3, drawBonus: 0 },
  { roostsOnMap: 5, vp: 4, drawBonus: 0 },
  { roostsOnMap: 6, vp: 4, drawBonus: 1 },
  { roostsOnMap: 7, vp: 5, drawBonus: 0 },
] as const;

export interface EyrieLeaderDefinition {
  id: EyrieLeaderId;
  name: string;
  viziers: readonly [EyrieDecreeColumn, EyrieDecreeColumn];
  hookId: HookId;
}

export const EYRIE_LEADERS: Record<EyrieLeaderId, EyrieLeaderDefinition> = {
  BUILDER: {
    id: 'BUILDER',
    name: 'Builder',
    viziers: ['RECRUIT', 'MOVE'],
    hookId: 'EYRIE_DISDAIN_FOR_TRADE',
  },
  CHARISMATIC: {
    id: 'CHARISMATIC',
    name: 'Charismatic',
    viziers: ['RECRUIT', 'BATTLE'],
    hookId: 'EYRIE_LORDS_OF_THE_FOREST',
  },
  COMMANDER: {
    id: 'COMMANDER',
    name: 'Commander',
    viziers: ['MOVE', 'BATTLE'],
    hookId: 'EYRIE_COMMANDER_ATTACK_HIT',
  },
  DESPOT: {
    id: 'DESPOT',
    name: 'Despot',
    viziers: ['MOVE', 'BUILD'],
    hookId: 'EYRIE_DESPOT_INFAMY_VP',
  },
};

export const ALLIANCE_SYMPATHY_TRACK = [
  { index: 1, supporterCost: 1, vp: 0 },
  { index: 2, supporterCost: 1, vp: 1 },
  { index: 3, supporterCost: 1, vp: 1 },
  { index: 4, supporterCost: 2, vp: 1 },
  { index: 5, supporterCost: 2, vp: 2 },
  { index: 6, supporterCost: 2, vp: 2 },
  { index: 7, supporterCost: 3, vp: 3 },
  { index: 8, supporterCost: 3, vp: 4 },
  { index: 9, supporterCost: 3, vp: 4 },
  { index: 10, supporterCost: 3, vp: 4 },
] as const;

export interface VagabondCharacterDefinition {
  id: VagabondCharacterId;
  name: string;
  startingItems: readonly ItemType[];
}

export const VAGABOND_CHARACTERS: Record<VagabondCharacterId, VagabondCharacterDefinition> = {
  THIEF: {
    id: 'THIEF',
    name: 'Thief',
    startingItems: ['BOOT', 'TORCH', 'TEA', 'SWORD'],
  },
  TINKER: {
    id: 'TINKER',
    name: 'Tinker',
    startingItems: ['BOOT', 'TORCH', 'BAG', 'HAMMER'],
  },
  RANGER: {
    id: 'RANGER',
    name: 'Ranger',
    startingItems: ['BOOT', 'TORCH', 'CROSSBOW', 'SWORD'],
  },
};

export interface QuestDefinition {
  id: QuestId;
  name: string;
  suit: ClearingSuit;
  requiredItems: readonly [ItemType, ItemType];
}

export const BASE_QUESTS: readonly QuestDefinition[] = [
  // Fox (5)
  { id: 'quest_fox_1', name: 'Fundraising', suit: 'FOX', requiredItems: ['TEA', 'COIN'] },
  { id: 'quest_fox_2', name: 'Errand', suit: 'FOX', requiredItems: ['TEA', 'BOOT'] },
  { id: 'quest_fox_3', name: 'Logistic Help', suit: 'FOX', requiredItems: ['BOOT', 'BAG'] },
  { id: 'quest_fox_4', name: 'Repair a Shed', suit: 'FOX', requiredItems: ['TORCH', 'HAMMER'] },
  { id: 'quest_fox_5', name: 'Give a Speech', suit: 'FOX', requiredItems: ['TORCH', 'TEA'] },

  // Rabbit (5)
  { id: 'quest_rabbit_1', name: 'Guard Duty', suit: 'RABBIT', requiredItems: ['TORCH', 'SWORD'] },
  { id: 'quest_rabbit_2', name: 'Fend Off a Bear', suit: 'RABBIT', requiredItems: ['TORCH', 'CROSSBOW'] },
  { id: 'quest_rabbit_3', name: 'Expel Bandits', suit: 'RABBIT', requiredItems: ['SWORD', 'SWORD'] },
  { id: 'quest_rabbit_4', name: 'Escort', suit: 'RABBIT', requiredItems: ['BOOT', 'BOOT'] },
  { id: 'quest_rabbit_5', name: 'Errand (Rabbit)', suit: 'RABBIT', requiredItems: ['TEA', 'BOOT'] },

  // Mouse (5)
  { id: 'quest_mouse_1', name: 'Expel Bandits (Mouse)', suit: 'MOUSE', requiredItems: ['SWORD', 'CROSSBOW'] },
  { id: 'quest_mouse_2', name: 'Guard Duty (Mouse)', suit: 'MOUSE', requiredItems: ['TORCH', 'SWORD'] },
  { id: 'quest_mouse_3', name: 'Fend Off a Bear (Mouse)', suit: 'MOUSE', requiredItems: ['TORCH', 'CROSSBOW'] },
  { id: 'quest_mouse_4', name: 'Logistic Help (Mouse)', suit: 'MOUSE', requiredItems: ['BOOT', 'BAG'] },
  { id: 'quest_mouse_5', name: 'Repair a Shed (Mouse)', suit: 'MOUSE', requiredItems: ['TORCH', 'HAMMER'] },
];

export const SUPPLY_ITEMS_SPEC: readonly { type: ItemType; count: number }[] = [
  { type: 'BOOT', count: 2 },
  { type: 'BAG', count: 2 },
  { type: 'CROSSBOW', count: 1 },
  { type: 'HAMMER', count: 1 },
  { type: 'SWORD', count: 2 },
  { type: 'TEA', count: 2 },
  { type: 'COIN', count: 2 },
];

export const RUIN_ITEMS_SPEC: readonly ItemType[] = ['BOOT', 'BAG', 'HAMMER', 'SWORD'];
