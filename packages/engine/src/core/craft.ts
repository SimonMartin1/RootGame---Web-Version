import { ALL_CLEARING_IDS, AUTUMN_MAP } from '../data/autumnMap.js';
import { getCardDef } from '../data/cards.js';
import type { DomainEvent } from '../types/events.js';
import type { PendingTrigger, RemovedPieceRecord } from '../types/frames.js';
import type { CardId, ClearingId, ClearingSuit, PlayerId } from '../types/ids.js';
import type { GameState } from '../types/state.js';
import { HookRegistry } from './hooks.js';
import {
  addItemToVagabond,
  pushTriggers,
  removePiecesBatch,
  routeDiscardedCard,
  scoreVp,
} from './primitives.js';

export interface CraftPiece {
  pieceKey: string;
  suit: ClearingSuit;
}

export function getUnusedCraftPieces(state: GameState, playerId: PlayerId): CraftPiece[] {
  const player = state.players[playerId];
  if (!player) return [];
  const used = new Set(state.turn.flags.usedCraftLocations);
  const pieces: CraftPiece[] = [];

  if (player.faction === 'MARQUISE') {
    for (const cId of ALL_CLEARING_IDS) {
      const clearing = state.board.clearings[cId];
      const suit = AUTUMN_MAP.clearings[cId].suit;
      clearing.slots.forEach((slot, idx) => {
        if (slot.kind === 'BUILDING' && slot.type === 'MARQUISE_WORKSHOP') {
          const key = `${cId}:${idx}`;
          if (!used.has(key)) pieces.push({ pieceKey: key, suit });
        }
      });
    }
  } else if (player.faction === 'EYRIE') {
    for (const cId of ALL_CLEARING_IDS) {
      const clearing = state.board.clearings[cId];
      const suit = AUTUMN_MAP.clearings[cId].suit;
      clearing.slots.forEach((slot, idx) => {
        if (slot.kind === 'BUILDING' && slot.type === 'EYRIE_ROOST') {
          const key = `${cId}:${idx}`;
          if (!used.has(key)) pieces.push({ pieceKey: key, suit });
        }
      });
    }
  } else if (player.faction === 'ALLIANCE') {
    for (const cId of ALL_CLEARING_IDS) {
      const clearing = state.board.clearings[cId];
      const suit = AUTUMN_MAP.clearings[cId].suit;
      if ((clearing.tokens.ALLIANCE_SYMPATHY ?? 0) > 0) {
        const key = `${cId}:SYMPATHY`;
        if (!used.has(key)) pieces.push({ pieceKey: key, suit });
      }
    }
  } else if (player.faction === 'VAGABOND') {
    const loc = state.board.vagabondLocation;
    if (loc && loc.startsWith('C') && state.factions.vagabond) {
      const suit = AUTUMN_MAP.clearings[loc as ClearingId].suit;
      for (const [itemId, itemState] of Object.entries(state.factions.vagabond.items)) {
        const def = state.zones.items[itemId];
        if (
          def?.type === 'HAMMER' &&
          itemState.zone !== 'DAMAGED' &&
          itemState.status === 'READY' &&
          !used.has(`ITEM:${itemId}`)
        ) {
          pieces.push({ pieceKey: `ITEM:${itemId}`, suit });
        }
      }
    }
  }

  return pieces;
}

export function canCraftCard(
  state: GameState,
  playerId: PlayerId,
  cardId: CardId,
): string[] | null {
  const player = state.players[playerId];
  if (!player || !player.hand.includes(cardId)) return null;

  const def = getCardDef(cardId);
  if (def.craftCost.length === 0) return null;

  if (def.kind === 'ITEM') {
    const hasSupply = state.zones.craftedItemSupply.some(
      (iId) => state.zones.items[iId]?.type === def.itemType,
    );
    if (!hasSupply) return null;
  }

  if (def.kind === 'PERSISTENT') {
    const alreadyHas = player.craftedCards.some((cId) => getCardDef(cId).name === def.name);
    if (alreadyHas) return null;
  }

  const unused = getUnusedCraftPieces(state, playerId);
  const chosenKeys: string[] = [];
  const remaining = [...unused];

  // Specific suits first, then ANY
  const specificSuits = def.craftCost.filter((s): s is ClearingSuit => s !== 'ANY');
  const anyCount = def.craftCost.length - specificSuits.length;

  for (const reqSuit of specificSuits) {
    const idx = remaining.findIndex((p) => p.suit === reqSuit);
    if (idx === -1) return null;
    chosenKeys.push(remaining[idx]!.pieceKey);
    remaining.splice(idx, 1);
  }

  for (let i = 0; i < anyCount; i++) {
    const piece = remaining.shift();
    if (!piece) return null;
    chosenKeys.push(piece.pieceKey);
  }

  return chosenKeys;
}

export function getCraftableCardIds(state: GameState, playerId: PlayerId): CardId[] {
  const player = state.players[playerId];
  if (!player) return [];
  return player.hand.filter((cId) => canCraftCard(state, playerId, cId) !== null);
}

export function executeCraftCard(
  state: GameState,
  playerId: PlayerId,
  cardId: CardId,
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  const keys = canCraftCard(state, playerId, cardId);
  if (!keys) {
    throw new Error(`Player ${playerId} cannot craft ${cardId}`);
  }

  const player = state.players[playerId]!;
  const def = getCardDef(cardId);

  // Tap craft pieces
  for (const k of keys) {
    state.turn.flags.usedCraftLocations.push(k);
    if (k.startsWith('ITEM:') && state.factions.vagabond) {
      const itemId = k.slice(5);
      const vbItem = state.factions.vagabond.items[itemId];
      if (vbItem) vbItem.status = 'EXHAUSTED';
    }
  }

  // Remove from hand
  const handIdx = player.hand.indexOf(cardId);
  player.hand.splice(handIdx, 1);

  if (def.kind === 'ITEM') {
    const supplyIdx = state.zones.craftedItemSupply.findIndex(
      (iId) => state.zones.items[iId]?.type === def.itemType,
    );
    const itemId = state.zones.craftedItemSupply.splice(supplyIdx, 1)[0]!;
    if (player.faction === 'VAGABOND') {
      addItemToVagabond(state, itemId, 'READY');
    } else {
      player.craftedItems.push(itemId);
    }

    const vpGained = registry.modifyCraftScore(state, playerId, true, def.vp ?? 0);
    events.push({
      seq: state.meta.seq,
      type: 'CARD_CRAFTED',
      revealsHiddenInfo: false,
      playerId,
      cardId,
      itemId,
      vpGained,
    });
    scoreVp(state, playerId, vpGained, `CRAFT_${def.itemType}`, events);
    routeDiscardedCard(state, cardId, registry, events);
    return;
  }

  if (def.kind === 'PERSISTENT') {
    player.craftedCards.push(cardId);
    events.push({
      seq: state.meta.seq,
      type: 'CARD_CRAFTED',
      revealsHiddenInfo: false,
      playerId,
      cardId,
      vpGained: 0,
    });
    return;
  }

  if (def.kind === 'IMMEDIATE') {
    // Favor of the Foxes / Mice / Rabbits
    events.push({
      seq: state.meta.seq,
      type: 'CARD_CRAFTED',
      revealsHiddenInfo: false,
      playerId,
      cardId,
      vpGained: 0,
    });
    routeDiscardedCard(state, cardId, registry, events);

    const triggers: PendingTrigger[] = [];
    for (const cId of ALL_CLEARING_IDS) {
      if (AUTUMN_MAP.clearings[cId].suit !== def.suit) continue;
      const clearing = state.board.clearings[cId];
      const toRemove: RemovedPieceRecord[] = [];

      // Enemy warriors
      for (const other of Object.values(state.players)) {
        if (other.id === playerId) continue;
        const w = clearing.warriors[other.faction] ?? 0;
        for (let i = 0; i < w; i++) {
          toRemove.push({
            ownerPlayerId: other.id,
            ownerFaction: other.faction,
            clearingId: cId,
            pieceKind: 'WARRIOR',
          });
        }
      }

      // Enemy buildings
      clearing.slots.forEach((slot, slotIndex) => {
        if (slot.kind === 'BUILDING' && slot.owner !== playerId) {
          toRemove.push({
            ownerPlayerId: slot.owner,
            ownerFaction: state.players[slot.owner]!.faction,
            clearingId: cId,
            pieceKind: 'BUILDING',
            buildingType: slot.type,
            slotIndex,
          });
        }
      });

      // Enemy tokens
      if (player.faction !== 'MARQUISE') {
        const mq = Object.values(state.players).find((p) => p.faction === 'MARQUISE');
        if (mq) {
          for (let i = 0; i < (clearing.tokens.MARQUISE_WOOD ?? 0); i++) {
            toRemove.push({
              ownerPlayerId: mq.id,
              ownerFaction: 'MARQUISE',
              clearingId: cId,
              pieceKind: 'TOKEN',
              tokenType: 'MARQUISE_WOOD',
            });
          }
          for (let i = 0; i < (clearing.tokens.MARQUISE_KEEP ?? 0); i++) {
            toRemove.push({
              ownerPlayerId: mq.id,
              ownerFaction: 'MARQUISE',
              clearingId: cId,
              pieceKind: 'TOKEN',
              tokenType: 'MARQUISE_KEEP',
            });
          }
        }
      }
      if (player.faction !== 'ALLIANCE') {
        const wa = Object.values(state.players).find((p) => p.faction === 'ALLIANCE');
        if (wa) {
          for (let i = 0; i < (clearing.tokens.ALLIANCE_SYMPATHY ?? 0); i++) {
            toRemove.push({
              ownerPlayerId: wa.id,
              ownerFaction: 'ALLIANCE',
              clearingId: cId,
              pieceKind: 'TOKEN',
              tokenType: 'ALLIANCE_SYMPATHY',
            });
          }
        }
      }

      if (toRemove.length > 0) {
        const cardboardCount = toRemove.filter(
          (r) => r.pieceKind === 'BUILDING' || r.pieceKind === 'TOKEN',
        ).length;
        const res = removePiecesBatch(state, cId, 'FAVOR', toRemove, playerId, registry, events);
        triggers.push(...res.triggers);
        scoreVp(state, playerId, cardboardCount, 'FAVOR_CARD', events);
      }

      // Vagabond in clearing of matching suit takes 3 hits
      const vbPlayer = Object.values(state.players).find((p) => p.faction === 'VAGABOND');
      if (vbPlayer && vbPlayer.id !== playerId && state.board.vagabondLocation === cId) {
        state.execStack.push({
          kind: 'APPLY_HITS',
          role: 'SINGLE',
          targetPlayerId: vbPlayer.id,
          opponentPlayerId: playerId,
          clearingId: cId,
          hitsRemaining: 3,
          cause: 'FAVOR',
          applyImmediately: true,
          collectedRemovals: [],
          collectedDamagedItems: [],
        });
      }
    }

    pushTriggers(state, triggers);
  }
}
