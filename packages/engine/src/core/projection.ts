import type { DomainEvent, RedactedEvent } from '../types/events.js';
import type { ClearingId, PlayerId } from '../types/ids.js';
import type { GameState } from '../types/state.js';
import type {
  PlayerView,
  RedactedClearingSlot,
  RedactedClearingState,
  RedactedPendingDecision,
  RedactedPlayerState,
} from '../types/view.js';

export function projectState(state: GameState, viewerId: PlayerId | null): PlayerView {
  const clearings = {} as Record<ClearingId, RedactedClearingState>;
  for (const [cId, clearing] of Object.entries(state.board.clearings)) {
    const slots: RedactedClearingSlot[] = clearing.slots.map((slot) => {
      if (slot.kind === 'RUIN') {
        return { kind: 'RUIN' };
      }
      if (slot.kind === 'EMPTY') {
        return { kind: 'EMPTY' };
      }
      return { kind: 'BUILDING', owner: slot.owner, type: slot.type };
    });
    clearings[cId as ClearingId] = {
      warriors: { ...clearing.warriors },
      slots,
      tokens: { ...clearing.tokens },
    };
  }

  const players: Record<PlayerId, RedactedPlayerState> = {};
  for (const [pId, p] of Object.entries(state.players)) {
    const isOwner = viewerId !== null && viewerId === pId;
    players[pId] = {
      id: p.id,
      seatIndex: p.seatIndex,
      faction: p.faction,
      vp: p.vp,
      activeDominance: p.activeDominance,
      coalitionPartnerId: p.coalitionPartnerId,
      handCount: p.hand.length,
      ...(isOwner ? { hand: [...p.hand] } : {}),
      craftedCards: [...p.craftedCards],
      craftedItems: [...p.craftedItems],
    };
  }

  const viewerFaction = viewerId ? state.players[viewerId]?.faction : null;

  const factions: PlayerView['factions'] = {};
  if (state.factions.marquise) {
    factions.marquise = structuredClone(state.factions.marquise);
  }
  if (state.factions.eyrie) {
    factions.eyrie = {
      warriorSupply: state.factions.eyrie.warriorSupply,
      roostsRemaining: state.factions.eyrie.roostsRemaining,
      currentLeader: state.factions.eyrie.currentLeader,
      availableLeaders: [...state.factions.eyrie.availableLeaders],
      decree: structuredClone(state.factions.eyrie.decree),
    };
  }
  if (state.factions.alliance) {
    const wa = state.factions.alliance;
    factions.alliance = {
      warriorSupply: wa.warriorSupply,
      officers: wa.officers,
      sympathyRemaining: wa.sympathyRemaining,
      basesRemaining: { ...wa.basesRemaining },
      supportersCount: wa.supporters.length,
      ...(viewerFaction === 'ALLIANCE' ? { supporters: [...wa.supporters] } : {}),
    };
  }
  if (state.factions.vagabond) {
    const vb = state.factions.vagabond;
    factions.vagabond = {
      character: vb.character,
      items: structuredClone(vb.items),
      relationships: { ...vb.relationships },
      questDeckCount: vb.questDeck.length,
      activeQuests: [...vb.activeQuests],
      completedQuests: { ...vb.completedQuests },
    };
  }

  let pendingDecision: RedactedPendingDecision | null = null;
  if (state.pendingDecision) {
    if (viewerId !== null && state.pendingDecision.playerId === viewerId) {
      pendingDecision = structuredClone(state.pendingDecision);
    } else {
      pendingDecision = {
        kind: 'REDACTED',
        playerId: state.pendingDecision.playerId,
        reason: state.pendingDecision.reason,
      };
    }
  }

  return {
    viewerId,
    meta: { ...state.meta },
    turn: {
      order: [...state.turn.order],
      activePlayerIndex: state.turn.activePlayerIndex,
      roundNumber: state.turn.roundNumber,
      phase: state.turn.phase,
    },
    board: {
      clearings,
      vagabondLocation: state.board.vagabondLocation,
    },
    zones: {
      drawPileCount: state.zones.drawPile.length,
      discardPile: [...state.zones.discardPile],
      availableDominance: [...state.zones.availableDominance],
      craftedItemSupply: [...state.zones.craftedItemSupply],
      removedItems: [...state.zones.removedItems],
      items: structuredClone(state.zones.items),
    },
    players,
    factions,
    pendingDecision,
    winner: state.winner ? structuredClone(state.winner) : null,
  };
}

export function redactEvent(event: DomainEvent, viewerId: PlayerId | null): RedactedEvent {
  if (event.type === 'CARDS_DRAWN') {
    const canSee = viewerId !== null && viewerId === event.playerId;
    return {
      seq: event.seq,
      type: 'CARDS_DRAWN',
      revealsHiddenInfo: true,
      playerId: event.playerId,
      destination: event.destination,
      count: event.cardIds.length,
      ...(canSee ? { cardIds: [...event.cardIds] } : {}),
      deckReshuffled: event.deckReshuffled,
    };
  }

  if (event.type === 'HAND_REVEALED') {
    const canSee =
      viewerId !== null && (viewerId === event.ownerId || viewerId === event.viewerTargetId);
    return {
      seq: event.seq,
      type: 'HAND_REVEALED',
      revealsHiddenInfo: true,
      ownerId: event.ownerId,
      viewerTargetId: event.viewerTargetId,
      count: event.cardIds.length,
      ...(canSee ? { cardIds: [...event.cardIds] } : {}),
    };
  }

  if (event.type === 'OUTRAGE_CARD_GIVEN') {
    const canSee =
      viewerId !== null && (viewerId === event.fromPlayerId || viewerId === event.alliancePlayerId);
    return {
      seq: event.seq,
      type: 'OUTRAGE_CARD_GIVEN',
      revealsHiddenInfo: false,
      fromPlayerId: event.fromPlayerId,
      alliancePlayerId: event.alliancePlayerId,
      clearingId: event.clearingId,
      count: 1,
      ...(canSee ? { cardId: event.cardId } : {}),
      discardedForLimit: event.discardedForLimit,
    };
  }

  if (event.type === 'CARD_STOLEN') {
    const canSee =
      viewerId !== null && (viewerId === event.fromPlayerId || viewerId === event.toPlayerId);
    return {
      seq: event.seq,
      type: 'CARD_STOLEN',
      revealsHiddenInfo: true,
      fromPlayerId: event.fromPlayerId,
      toPlayerId: event.toPlayerId,
      count: 1,
      ...(canSee ? { cardId: event.cardId } : {}),
    };
  }

  if (event.type === 'WA_MOBILIZED') {
    const canSee = viewerId !== null && viewerId === event.alliancePlayerId;
    return {
      seq: event.seq,
      type: 'WA_MOBILIZED',
      revealsHiddenInfo: false,
      alliancePlayerId: event.alliancePlayerId,
      count: 1,
      ...(canSee ? { cardId: event.cardId } : {}),
    };
  }

  if (event.type === 'VAGABOND_AIDED') {
    const canSee =
      viewerId !== null &&
      (viewerId === event.vagabondPlayerId || viewerId === event.targetPlayerId);
    return {
      seq: event.seq,
      type: 'VAGABOND_AIDED',
      revealsHiddenInfo: false,
      vagabondPlayerId: event.vagabondPlayerId,
      targetPlayerId: event.targetPlayerId,
      count: 1,
      ...(canSee ? { cardId: event.cardId } : {}),
      ...(event.takenItemId ? { takenItemId: event.takenItemId } : {}),
    };
  }

  return event;
}
