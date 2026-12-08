import { ALL_CLEARING_IDS, ALL_FOREST_IDS, AUTUMN_MAP } from '../data/autumnMap.js';
import { BASE_DECK_CARDS } from '../data/cards.js';
import {
  BASE_QUESTS,
  EYRIE_LEADERS,
  RUIN_ITEMS_SPEC,
  SUPPLY_ITEMS_SPEC,
  VAGABOND_CHARACTERS,
} from '../data/factions.js';
import type { DecisionInput } from '../types/decisions.js';
import type { DomainEvent } from '../types/events.js';
import type { Frame } from '../types/frames.js';
import type {
  ClearingId,
  EyrieLeaderId,
  FactionId,
  ForestId,
  ItemId,
  PlayerId,
  VagabondCharacterId,
} from '../types/ids.js';
import type { ClearingState, GameState, ItemInstance, PlayerState } from '../types/state.js';
import { HookRegistry } from './hooks.js';
import {
  drawCards,
  findKeepClearingId,
  placeBuilding,
  placeToken,
  placeWarriorsFromSupply,
} from './primitives.js';
import { createRngFromSeed, shuffleWithRng } from './rng.js';

export interface CreateGamePlayerSpec {
  id: PlayerId;
  faction: FactionId;
}

export interface CreateGameConfig {
  gameId: string;
  seed: string;
  players: CreateGamePlayerSpec[];
  shuffleTurnOrder?: boolean;
}

const SETUP_FACTION_ORDER: FactionId[] = ['MARQUISE', 'EYRIE', 'ALLIANCE', 'VAGABOND'];

export function buildInitialGameState(config: CreateGameConfig): GameState {
  const playerCount = config.players.length;
  if (playerCount < 2 || playerCount > 4) {
    throw new Error(`Root base game requires 2 to 4 players, got ${playerCount}`);
  }

  const seenFactions = new Set<FactionId>();
  const seenIds = new Set<PlayerId>();
  for (const p of config.players) {
    if (seenFactions.has(p.faction)) throw new Error(`Duplicate faction: ${p.faction}`);
    if (seenIds.has(p.id)) throw new Error(`Duplicate playerId: ${p.id}`);
    seenFactions.add(p.faction);
    seenIds.add(p.id);
  }

  let rng = createRngFromSeed(config.seed);

  let orderedPlayers = [...config.players];
  if (config.shuffleTurnOrder) {
    [orderedPlayers, rng] = shuffleWithRng(rng, orderedPlayers);
  }

  // Items: 12 craftable + 4 shuffled ruin items
  const items: Record<ItemId, ItemInstance> = {};
  const craftedItemSupply: ItemId[] = [];
  let itemIdx = 1;
  for (const spec of SUPPLY_ITEMS_SPEC) {
    for (let i = 0; i < spec.count; i++) {
      const id = `supply_${spec.type.toLowerCase()}_${itemIdx++}`;
      items[id] = { id, type: spec.type, origin: 'SUPPLY' };
      craftedItemSupply.push(id);
    }
  }

  const rawRuinIds: ItemId[] = [];
  RUIN_ITEMS_SPEC.forEach((type, i) => {
    const id = `ruin_${type.toLowerCase()}_${i + 1}`;
    items[id] = { id, type, origin: 'RUIN' };
    rawRuinIds.push(id);
  });
  let shuffledRuins: ItemId[];
  [shuffledRuins, rng] = shuffleWithRng(rng, rawRuinIds);

  const clearings = {} as Record<ClearingId, ClearingState>;
  let ruinPtr = 0;
  for (const cId of ALL_CLEARING_IDS) {
    const def = AUTUMN_MAP.clearings[cId];
    const slots: ClearingState['slots'] = [];
    for (let i = 0; i < def.slots; i++) {
      if (def.hasRuinSlot && i === def.slots - 1) {
        slots.push({ kind: 'RUIN', hiddenItemId: shuffledRuins[ruinPtr++]! });
      } else {
        slots.push({ kind: 'EMPTY' });
      }
    }
    clearings[cId] = { warriors: {}, slots, tokens: {} };
  }

  // Deck (50 cards for 2P, 54 for 3-4P)
  const eligibleCards = BASE_DECK_CARDS.filter(
    (c) => !(playerCount === 2 && c.kind === 'DOMINANCE'),
  ).map((c) => c.id);
  let drawPile: string[];
  [drawPile, rng] = shuffleWithRng(rng, eligibleCards);

  const players: Record<PlayerId, PlayerState> = {};
  const factions: GameState['factions'] = {};

  orderedPlayers.forEach((spec, seatIndex) => {
    const hand = drawPile.splice(0, 3);
    players[spec.id] = {
      id: spec.id,
      seatIndex,
      faction: spec.faction,
      vp: 0,
      activeDominance: null,
      coalitionPartnerId: null,
      hand,
      craftedCards: [],
      craftedItems: [],
    };

    if (spec.faction === 'MARQUISE') {
      factions.marquise = {
        warriorSupply: 25,
        woodSupply: 8,
        keepDestroyed: false,
        buildingsRemaining: { sawmill: 6, workshop: 6, recruiter: 6 },
      };
    } else if (spec.faction === 'EYRIE') {
      factions.eyrie = {
        warriorSupply: 20,
        roostsRemaining: 7,
        currentLeader: null,
        availableLeaders: ['BUILDER', 'CHARISMATIC', 'COMMANDER', 'DESPOT'],
        decree: { RECRUIT: [], MOVE: [], BATTLE: [], BUILD: [] },
        resolvedDecreeEntryIds: [],
      };
    } else if (spec.faction === 'ALLIANCE') {
      factions.alliance = {
        warriorSupply: 10,
        officers: 0,
        sympathyRemaining: 10,
        basesRemaining: { FOX: true, RABBIT: true, MOUSE: true },
        supporters: [],
      };
    } else if (spec.faction === 'VAGABOND') {
      let shuffledQuests: string[];
      [shuffledQuests, rng] = shuffleWithRng(
        rng,
        BASE_QUESTS.map((q) => q.id),
      );
      const relationships: Record<PlayerId, 'INDIFFERENT'> = {};
      for (const other of orderedPlayers) {
        if (other.id !== spec.id) {
          relationships[other.id] = 'INDIFFERENT';
        }
      }
      factions.vagabond = {
        character: null,
        items: {},
        relationships,
        questDeck: shuffledQuests.slice(3),
        activeQuests: shuffledQuests.slice(0, 3),
        completedQuests: { FOX: 0, RABBIT: 0, MOUSE: 0 },
      };
    }
  });

  // Push TURN_LOOP at bottom, then setups in reverse of A -> B -> C -> D
  const execStack: Frame[] = [{ kind: 'TURN_LOOP' }];
  for (let i = SETUP_FACTION_ORDER.length - 1; i >= 0; i--) {
    const f = SETUP_FACTION_ORDER[i]!;
    const player = orderedPlayers.find((p) => p.faction === f);
    if (!player) continue;
    if (f === 'MARQUISE') {
      execStack.push({ kind: 'SETUP_MARQUISE', playerId: player.id, stage: 'CORNER' });
    } else if (f === 'EYRIE') {
      execStack.push({ kind: 'SETUP_EYRIE', playerId: player.id, stage: 'CORNER' });
    } else if (f === 'ALLIANCE') {
      execStack.push({ kind: 'SETUP_ALLIANCE', playerId: player.id });
    } else if (f === 'VAGABOND') {
      execStack.push({ kind: 'SETUP_VAGABOND', playerId: player.id, stage: 'CHARACTER' });
    }
  }

  return {
    meta: {
      gameId: config.gameId,
      engineVersion: 1,
      mapId: 'AUTUMN',
      playerCount: playerCount as 2 | 3 | 4,
      seq: 0,
      irreversibleSeq: 0,
    },
    rng,
    turn: {
      order: orderedPlayers.map((p) => p.id),
      activePlayerIndex: 0,
      roundNumber: 1,
      phase: 'SETUP',
      flags: {
        usedCraftLocations: [],
        usedPersistentCards: [],
        marquiseActionsRemaining: 3,
        marquiseRecruitedThisTurn: false,
        eyrieBirdAddedToDecreeThisTurn: false,
        vagabondAidsThisTurn: {},
      },
    },
    board: {
      clearings,
      vagabondLocation: null,
    },
    zones: {
      drawPile,
      discardPile: [],
      availableDominance: [],
      craftedItemSupply,
      removedItems: [],
      items,
    },
    players,
    factions,
    execStack,
    pendingDecision: null,
    winner: null,
  };
}

const CORNER_CLEARINGS: ClearingId[] = ['C1', 'C2', 'C3', 'C4'];

export function stepSetupFrame(
  state: GameState,
  frame: Extract<
    Frame,
    { kind: 'SETUP_MARQUISE' | 'SETUP_EYRIE' | 'SETUP_ALLIANCE' | 'SETUP_VAGABOND' }
  >,
  registry: HookRegistry,
  events: DomainEvent[],
): 'CONTINUE' | 'WAIT_INPUT' {
  if (frame.kind === 'SETUP_MARQUISE') {
    if (frame.stage === 'CORNER') {
      state.pendingDecision = {
        kind: 'CHOOSE_LOCATION',
        playerId: frame.playerId,
        reason: 'SETUP_MARQUISE_CORNER',
        locationIds: [...CORNER_CLEARINGS],
      };
      return 'WAIT_INPUT';
    }

    const keepClearingId = frame.keepClearingId!;
    const candidates = [keepClearingId, ...AUTUMN_MAP.clearings[keepClearingId].paths].filter(
      (cId) => state.board.clearings[cId].slots.some((s) => s.kind === 'EMPTY'),
    );
    state.pendingDecision = {
      kind: 'CHOOSE_LOCATION',
      playerId: frame.playerId,
      reason: 'SETUP_MARQUISE_BUILDING',
      locationIds: candidates,
      context: { building: frame.stage },
    };
    return 'WAIT_INPUT';
  }

  if (frame.kind === 'SETUP_EYRIE') {
    if (frame.stage === 'CORNER') {
      const keepClearing = findKeepClearingId(state);
      if (keepClearing) {
        const opp = AUTUMN_MAP.clearings[keepClearing].oppositeCornerId!;
        placeBuilding(state, frame.playerId, opp, 'EYRIE_ROOST', registry, events);
        placeWarriorsFromSupply(state, frame.playerId, opp, 6, registry, events);
        frame.startClearingId = opp;
        frame.stage = 'LEADER';
        return 'CONTINUE';
      }

      state.pendingDecision = {
        kind: 'CHOOSE_LOCATION',
        playerId: frame.playerId,
        reason: 'SETUP_EYRIE_CORNER',
        locationIds: [...CORNER_CLEARINGS],
      };
      return 'WAIT_INPUT';
    }

    state.pendingDecision = {
      kind: 'CHOOSE_OPTION',
      playerId: frame.playerId,
      reason: 'SETUP_EYRIE_LEADER',
      options: (Object.keys(EYRIE_LEADERS) as EyrieLeaderId[]).map((id) => ({
        id,
        label: EYRIE_LEADERS[id].name,
      })),
    };
    return 'WAIT_INPUT';
  }

  if (frame.kind === 'SETUP_ALLIANCE') {
    drawCards(state, frame.playerId, 3, 'SUPPORTERS', registry, events);
    events.push({
      seq: state.meta.seq,
      type: 'SETUP_STEP_COMPLETED',
      revealsHiddenInfo: false,
      playerId: frame.playerId,
      faction: 'ALLIANCE',
      detail: 'DREW_3_SUPPORTERS',
    });
    state.execStack.pop();
    return 'CONTINUE';
  }

  // SETUP_VAGABOND
  if (frame.stage === 'CHARACTER') {
    state.pendingDecision = {
      kind: 'CHOOSE_OPTION',
      playerId: frame.playerId,
      reason: 'SETUP_VAGABOND_CHARACTER',
      options: (Object.keys(VAGABOND_CHARACTERS) as VagabondCharacterId[]).map((id) => ({
        id,
        label: VAGABOND_CHARACTERS[id].name,
      })),
    };
    return 'WAIT_INPUT';
  }

  state.pendingDecision = {
    kind: 'CHOOSE_LOCATION',
    playerId: frame.playerId,
    reason: 'SETUP_VAGABOND_FOREST',
    locationIds: [...ALL_FOREST_IDS],
  };
  return 'WAIT_INPUT';
}

export function handleSetupInput(
  state: GameState,
  frame: Extract<
    Frame,
    { kind: 'SETUP_MARQUISE' | 'SETUP_EYRIE' | 'SETUP_ALLIANCE' | 'SETUP_VAGABOND' }
  >,
  input: DecisionInput,
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  if (frame.kind === 'SETUP_MARQUISE') {
    const loc = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
      .locationId as ClearingId;

    if (frame.stage === 'CORNER') {
      placeToken(state, frame.playerId, loc, 'MARQUISE_KEEP', 1, registry, events);
      const opposite = AUTUMN_MAP.clearings[loc].oppositeCornerId;
      for (const cId of ALL_CLEARING_IDS) {
        if (cId !== opposite) {
          placeWarriorsFromSupply(state, frame.playerId, cId, 1, registry, events);
        }
      }
      frame.keepClearingId = loc;
      frame.stage = 'SAWMILL';
      return;
    }

    if (frame.stage === 'SAWMILL') {
      placeBuilding(state, frame.playerId, loc, 'MARQUISE_SAWMILL', registry, events);
      frame.stage = 'WORKSHOP';
      return;
    }

    if (frame.stage === 'WORKSHOP') {
      placeBuilding(state, frame.playerId, loc, 'MARQUISE_WORKSHOP', registry, events);
      frame.stage = 'RECRUITER';
      return;
    }

    if (frame.stage === 'RECRUITER') {
      placeBuilding(state, frame.playerId, loc, 'MARQUISE_RECRUITER', registry, events);
      events.push({
        seq: state.meta.seq,
        type: 'SETUP_STEP_COMPLETED',
        revealsHiddenInfo: false,
        playerId: frame.playerId,
        faction: 'MARQUISE',
        detail: 'SETUP_COMPLETE',
      });
      state.execStack.pop();
      return;
    }
  }

  if (frame.kind === 'SETUP_EYRIE') {
    if (frame.stage === 'CORNER') {
      const loc = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
        .locationId as ClearingId;
      placeBuilding(state, frame.playerId, loc, 'EYRIE_ROOST', registry, events);
      placeWarriorsFromSupply(state, frame.playerId, loc, 6, registry, events);
      frame.startClearingId = loc;
      frame.stage = 'LEADER';
      return;
    }

    const leaderId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>)
      .optionId as EyrieLeaderId;
    const eyrie = state.factions.eyrie!;
    eyrie.currentLeader = leaderId;
    eyrie.availableLeaders = (['BUILDER', 'CHARISMATIC', 'COMMANDER', 'DESPOT'] as EyrieLeaderId[]).filter(
      (l) => l !== leaderId,
    );
    const [col1, col2] = EYRIE_LEADERS[leaderId].viziers;
    eyrie.decree[col1].push({ entryId: `vizier_${leaderId}_1`, kind: 'VIZIER' });
    eyrie.decree[col2].push({ entryId: `vizier_${leaderId}_2`, kind: 'VIZIER' });

    events.push({
      seq: state.meta.seq,
      type: 'EYRIE_LEADER_CHOSEN',
      revealsHiddenInfo: false,
      playerId: frame.playerId,
      leaderId,
    });
    events.push({
      seq: state.meta.seq,
      type: 'SETUP_STEP_COMPLETED',
      revealsHiddenInfo: false,
      playerId: frame.playerId,
      faction: 'EYRIE',
      detail: `LEADER_${leaderId}`,
    });
    state.execStack.pop();
    return;
  }

  if (frame.kind === 'SETUP_VAGABOND') {
    if (frame.stage === 'CHARACTER') {
      const charId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>)
        .optionId as VagabondCharacterId;
      const vb = state.factions.vagabond!;
      vb.character = charId;
      VAGABOND_CHARACTERS[charId].startingItems.forEach((type, idx) => {
        const id = `vb_start_${type.toLowerCase()}_${idx + 1}`;
        state.zones.items[id] = { id, type, origin: 'VAGABOND' };
        vb.items[id] = {
          zone: type === 'TEA' || type === 'BAG' || type === 'COIN' ? 'TRACK' : 'SATCHEL',
          status: 'READY',
        };
      });
      frame.stage = 'FOREST';
      return;
    }

    const forestId = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
      .locationId as ForestId;
    state.board.vagabondLocation = forestId;
    events.push({
      seq: state.meta.seq,
      type: 'SETUP_STEP_COMPLETED',
      revealsHiddenInfo: false,
      playerId: frame.playerId,
      faction: 'VAGABOND',
      detail: `START_${state.factions.vagabond!.character}_${forestId}`,
    });
    state.execStack.pop();
  }
}
