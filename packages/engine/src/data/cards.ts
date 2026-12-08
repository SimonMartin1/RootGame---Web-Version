import type { CardId, HookId, ItemType, Suit } from '../types/ids.js';

export type CardKind = 'ITEM' | 'PERSISTENT' | 'IMMEDIATE' | 'AMBUSH' | 'DOMINANCE';

export type CraftCostSuit = Suit | 'ANY';

export interface CardDefinition {
  id: CardId;
  name: string;
  suit: Suit;
  kind: CardKind;
  craftCost: readonly CraftCostSuit[];
  vp?: number;
  itemType?: ItemType;
  hookIds: readonly HookId[];
}

export const BASE_DECK_CARDS: readonly CardDefinition[] = [
  // --- Ambush (5): 2 Bird, 1 Fox, 1 Rabbit, 1 Mouse ---
  { id: 'ambush_bird_1', name: 'Ambush! (Bird)', suit: 'BIRD', kind: 'AMBUSH', craftCost: [], hookIds: [] },
  { id: 'ambush_bird_2', name: 'Ambush! (Bird)', suit: 'BIRD', kind: 'AMBUSH', craftCost: [], hookIds: [] },
  { id: 'ambush_fox_1', name: 'Ambush! (Fox)', suit: 'FOX', kind: 'AMBUSH', craftCost: [], hookIds: [] },
  { id: 'ambush_rabbit_1', name: 'Ambush! (Rabbit)', suit: 'RABBIT', kind: 'AMBUSH', craftCost: [], hookIds: [] },
  { id: 'ambush_mouse_1', name: 'Ambush! (Mouse)', suit: 'MOUSE', kind: 'AMBUSH', craftCost: [], hookIds: [] },

  // --- Dominance (4): 1 Bird, 1 Fox, 1 Rabbit, 1 Mouse ---
  { id: 'dominance_bird_1', name: 'Dominance (Bird)', suit: 'BIRD', kind: 'DOMINANCE', craftCost: [], hookIds: [] },
  { id: 'dominance_fox_1', name: 'Dominance (Fox)', suit: 'FOX', kind: 'DOMINANCE', craftCost: [], hookIds: [] },
  { id: 'dominance_rabbit_1', name: 'Dominance (Rabbit)', suit: 'RABBIT', kind: 'DOMINANCE', craftCost: [], hookIds: [] },
  { id: 'dominance_mouse_1', name: 'Dominance (Mouse)', suit: 'MOUSE', kind: 'DOMINANCE', craftCost: [], hookIds: [] },

  // --- Craftable Items (20) ---
  // Bags (4): +1 VP, cost 1 Mouse
  { id: 'item_bag_bird_1', name: 'Birdy Bindle', suit: 'BIRD', kind: 'ITEM', craftCost: ['MOUSE'], vp: 1, itemType: 'BAG', hookIds: [] },
  { id: 'item_bag_fox_1', name: 'Gently Used Knapsack', suit: 'FOX', kind: 'ITEM', craftCost: ['MOUSE'], vp: 1, itemType: 'BAG', hookIds: [] },
  { id: 'item_bag_mouse_1', name: 'Mouse-in-a-Sack', suit: 'MOUSE', kind: 'ITEM', craftCost: ['MOUSE'], vp: 1, itemType: 'BAG', hookIds: [] },
  { id: 'item_bag_rabbit_1', name: "Smuggler's Trail", suit: 'RABBIT', kind: 'ITEM', craftCost: ['MOUSE'], vp: 1, itemType: 'BAG', hookIds: [] },

  // Boots (4): +1 VP, cost 1 Rabbit
  { id: 'item_boot_bird_1', name: 'Woodland Runners', suit: 'BIRD', kind: 'ITEM', craftCost: ['RABBIT'], vp: 1, itemType: 'BOOT', hookIds: [] },
  { id: 'item_boot_fox_1', name: 'Travel Gear', suit: 'FOX', kind: 'ITEM', craftCost: ['RABBIT'], vp: 1, itemType: 'BOOT', hookIds: [] },
  { id: 'item_boot_mouse_1', name: 'Travel Gear', suit: 'MOUSE', kind: 'ITEM', craftCost: ['RABBIT'], vp: 1, itemType: 'BOOT', hookIds: [] },
  { id: 'item_boot_rabbit_1', name: 'A Visit to Friends', suit: 'RABBIT', kind: 'ITEM', craftCost: ['RABBIT'], vp: 1, itemType: 'BOOT', hookIds: [] },

  // Crossbows (2): +1 VP, cost 1 Fox
  { id: 'item_crossbow_bird_1', name: 'Crossbow', suit: 'BIRD', kind: 'ITEM', craftCost: ['FOX'], vp: 1, itemType: 'CROSSBOW', hookIds: [] },
  { id: 'item_crossbow_mouse_1', name: 'Crossbow', suit: 'MOUSE', kind: 'ITEM', craftCost: ['FOX'], vp: 1, itemType: 'CROSSBOW', hookIds: [] },

  // Hammer (1): +2 VP, cost 1 Fox
  { id: 'item_hammer_fox_1', name: 'Anvil', suit: 'FOX', kind: 'ITEM', craftCost: ['FOX'], vp: 2, itemType: 'HAMMER', hookIds: [] },

  // Swords (3): +2 VP, cost 2 Fox
  { id: 'item_sword_bird_1', name: 'Arms Trader', suit: 'BIRD', kind: 'ITEM', craftCost: ['FOX', 'FOX'], vp: 2, itemType: 'SWORD', hookIds: [] },
  { id: 'item_sword_fox_1', name: 'Foxfolk Steel', suit: 'FOX', kind: 'ITEM', craftCost: ['FOX', 'FOX'], vp: 2, itemType: 'SWORD', hookIds: [] },
  { id: 'item_sword_mouse_1', name: 'Sword', suit: 'MOUSE', kind: 'ITEM', craftCost: ['FOX', 'FOX'], vp: 2, itemType: 'SWORD', hookIds: [] },

  // Tea (3): +2 VP, cost 1 Mouse
  { id: 'item_tea_fox_1', name: 'Root Tea', suit: 'FOX', kind: 'ITEM', craftCost: ['MOUSE'], vp: 2, itemType: 'TEA', hookIds: [] },
  { id: 'item_tea_mouse_1', name: 'Root Tea', suit: 'MOUSE', kind: 'ITEM', craftCost: ['MOUSE'], vp: 2, itemType: 'TEA', hookIds: [] },
  { id: 'item_tea_rabbit_1', name: 'Root Tea', suit: 'RABBIT', kind: 'ITEM', craftCost: ['MOUSE'], vp: 2, itemType: 'TEA', hookIds: [] },

  // Coins (3): +3 VP, cost 2 Rabbit
  { id: 'item_coin_fox_1', name: 'Protection Racket', suit: 'FOX', kind: 'ITEM', craftCost: ['RABBIT', 'RABBIT'], vp: 3, itemType: 'COIN', hookIds: [] },
  { id: 'item_coin_mouse_1', name: 'Investments', suit: 'MOUSE', kind: 'ITEM', craftCost: ['RABBIT', 'RABBIT'], vp: 3, itemType: 'COIN', hookIds: [] },
  { id: 'item_coin_rabbit_1', name: 'Bake Sale', suit: 'RABBIT', kind: 'ITEM', craftCost: ['RABBIT', 'RABBIT'], vp: 3, itemType: 'COIN', hookIds: [] },

  // --- Immediate Effects (3) ---
  { id: 'favor_fox_1', name: 'Favor of the Foxes', suit: 'FOX', kind: 'IMMEDIATE', craftCost: ['FOX', 'FOX', 'FOX'], hookIds: [] },
  { id: 'favor_mouse_1', name: 'Favor of the Mice', suit: 'MOUSE', kind: 'IMMEDIATE', craftCost: ['MOUSE', 'MOUSE', 'MOUSE'], hookIds: [] },
  { id: 'favor_rabbit_1', name: 'Favor of the Rabbits', suit: 'RABBIT', kind: 'IMMEDIATE', craftCost: ['RABBIT', 'RABBIT', 'RABBIT'], hookIds: [] },

  // --- Persistent Effects (22) ---
  { id: 'armorers_bird_1', name: 'Armorers', suit: 'BIRD', kind: 'PERSISTENT', craftCost: ['FOX'], hookIds: ['CARD_ARMORERS'] },
  { id: 'armorers_bird_2', name: 'Armorers', suit: 'BIRD', kind: 'PERSISTENT', craftCost: ['FOX'], hookIds: ['CARD_ARMORERS'] },
  { id: 'sappers_bird_1', name: 'Sappers', suit: 'BIRD', kind: 'PERSISTENT', craftCost: ['MOUSE'], hookIds: ['CARD_SAPPERS'] },
  { id: 'sappers_bird_2', name: 'Sappers', suit: 'BIRD', kind: 'PERSISTENT', craftCost: ['MOUSE'], hookIds: ['CARD_SAPPERS'] },
  { id: 'brutal_tactics_bird_1', name: 'Brutal Tactics', suit: 'BIRD', kind: 'PERSISTENT', craftCost: ['FOX', 'FOX'], hookIds: ['CARD_BRUTAL_TACTICS'] },
  { id: 'brutal_tactics_bird_2', name: 'Brutal Tactics', suit: 'BIRD', kind: 'PERSISTENT', craftCost: ['FOX', 'FOX'], hookIds: ['CARD_BRUTAL_TACTICS'] },
  { id: 'royal_claim_bird_1', name: 'Royal Claim', suit: 'BIRD', kind: 'PERSISTENT', craftCost: ['ANY', 'ANY', 'ANY', 'ANY'], hookIds: ['CARD_ROYAL_CLAIM'] },

  { id: 'stand_and_deliver_fox_1', name: 'Stand and Deliver!', suit: 'FOX', kind: 'PERSISTENT', craftCost: ['MOUSE', 'MOUSE', 'MOUSE'], hookIds: ['CARD_STAND_AND_DELIVER'] },
  { id: 'stand_and_deliver_fox_2', name: 'Stand and Deliver!', suit: 'FOX', kind: 'PERSISTENT', craftCost: ['MOUSE', 'MOUSE', 'MOUSE'], hookIds: ['CARD_STAND_AND_DELIVER'] },
  { id: 'tax_collector_fox_1', name: 'Tax Collector', suit: 'FOX', kind: 'PERSISTENT', craftCost: ['FOX', 'RABBIT', 'MOUSE'], hookIds: ['CARD_TAX_COLLECTOR'] },
  { id: 'tax_collector_fox_2', name: 'Tax Collector', suit: 'FOX', kind: 'PERSISTENT', craftCost: ['FOX', 'RABBIT', 'MOUSE'], hookIds: ['CARD_TAX_COLLECTOR'] },
  { id: 'tax_collector_fox_3', name: 'Tax Collector', suit: 'FOX', kind: 'PERSISTENT', craftCost: ['FOX', 'RABBIT', 'MOUSE'], hookIds: ['CARD_TAX_COLLECTOR'] },

  { id: 'codebreakers_mouse_1', name: 'Codebreakers', suit: 'MOUSE', kind: 'PERSISTENT', craftCost: ['MOUSE'], hookIds: ['CARD_CODEBREAKERS'] },
  { id: 'codebreakers_mouse_2', name: 'Codebreakers', suit: 'MOUSE', kind: 'PERSISTENT', craftCost: ['MOUSE'], hookIds: ['CARD_CODEBREAKERS'] },
  { id: 'scouting_party_mouse_1', name: 'Scouting Party', suit: 'MOUSE', kind: 'PERSISTENT', craftCost: ['MOUSE', 'MOUSE'], hookIds: ['CARD_SCOUTING_PARTY'] },
  { id: 'scouting_party_mouse_2', name: 'Scouting Party', suit: 'MOUSE', kind: 'PERSISTENT', craftCost: ['MOUSE', 'MOUSE'], hookIds: ['CARD_SCOUTING_PARTY'] },

  { id: 'better_burrow_bank_rabbit_1', name: 'Better Burrow Bank', suit: 'RABBIT', kind: 'PERSISTENT', craftCost: ['RABBIT', 'RABBIT'], hookIds: ['CARD_BETTER_BURROW_BANK'] },
  { id: 'better_burrow_bank_rabbit_2', name: 'Better Burrow Bank', suit: 'RABBIT', kind: 'PERSISTENT', craftCost: ['RABBIT', 'RABBIT'], hookIds: ['CARD_BETTER_BURROW_BANK'] },
  { id: 'cobbler_rabbit_1', name: 'Cobbler', suit: 'RABBIT', kind: 'PERSISTENT', craftCost: ['RABBIT', 'RABBIT'], hookIds: ['CARD_COBBLER'] },
  { id: 'cobbler_rabbit_2', name: 'Cobbler', suit: 'RABBIT', kind: 'PERSISTENT', craftCost: ['RABBIT', 'RABBIT'], hookIds: ['CARD_COBBLER'] },
  { id: 'command_warren_rabbit_1', name: 'Command Warren', suit: 'RABBIT', kind: 'PERSISTENT', craftCost: ['RABBIT', 'RABBIT'], hookIds: ['CARD_COMMAND_WARREN'] },
  { id: 'command_warren_rabbit_2', name: 'Command Warren', suit: 'RABBIT', kind: 'PERSISTENT', craftCost: ['RABBIT', 'RABBIT'], hookIds: ['CARD_COMMAND_WARREN'] },
];

export const CARD_BY_ID: Record<CardId, CardDefinition> = Object.fromEntries(
  BASE_DECK_CARDS.map((c) => [c.id, c]),
);

export function getCardDef(cardId: CardId): CardDefinition {
  const def = CARD_BY_ID[cardId];
  if (!def) {
    throw new Error(`Unknown cardId: ${cardId}`);
  }
  return def;
}
