import { AUTUMN_MAP, isClearingId } from '../data/autumnMap.js';
import { getCardDef } from '../data/cards.js';
import type {
  BuildingType,
  CardId,
  ClearingId,
  FactionId,
  LocationId,
  PlayerId,
  TokenType,
} from '../types/ids.js';
import type { DomainEvent } from '../types/events.js';
import type { Frame, PendingTrigger, RemovalCause, RemovedPieceRecord } from '../types/frames.js';
import type { GameState } from '../types/state.js';
import { findPlayerByFaction, HookRegistry } from './hooks.js';
import { shuffleWithRng } from './rng.js';
import { calculateRule } from './rule.js';

export function findKeepClearingId(state: GameState): ClearingId | null {
  if (state.factions.marquise?.keepDestroyed) return null;
  for (const [cId, clearing] of Object.entries(state.board.clearings)) {
    if ((clearing.tokens.MARQUISE_KEEP ?? 0) > 0) {
      return cId as ClearingId;
    }
  }
  return null;
}

export function countAllianceBasesOnMap(state: GameState): number {
  const wa = state.factions.alliance;
  if (!wa) return 0;
  let count = 0;
  if (!wa.basesRemaining.FOX) count += 1;
  if (!wa.basesRemaining.RABBIT) count += 1;
  if (!wa.basesRemaining.MOUSE) count += 1;
  return count;
}

export function scoreVp(
  state: GameState,
  playerId: PlayerId,
  amount: number,
  reason: string,
  events: DomainEvent[],
): void {
  if (amount <= 0 || state.winner) return;
  const player = state.players[playerId];
  if (!player || player.vp === null) return;

  const nextVp = Math.min(30, player.vp + amount);
  const gained = nextVp - player.vp;
  if (gained <= 0) return;

  player.vp = nextVp;
  events.push({
    seq: state.meta.seq,
    type: 'VP_SCORED',
    revealsHiddenInfo: false,
    playerId,
    amount: gained,
    newTotal: nextVp,
    reason,
  });

  if (nextVp >= 30) {
    const winners: PlayerId[] = [playerId];
    for (const other of Object.values(state.players)) {
      if (other.coalitionPartnerId === playerId) {
        winners.push(other.id);
      }
    }
    state.winner = {
      winnerIds: winners,
      kind: 'POINTS',
    };
    events.push({
      seq: state.meta.seq,
      type: 'GAME_WON',
      revealsHiddenInfo: false,
      result: state.winner,
    });
  }
}

export function routeDiscardedCard(
  state: GameState,
  cardId: CardId,
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  const def = getCardDef(cardId);
  const dest = registry.getDiscardDestination(state, cardId, def.suit, def.kind);
  if (dest === 'AVAILABLE_DOMINANCE') {
    state.zones.availableDominance.push(cardId);
    events.push({
      seq: state.meta.seq,
      type: 'DOMINANCE_RETURNED_TO_AVAILABLE',
      revealsHiddenInfo: false,
      cardId,
    });
  } else {
    state.zones.discardPile.push(cardId);
  }
}

export function discardCard(
  state: GameState,
  playerId: PlayerId,
  cardId: CardId,
  from: 'HAND' | 'CRAFTED' | 'SUPPORTERS',
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  const player = state.players[playerId];
  if (!player) throw new Error(`Unknown player: ${playerId}`);

  if (from === 'HAND') {
    const idx = player.hand.indexOf(cardId);
    if (idx === -1) throw new Error(`Card ${cardId} not in hand of ${playerId}`);
    player.hand.splice(idx, 1);
  } else if (from === 'CRAFTED') {
    const idx = player.craftedCards.indexOf(cardId);
    if (idx === -1) throw new Error(`Card ${cardId} not in craftedCards of ${playerId}`);
    player.craftedCards.splice(idx, 1);
  } else if (from === 'SUPPORTERS') {
    const wa = state.factions.alliance;
    if (!wa) throw new Error('No alliance state');
    const idx = wa.supporters.indexOf(cardId);
    if (idx === -1) throw new Error(`Card ${cardId} not in supporters`);
    wa.supporters.splice(idx, 1);
  }

  events.push({
    seq: state.meta.seq,
    type: 'CARD_DISCARDED',
    revealsHiddenInfo: false,
    playerId,
    cardId,
    from,
  });

  routeDiscardedCard(state, cardId, registry, events);
}

export function addCardToSupporters(
  state: GameState,
  cardId: CardId,
  registry: HookRegistry,
  events: DomainEvent[],
): boolean {
  const wa = state.factions.alliance;
  if (!wa) throw new Error('Alliance faction not in game');
  const hasBase = countAllianceBasesOnMap(state) > 0;
  if (!hasBase && wa.supporters.length >= 5) {
    routeDiscardedCard(state, cardId, registry, events);
    return false;
  }
  wa.supporters.push(cardId);
  return true;
}

export function drawCards(
  state: GameState,
  playerId: PlayerId,
  count: number,
  destination: 'HAND' | 'SUPPORTERS',
  registry: HookRegistry,
  events: DomainEvent[],
): CardId[] {
  const player = state.players[playerId];
  if (!player) throw new Error(`Unknown player: ${playerId}`);
  const drawn: CardId[] = [];
  let deckReshuffled = false;

  for (let i = 0; i < count; i++) {
    if (state.zones.drawPile.length === 0) {
      if (state.zones.discardPile.length === 0) break;
      const [shuffled, nextRng] = shuffleWithRng(state.rng, state.zones.discardPile);
      state.rng = nextRng;
      state.zones.drawPile = shuffled;
      state.zones.discardPile = [];
      deckReshuffled = true;
    }
    const cardId = state.zones.drawPile.shift();
    if (!cardId) break;
    drawn.push(cardId);
    if (destination === 'HAND') {
      player.hand.push(cardId);
    } else {
      addCardToSupporters(state, cardId, registry, events);
    }
  }

  if (drawn.length > 0 || deckReshuffled) {
    events.push({
      seq: state.meta.seq,
      type: 'CARDS_DRAWN',
      revealsHiddenInfo: true,
      playerId,
      destination,
      cardIds: drawn,
      deckReshuffled,
    });
  }
  return drawn;
}

export function placeWarriorsFromSupply(
  state: GameState,
  playerId: PlayerId,
  clearingId: ClearingId,
  requestedCount: number,
  registry: HookRegistry,
  events?: DomainEvent[],
): number {
  const player = state.players[playerId];
  if (!player || requestedCount <= 0) return 0;

  if (
    !registry.canPlacePiece({
      state,
      actorPlayerId: playerId,
      actorFaction: player.faction,
      clearingId,
      pieceKind: 'WARRIOR',
    })
  ) {
    return 0;
  }

  const clearing = state.board.clearings[clearingId];
  let placed = 0;
  if (player.faction === 'MARQUISE' && state.factions.marquise) {
    placed = Math.min(state.factions.marquise.warriorSupply, requestedCount);
    state.factions.marquise.warriorSupply -= placed;
    if (placed > 0) {
      clearing.warriors.MARQUISE = (clearing.warriors.MARQUISE ?? 0) + placed;
    }
  } else if (player.faction === 'EYRIE' && state.factions.eyrie) {
    placed = Math.min(state.factions.eyrie.warriorSupply, requestedCount);
    state.factions.eyrie.warriorSupply -= placed;
    if (placed > 0) {
      clearing.warriors.EYRIE = (clearing.warriors.EYRIE ?? 0) + placed;
    }
  } else if (player.faction === 'ALLIANCE' && state.factions.alliance) {
    placed = Math.min(state.factions.alliance.warriorSupply, requestedCount);
    state.factions.alliance.warriorSupply -= placed;
    if (placed > 0) {
      clearing.warriors.ALLIANCE = (clearing.warriors.ALLIANCE ?? 0) + placed;
    }
  }
  if (placed > 0 && events) {
    events.push({
      seq: state.meta.seq,
      type: 'WARRIORS_PLACED',
      revealsHiddenInfo: false,
      playerId,
      clearingId,
      count: placed,
      source: state.turn.phase === 'SETUP' ? 'PLACE' : 'RECRUIT',
    });
  }
  return placed;
}

function returnWarriorToSupply(state: GameState, faction: FactionId): void {
  if (faction === 'MARQUISE' && state.factions.marquise) {
    state.factions.marquise.warriorSupply += 1;
  } else if (faction === 'EYRIE' && state.factions.eyrie) {
    state.factions.eyrie.warriorSupply += 1;
  } else if (faction === 'ALLIANCE' && state.factions.alliance) {
    state.factions.alliance.warriorSupply += 1;
  }
}

function returnBuildingToSupply(state: GameState, buildingType: BuildingType): void {
  if (buildingType === 'MARQUISE_SAWMILL' && state.factions.marquise) {
    state.factions.marquise.buildingsRemaining.sawmill += 1;
  } else if (buildingType === 'MARQUISE_WORKSHOP' && state.factions.marquise) {
    state.factions.marquise.buildingsRemaining.workshop += 1;
  } else if (buildingType === 'MARQUISE_RECRUITER' && state.factions.marquise) {
    state.factions.marquise.buildingsRemaining.recruiter += 1;
  } else if (buildingType === 'EYRIE_ROOST' && state.factions.eyrie) {
    state.factions.eyrie.roostsRemaining += 1;
  } else if (buildingType === 'ALLIANCE_BASE_FOX' && state.factions.alliance) {
    state.factions.alliance.basesRemaining.FOX = true;
  } else if (buildingType === 'ALLIANCE_BASE_RABBIT' && state.factions.alliance) {
    state.factions.alliance.basesRemaining.RABBIT = true;
  } else if (buildingType === 'ALLIANCE_BASE_MOUSE' && state.factions.alliance) {
    state.factions.alliance.basesRemaining.MOUSE = true;
  }
}

function returnTokenToSupply(state: GameState, tokenType: TokenType): void {
  if (tokenType === 'MARQUISE_WOOD' && state.factions.marquise) {
    state.factions.marquise.woodSupply += 1;
  } else if (tokenType === 'MARQUISE_KEEP' && state.factions.marquise) {
    state.factions.marquise.keepDestroyed = true;
  } else if (tokenType === 'ALLIANCE_SYMPATHY' && state.factions.alliance) {
    state.factions.alliance.sympathyRemaining += 1;
  }
}

export interface RemoveBatchResult {
  triggers: PendingTrigger[];
  hostilePiecesRemovedByVagabond: number;
}

export function removePiecesBatch(
  state: GameState,
  clearingId: ClearingId,
  cause: RemovalCause,
  records: RemovedPieceRecord[],
  removerPlayerId: PlayerId | null,
  registry: HookRegistry,
  events: DomainEvent[],
): RemoveBatchResult {
  if (records.length === 0) {
    return { triggers: [], hostilePiecesRemovedByVagabond: 0 };
  }

  const clearing = state.board.clearings[clearingId];
  const removerPlayer = removerPlayerId ? state.players[removerPlayerId] : undefined;
  const vb = state.factions.vagabond;
  const isVagabondRemover = removerPlayer?.faction === 'VAGABOND' && vb !== undefined;

  let hostilePiecesRemovedByVagabond = 0;

  for (const rec of records) {
    // Check Vagabond Hostile/Infamy per Law of Root 9.2.9:
    // Warrior that flips non-Hostile -> Hostile does NOT score Infamy; subsequent pieces of Hostile factions DO score during Vagabond's turn in battle.
    if (isVagabondRemover && rec.ownerPlayerId !== removerPlayerId) {
      const currentRel = vb.relationships[rec.ownerPlayerId] ?? 'INDIFFERENT';
      if (currentRel === 'HOSTILE') {
        if (cause === 'BATTLE') {
          hostilePiecesRemovedByVagabond += 1;
        }
      } else if (rec.pieceKind === 'WARRIOR') {
        vb.relationships[rec.ownerPlayerId] = 'HOSTILE';
        events.push({
          seq: state.meta.seq,
          type: 'VAGABOND_RELATIONSHIP_CHANGED',
          revealsHiddenInfo: false,
          targetPlayerId: rec.ownerPlayerId,
          previous: currentRel,
          next: 'HOSTILE',
        });
      }
    }

    if (rec.pieceKind === 'WARRIOR') {
      const cur = clearing.warriors[rec.ownerFaction] ?? 0;
      if (cur <= 0) {
        throw new Error(`Cannot remove ${rec.ownerFaction} warrior from ${clearingId}: none present`);
      }
      if (cur === 1) {
        delete clearing.warriors[rec.ownerFaction];
      } else {
        clearing.warriors[rec.ownerFaction] = cur - 1;
      }
      returnWarriorToSupply(state, rec.ownerFaction);
    } else if (rec.pieceKind === 'BUILDING') {
      if (rec.slotIndex === undefined) {
        throw new Error('Building removal requires slotIndex');
      }
      const slot = clearing.slots[rec.slotIndex];
      if (!slot || slot.kind !== 'BUILDING') {
        throw new Error(`No building at ${clearingId} slot ${rec.slotIndex}`);
      }
      returnBuildingToSupply(state, slot.type);
      clearing.slots[rec.slotIndex] = { kind: 'EMPTY' };
    } else if (rec.pieceKind === 'TOKEN') {
      if (!rec.tokenType) {
        throw new Error('Token removal requires tokenType');
      }
      const cur = clearing.tokens[rec.tokenType] ?? 0;
      if (cur <= 0) {
        throw new Error(`No token ${rec.tokenType} in ${clearingId}`);
      }
      if (cur === 1) {
        delete clearing.tokens[rec.tokenType];
      } else {
        clearing.tokens[rec.tokenType] = cur - 1;
      }
      returnTokenToSupply(state, rec.tokenType);
    }
  }

  events.push({
    seq: state.meta.seq,
    type: 'PIECES_REMOVED_BATCH',
    revealsHiddenInfo: false,
    clearingId,
    cause,
    removed: records,
  });

  const triggers = registry.collectPieceRemovalTriggers(
    state,
    clearingId,
    cause,
    records,
    removerPlayerId,
  );

  return { triggers, hostilePiecesRemovedByVagabond };
}

export function executeMovePieces(
  state: GameState,
  playerId: PlayerId,
  from: LocationId,
  to: LocationId,
  count: number,
  allyPlayerId: PlayerId | undefined,
  allyCount: number | undefined,
  registry: HookRegistry,
  events: DomainEvent[],
): PendingTrigger[] {
  const player = state.players[playerId];
  if (!player) throw new Error(`Unknown player: ${playerId}`);

  if (player.faction === 'VAGABOND') {
    if (state.board.vagabondLocation !== from) {
      throw new Error(`Vagabond is at ${state.board.vagabondLocation}, not ${from}`);
    }
    state.board.vagabondLocation = to;

    if (allyPlayerId && allyCount && allyCount > 0 && isClearingId(from) && isClearingId(to)) {
      const allyFaction = state.players[allyPlayerId]?.faction;
      if (!allyFaction) throw new Error(`Unknown ally player ${allyPlayerId}`);
      const fromClearing = state.board.clearings[from];
      const toClearing = state.board.clearings[to];
      const cur = fromClearing.warriors[allyFaction] ?? 0;
      if (cur < allyCount) {
        throw new Error(`Not enough allied warriors to move from ${from}`);
      }
      if (cur === allyCount) {
        delete fromClearing.warriors[allyFaction];
      } else {
        fromClearing.warriors[allyFaction] = cur - allyCount;
      }
      toClearing.warriors[allyFaction] = (toClearing.warriors[allyFaction] ?? 0) + allyCount;
    }
  } else {
    if (!isClearingId(from) || !isClearingId(to)) {
      throw new Error('Only Vagabond can move to/from forests');
    }
    const fromClearing = state.board.clearings[from];
    const toClearing = state.board.clearings[to];
    const cur = fromClearing.warriors[player.faction] ?? 0;
    if (cur < count || count <= 0) {
      throw new Error(`Invalid warrior move count ${count} from ${from} (have ${cur})`);
    }
    if (cur === count) {
      delete fromClearing.warriors[player.faction];
    } else {
      fromClearing.warriors[player.faction] = cur - count;
    }
    toClearing.warriors[player.faction] = (toClearing.warriors[player.faction] ?? 0) + count;
  }

  events.push({
    seq: state.meta.seq,
    type: 'PIECES_MOVED',
    revealsHiddenInfo: false,
    playerId,
    faction: player.faction,
    from,
    to,
    count,
    allyPlayerId,
    allyCount,
  });

  const triggers = registry.collectAfterMoveTriggers(state, playerId, from, to);

  // If Vagabond moved allied warriors (not Alliance's own) into Sympathy, trigger Outrage against Vagabond
  if (
    player.faction === 'VAGABOND' &&
    allyPlayerId &&
    allyCount &&
    allyCount > 0 &&
    isClearingId(to)
  ) {
    const allianceId = findPlayerByFaction(state, 'ALLIANCE');
    const allyFaction = state.players[allyPlayerId]?.faction;
    if (
      allianceId &&
      allyFaction &&
      allyFaction !== 'ALLIANCE' &&
      (state.board.clearings[to].tokens.ALLIANCE_SYMPATHY ?? 0) > 0
    ) {
      triggers.push({
        triggerId: `outrage_ally_move_${state.meta.seq}_${to}_${playerId}`,
        kind: 'OUTRAGE',
        infractorPlayerId: playerId,
        alliancePlayerId: allianceId,
        clearingId: to,
        cause: 'MOVE',
      });
    }
  }

  return triggers;
}

export function getClearingSuit(clearingId: ClearingId): 'FOX' | 'RABBIT' | 'MOUSE' {
  return AUTUMN_MAP.clearings[clearingId].suit;
}

export function triggerToFrame(trigger: PendingTrigger): Frame {
  switch (trigger.kind) {
    case 'OUTRAGE':
      return {
        kind: 'TRIGGER_OUTRAGE',
        infractorPlayerId: trigger.infractorPlayerId,
        alliancePlayerId: trigger.alliancePlayerId,
        clearingId: trigger.clearingId,
        cause: trigger.cause,
      };
    case 'FIELD_HOSPITALS':
      return {
        kind: 'TRIGGER_FIELD_HOSPITALS',
        marquisePlayerId: trigger.marquisePlayerId,
        clearingId: trigger.clearingId,
        warriorCount: trigger.warriorCount,
      };
    case 'WA_BASE_LOSS':
      return {
        kind: 'TRIGGER_WA_BASE_LOSS',
        alliancePlayerId: trigger.alliancePlayerId,
        baseSuit: trigger.baseSuit,
        stage: 'APPLY_PENALTY',
      };
  }
}

export function pushTriggers(state: GameState, triggers: PendingTrigger[]): void {
  if (triggers.length === 0) return;
  if (triggers.length === 1) {
    state.execStack.push(triggerToFrame(triggers[0]!));
    return;
  }
  const activePlayerId = state.turn.order[state.turn.activePlayerIndex]!;
  state.execStack.push({
    kind: 'ORDER_TRIGGERS',
    playerId: activePlayerId,
    triggers,
  });
}

export function placeBuilding(
  state: GameState,
  playerId: PlayerId,
  clearingId: ClearingId,
  buildingType: BuildingType,
  registry: HookRegistry,
  events: DomainEvent[],
): number {
  const player = state.players[playerId];
  if (!player) throw new Error(`Unknown player: ${playerId}`);
  if (
    !registry.canPlacePiece({
      state,
      actorPlayerId: playerId,
      actorFaction: player.faction,
      clearingId,
      pieceKind: 'BUILDING',
      buildingType,
    })
  ) {
    throw new Error(`Cannot place ${buildingType} in ${clearingId}`);
  }

  const clearing = state.board.clearings[clearingId];
  const slotIndex = clearing.slots.findIndex((s) => s.kind === 'EMPTY');
  if (slotIndex === -1) {
    throw new Error(`No empty building slot in ${clearingId}`);
  }

  if (buildingType === 'MARQUISE_SAWMILL' && state.factions.marquise) {
    if (state.factions.marquise.buildingsRemaining.sawmill <= 0) throw new Error('No sawmills left');
    state.factions.marquise.buildingsRemaining.sawmill -= 1;
  } else if (buildingType === 'MARQUISE_WORKSHOP' && state.factions.marquise) {
    if (state.factions.marquise.buildingsRemaining.workshop <= 0) throw new Error('No workshops left');
    state.factions.marquise.buildingsRemaining.workshop -= 1;
  } else if (buildingType === 'MARQUISE_RECRUITER' && state.factions.marquise) {
    if (state.factions.marquise.buildingsRemaining.recruiter <= 0) throw new Error('No recruiters left');
    state.factions.marquise.buildingsRemaining.recruiter -= 1;
  } else if (buildingType === 'EYRIE_ROOST' && state.factions.eyrie) {
    if (state.factions.eyrie.roostsRemaining <= 0) throw new Error('No roosts left');
    if (clearing.slots.some((s) => s.kind === 'BUILDING' && s.type === 'EYRIE_ROOST')) {
      throw new Error(`Clearing ${clearingId} already has a Roost`);
    }
    state.factions.eyrie.roostsRemaining -= 1;
  } else if (buildingType === 'ALLIANCE_BASE_FOX' && state.factions.alliance) {
    if (!state.factions.alliance.basesRemaining.FOX) throw new Error('Fox base already on map');
    state.factions.alliance.basesRemaining.FOX = false;
  } else if (buildingType === 'ALLIANCE_BASE_RABBIT' && state.factions.alliance) {
    if (!state.factions.alliance.basesRemaining.RABBIT) throw new Error('Rabbit base already on map');
    state.factions.alliance.basesRemaining.RABBIT = false;
  } else if (buildingType === 'ALLIANCE_BASE_MOUSE' && state.factions.alliance) {
    if (!state.factions.alliance.basesRemaining.MOUSE) throw new Error('Mouse base already on map');
    state.factions.alliance.basesRemaining.MOUSE = false;
  }

  clearing.slots[slotIndex] = { kind: 'BUILDING', owner: playerId, type: buildingType };
  events.push({
    seq: state.meta.seq,
    type: 'BUILDING_PLACED',
    revealsHiddenInfo: false,
    playerId,
    clearingId,
    buildingType,
    slotIndex,
  });
  return slotIndex;
}

export function placeToken(
  state: GameState,
  playerId: PlayerId,
  clearingId: ClearingId,
  tokenType: TokenType,
  requestedCount: number,
  registry: HookRegistry,
  events: DomainEvent[],
): number {
  const player = state.players[playerId];
  if (!player || requestedCount <= 0) return 0;
  if (
    !registry.canPlacePiece({
      state,
      actorPlayerId: playerId,
      actorFaction: player.faction,
      clearingId,
      pieceKind: 'TOKEN',
      tokenType,
    })
  ) {
    return 0;
  }

  const clearing = state.board.clearings[clearingId];
  let placed = 0;

  if (tokenType === 'MARQUISE_WOOD' && state.factions.marquise) {
    placed = Math.min(requestedCount, state.factions.marquise.woodSupply);
    if (placed > 0) {
      state.factions.marquise.woodSupply -= placed;
      clearing.tokens.MARQUISE_WOOD = (clearing.tokens.MARQUISE_WOOD ?? 0) + placed;
    }
  } else if (tokenType === 'MARQUISE_KEEP' && state.factions.marquise) {
    placed = 1;
    state.factions.marquise.keepDestroyed = false;
    clearing.tokens.MARQUISE_KEEP = 1;
  } else if (tokenType === 'ALLIANCE_SYMPATHY' && state.factions.alliance) {
    placed = Math.min(1, state.factions.alliance.sympathyRemaining);
    if (placed > 0) {
      state.factions.alliance.sympathyRemaining -= placed;
      clearing.tokens.ALLIANCE_SYMPATHY = (clearing.tokens.ALLIANCE_SYMPATHY ?? 0) + placed;
    }
  }

  if (placed > 0) {
    events.push({
      seq: state.meta.seq,
      type: 'TOKEN_PLACED',
      revealsHiddenInfo: false,
      playerId,
      clearingId,
      tokenType,
      count: placed,
    });
  }
  return placed;
}

export function removeWoodToken(state: GameState, clearingId: ClearingId): void {
  const clearing = state.board.clearings[clearingId];
  const cur = clearing.tokens.MARQUISE_WOOD ?? 0;
  if (cur <= 0) throw new Error(`No wood in ${clearingId}`);
  if (cur === 1) {
    delete clearing.tokens.MARQUISE_WOOD;
  } else {
    clearing.tokens.MARQUISE_WOOD = cur - 1;
  }
  if (state.factions.marquise) {
    state.factions.marquise.woodSupply += 1;
  }
}

export function checkDominanceVictory(
  state: GameState,
  playerId: PlayerId,
  registry: HookRegistry,
  events: DomainEvent[],
): boolean {
  if (state.winner) return true;
  const player = state.players[playerId];
  if (!player || !player.activeDominance) return false;

  const { suit } = player.activeDominance;
  let won = false;

  if (suit === 'BIRD') {
    const rC1 = calculateRule(state, 'C1', registry).rulerId === playerId;
    const rC3 = calculateRule(state, 'C3', registry).rulerId === playerId;
    const rC2 = calculateRule(state, 'C2', registry).rulerId === playerId;
    const rC4 = calculateRule(state, 'C4', registry).rulerId === playerId;
    won = (rC1 && rC3) || (rC2 && rC4);
  } else {
    let ruledMatching = 0;
    for (const [cId, def] of Object.entries(AUTUMN_MAP.clearings)) {
      if (def.suit === suit && calculateRule(state, cId as ClearingId, registry).rulerId === playerId) {
        ruledMatching += 1;
      }
    }
    won = ruledMatching >= 3;
  }

  if (won) {
    const winners: PlayerId[] = [playerId];
    for (const other of Object.values(state.players)) {
      if (other.coalitionPartnerId === playerId) {
        winners.push(other.id);
      }
    }
    state.winner = {
      winnerIds: winners,
      kind: 'DOMINANCE',
      suit,
    };
    events.push({
      seq: state.meta.seq,
      type: 'GAME_WON',
      revealsHiddenInfo: false,
      result: state.winner,
    });
  }
  return won;
}

export function addItemToVagabond(
  state: GameState,
  itemId: string,
  status: 'READY' | 'EXHAUSTED' = 'READY',
): void {
  const vb = state.factions.vagabond;
  if (!vb) throw new Error('Vagabond faction not in game');
  const def = state.zones.items[itemId];
  if (!def) throw new Error(`Unknown itemId: ${itemId}`);

  let zone: 'SATCHEL' | 'TRACK' = 'SATCHEL';
  if (def.type === 'TEA' || def.type === 'BAG' || def.type === 'COIN') {
    let undamagedTrackCount = 0;
    for (const [id, itemState] of Object.entries(vb.items)) {
      if (itemState.zone === 'TRACK' && state.zones.items[id]?.type === def.type) {
        undamagedTrackCount += 1;
      }
    }
    if (undamagedTrackCount < 3) {
      zone = 'TRACK';
    }
  }
  vb.items[itemId] = { zone, status };
}
