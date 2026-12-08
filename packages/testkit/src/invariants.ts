import {
  ALL_CLEARING_IDS,
  AUTUMN_MAP,
  BASE_DECK_CARDS,
  type CardId,
  type FactionId,
  type GameState,
  type ItemId,
  type PlayerId,
} from '@root/engine';

export function assertInvariants(state: GameState): void {
  const playersByFaction = new Map<FactionId, PlayerId>();
  for (const p of Object.values(state.players)) {
    if (playersByFaction.has(p.faction)) {
      throw new Error(`Duplicate faction ${p.faction}`);
    }
    playersByFaction.set(p.faction, p.id);

    // VP / Dominance consistency
    if (p.activeDominance !== null || p.coalitionPartnerId !== null) {
      if (p.vp !== null) {
        throw new Error(`Player ${p.id} has Dominance/Coalition active but vp=${p.vp}`);
      }
    } else {
      if (p.vp === null || p.vp < 0 || p.vp > 30) {
        throw new Error(`Player ${p.id} has invalid vp=${p.vp}`);
      }
    }
  }

  // Board slot capacity & piece sums
  const warriorsOnBoard: Record<FactionId, number> = {
    MARQUISE: 0,
    EYRIE: 0,
    ALLIANCE: 0,
    VAGABOND: 0,
  };
  let sawmillsOnBoard = 0;
  let workshopsOnBoard = 0;
  let recruitersOnBoard = 0;
  let roostsOnBoard = 0;
  let woodOnBoard = 0;
  let keepsOnBoard = 0;
  let sympathyOnBoard = 0;
  const basesOnBoard = { FOX: 0, RABBIT: 0, MOUSE: 0 };
  const ruinItemIds: ItemId[] = [];

  for (const cId of ALL_CLEARING_IDS) {
    const def = AUTUMN_MAP.clearings[cId];
    const clearing = state.board.clearings[cId];
    if (!clearing) throw new Error(`Missing clearing ${cId}`);

    if (clearing.slots.length !== def.slots) {
      throw new Error(`Clearing ${cId} slot count ${clearing.slots.length} !== ${def.slots}`);
    }

    for (const [f, count] of Object.entries(clearing.warriors)) {
      if ((count ?? 0) < 0) throw new Error(`Negative warriors in ${cId} for ${f}`);
      warriorsOnBoard[f as FactionId] += count ?? 0;
    }

    let roostsHere = 0;
    for (const slot of clearing.slots) {
      if (slot.kind === 'RUIN') {
        ruinItemIds.push(slot.hiddenItemId);
      } else if (slot.kind === 'BUILDING') {
        if (slot.type === 'MARQUISE_SAWMILL') sawmillsOnBoard += 1;
        else if (slot.type === 'MARQUISE_WORKSHOP') workshopsOnBoard += 1;
        else if (slot.type === 'MARQUISE_RECRUITER') recruitersOnBoard += 1;
        else if (slot.type === 'EYRIE_ROOST') {
          roostsOnBoard += 1;
          roostsHere += 1;
        } else if (slot.type === 'ALLIANCE_BASE_FOX') basesOnBoard.FOX += 1;
        else if (slot.type === 'ALLIANCE_BASE_RABBIT') basesOnBoard.RABBIT += 1;
        else if (slot.type === 'ALLIANCE_BASE_MOUSE') basesOnBoard.MOUSE += 1;
      }
    }
    if (roostsHere > 1) {
      throw new Error(`Clearing ${cId} has ${roostsHere} Eyrie roosts (max 1)`);
    }

    woodOnBoard += clearing.tokens.MARQUISE_WOOD ?? 0;
    keepsOnBoard += clearing.tokens.MARQUISE_KEEP ?? 0;
    sympathyOnBoard += clearing.tokens.ALLIANCE_SYMPATHY ?? 0;
  }

  // Conservation of faction pieces
  if (state.factions.marquise) {
    const m = state.factions.marquise;
    if (warriorsOnBoard.MARQUISE + m.warriorSupply !== 25) {
      throw new Error(
        `Marquise warrior conservation failed: ${warriorsOnBoard.MARQUISE} + ${m.warriorSupply} !== 25`,
      );
    }
    if (woodOnBoard + m.woodSupply !== 8) {
      throw new Error(`Marquise wood conservation failed: ${woodOnBoard} + ${m.woodSupply} !== 8`);
    }
    const pendingKeepPlacement = state.execStack.some(
      (f) => f.kind === 'SETUP_MARQUISE' && f.stage === 'CORNER',
    );
    const expectedKeep = pendingKeepPlacement || m.keepDestroyed ? 0 : 1;
    if (keepsOnBoard !== expectedKeep) {
      throw new Error(`Marquise keep conservation failed: ${keepsOnBoard} !== ${expectedKeep}`);
    }
    if (sawmillsOnBoard + m.buildingsRemaining.sawmill !== 6) {
      throw new Error('Marquise sawmill conservation failed');
    }
    if (workshopsOnBoard + m.buildingsRemaining.workshop !== 6) {
      throw new Error('Marquise workshop conservation failed');
    }
    if (recruitersOnBoard + m.buildingsRemaining.recruiter !== 6) {
      throw new Error('Marquise recruiter conservation failed');
    }
  }

  if (state.factions.eyrie) {
    const e = state.factions.eyrie;
    if (warriorsOnBoard.EYRIE + e.warriorSupply !== 20) {
      throw new Error(
        `Eyrie warrior conservation failed: ${warriorsOnBoard.EYRIE} + ${e.warriorSupply} !== 20`,
      );
    }
    if (roostsOnBoard + e.roostsRemaining !== 7) {
      throw new Error(`Eyrie roost conservation failed: ${roostsOnBoard} + ${e.roostsRemaining} !== 7`);
    }
  }

  if (state.factions.alliance) {
    const a = state.factions.alliance;
    if (warriorsOnBoard.ALLIANCE + a.warriorSupply + a.officers !== 10) {
      throw new Error(
        `Alliance warrior conservation failed: ${warriorsOnBoard.ALLIANCE} + ${a.warriorSupply} + ${a.officers} !== 10`,
      );
    }
    if (sympathyOnBoard + a.sympathyRemaining !== 10) {
      throw new Error(
        `Alliance sympathy conservation failed: ${sympathyOnBoard} + ${a.sympathyRemaining} !== 10`,
      );
    }
    if (basesOnBoard.FOX + (a.basesRemaining.FOX ? 1 : 0) !== 1) {
      throw new Error('Alliance FOX base conservation failed');
    }
    if (basesOnBoard.RABBIT + (a.basesRemaining.RABBIT ? 1 : 0) !== 1) {
      throw new Error('Alliance RABBIT base conservation failed');
    }
    if (basesOnBoard.MOUSE + (a.basesRemaining.MOUSE ? 1 : 0) !== 1) {
      throw new Error('Alliance MOUSE base conservation failed');
    }
  }

  // Card conservation
  const allCardIds: CardId[] = [
    ...state.zones.drawPile,
    ...state.zones.discardPile,
    ...state.zones.availableDominance,
  ];
  for (const p of Object.values(state.players)) {
    allCardIds.push(...p.hand, ...p.craftedCards);
    if (p.activeDominance) {
      allCardIds.push(p.activeDominance.cardId);
    }
  }
  if (state.factions.alliance) {
    allCardIds.push(...state.factions.alliance.supporters);
  }
  if (state.factions.eyrie) {
    for (const col of Object.values(state.factions.eyrie.decree)) {
      for (const entry of col) {
        if (entry.kind === 'CARD') allCardIds.push(entry.cardId);
      }
    }
  }
  const uniqueCards = new Set(allCardIds);
  if (uniqueCards.size !== allCardIds.length) {
    throw new Error(`Duplicate cardId found in state (${allCardIds.length} vs ${uniqueCards.size})`);
  }
  const expectedDeckSize = state.meta.playerCount === 2 ? 50 : BASE_DECK_CARDS.length;
  if (uniqueCards.size !== expectedDeckSize) {
    throw new Error(`Card conservation failed: ${uniqueCards.size} !== ${expectedDeckSize}`);
  }

  // Item conservation
  const allItemIds: ItemId[] = [
    ...state.zones.craftedItemSupply,
    ...state.zones.removedItems,
    ...ruinItemIds,
  ];
  for (const p of Object.values(state.players)) {
    allItemIds.push(...p.craftedItems);
  }
  if (state.factions.vagabond) {
    allItemIds.push(...Object.keys(state.factions.vagabond.items));
  }
  const uniqueItems = new Set(allItemIds);
  if (uniqueItems.size !== allItemIds.length) {
    throw new Error(`Duplicate itemId found in state (${allItemIds.length} vs ${uniqueItems.size})`);
  }
  if (uniqueItems.size !== Object.keys(state.zones.items).length) {
    throw new Error(
      `Item conservation failed: ${uniqueItems.size} !== ${Object.keys(state.zones.items).length}`,
    );
  }
}
