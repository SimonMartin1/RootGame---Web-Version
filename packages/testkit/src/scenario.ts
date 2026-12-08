import {
  ALL_CLEARING_IDS,
  AUTUMN_MAP,
  BASE_DECK_CARDS,
  BASE_QUESTS,
  createRngFromSeed,
  RUIN_ITEMS_SPEC,
  SUPPLY_ITEMS_SPEC,
  VAGABOND_CHARACTERS,
  type BuildingType,
  type CardId,
  type ClearingId,
  type ClearingState,
  type EyrieLeaderId,
  type FactionId,
  type Frame,
  type GameState,
  type ItemInstance,
  type ItemType,
  type LocationId,
  type PlayerId,
  type PlayerState,
  type TokenType,
  type VagabondCharacterId,
  type VagabondItemState,
  type VagabondRelationship,
} from '@root/engine';

export interface ScenarioPlayerSpec {
  id: PlayerId;
  faction: FactionId;
  vp?: number;
  hand?: CardId[];
  craftedCards?: CardId[];
  eyrieLeader?: EyrieLeaderId;
  vagabondCharacter?: VagabondCharacterId;
  vagabondLocation?: LocationId;
  vagabondItems?: Array<{ type: ItemType; zone?: 'SATCHEL' | 'TRACK' | 'DAMAGED'; status?: 'READY' | 'EXHAUSTED' }>;
  vagabondRelationships?: Partial<Record<PlayerId, VagabondRelationship>>;
  allianceOfficers?: number;
  allianceSupporters?: CardId[];
}

export interface ScenarioPlacementSpec {
  clearingId: ClearingId;
  warriors?: Partial<Record<FactionId, number>>;
  buildings?: Array<{ owner: PlayerId; type: BuildingType }>;
  tokens?: Partial<Record<TokenType, number>>;
}

export interface ScenarioOptions {
  seed?: string;
  playerCount?: 2 | 3 | 4;
  players: ScenarioPlayerSpec[];
  placements?: ScenarioPlacementSpec[];
  activePlayerIndex?: number;
  phase?: 'SETUP' | 'BIRDSONG' | 'DAYLIGHT' | 'EVENING';
  execStack?: Frame[];
  noRuins?: boolean;
}

export function createScenarioState(opts: ScenarioOptions): GameState {
  const playerCount = (opts.playerCount ?? opts.players.length) as 2 | 3 | 4;
  const rng = createRngFromSeed(opts.seed ?? 'scenario-seed');

  const usedCards = new Set<CardId>();
  const claimCard = (cId: CardId) => {
    if (usedCards.has(cId)) throw new Error(`Duplicate cardId in scenario setup: ${cId}`);
    usedCards.add(cId);
  };

  // Build item catalog
  const items: Record<string, ItemInstance> = {};
  const craftedItemSupply: string[] = [];
  let itemIdx = 1;
  for (const spec of SUPPLY_ITEMS_SPEC) {
    for (let i = 0; i < spec.count; i++) {
      const id = `supply_${spec.type.toLowerCase()}_${itemIdx++}`;
      items[id] = { id, type: spec.type, origin: 'SUPPLY' };
      craftedItemSupply.push(id);
    }
  }

  const ruinIds: string[] = [];
  RUIN_ITEMS_SPEC.forEach((type, i) => {
    const id = `ruin_${type.toLowerCase()}_${i + 1}`;
    items[id] = { id, type, origin: 'RUIN' };
    ruinIds.push(id);
  });

  // Clearings
  const clearings = {} as Record<ClearingId, ClearingState>;
  let ruinPtr = 0;
  for (const cId of ALL_CLEARING_IDS) {
    const def = AUTUMN_MAP.clearings[cId];
    const slots: ClearingState['slots'] = [];
    for (let i = 0; i < def.slots; i++) {
      if (!opts.noRuins && def.hasRuinSlot && i === def.slots - 1 && ruinPtr < ruinIds.length) {
        slots.push({ kind: 'RUIN', hiddenItemId: ruinIds[ruinPtr++]! });
      } else {
        slots.push({ kind: 'EMPTY' });
      }
    }
    clearings[cId] = { warriors: {}, slots, tokens: {} };
  }

  const removedItems: string[] = [];
  if (opts.noRuins) {
    removedItems.push(...ruinIds);
  }

  const players: Record<PlayerId, PlayerState> = {};
  const factions: GameState['factions'] = {};
  let vagabondLocation: LocationId | null = null;

  opts.players.forEach((spec, seatIndex) => {
    const hand = spec.hand ?? [];
    const craftedCards = spec.craftedCards ?? [];
    hand.forEach(claimCard);
    craftedCards.forEach(claimCard);

    players[spec.id] = {
      id: spec.id,
      seatIndex,
      faction: spec.faction,
      vp: spec.vp ?? 0,
      activeDominance: null,
      coalitionPartnerId: null,
      hand: [...hand],
      craftedCards: [...craftedCards],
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
      const leader = spec.eyrieLeader ?? 'CHARISMATIC';
      factions.eyrie = {
        warriorSupply: 20,
        roostsRemaining: 7,
        currentLeader: leader,
        availableLeaders: (['BUILDER', 'CHARISMATIC', 'COMMANDER', 'DESPOT'] as EyrieLeaderId[]).filter(
          (l) => l !== leader,
        ),
        decree: { RECRUIT: [], MOVE: [], BATTLE: [], BUILD: [] },
        resolvedDecreeEntryIds: [],
      };
    } else if (spec.faction === 'ALLIANCE') {
      const supporters = spec.allianceSupporters ?? [];
      supporters.forEach(claimCard);
      const officers = spec.allianceOfficers ?? 0;
      factions.alliance = {
        warriorSupply: 10 - officers,
        officers,
        sympathyRemaining: 10,
        basesRemaining: { FOX: true, RABBIT: true, MOUSE: true },
        supporters: [...supporters],
      };
    } else if (spec.faction === 'VAGABOND') {
      const charId = spec.vagabondCharacter ?? 'THIEF';
      const vbItems: Record<string, VagabondItemState> = {};
      const itemSpecs =
        spec.vagabondItems ??
        VAGABOND_CHARACTERS[charId].startingItems.map((type) => ({
          type,
          zone: type === 'TEA' || type === 'BAG' || type === 'COIN' ? ('TRACK' as const) : ('SATCHEL' as const),
          status: 'READY' as const,
        }));
      itemSpecs.forEach((it, idx) => {
        const id = `vb_${it.type.toLowerCase()}_${idx + 1}`;
        items[id] = { id, type: it.type, origin: 'VAGABOND' };
        vbItems[id] = { zone: it.zone ?? 'SATCHEL', status: it.status ?? 'READY' };
      });
      const relationships: Record<PlayerId, VagabondRelationship> = {};
      for (const other of opts.players) {
        if (other.id !== spec.id) {
          relationships[other.id] = spec.vagabondRelationships?.[other.id] ?? 'INDIFFERENT';
        }
      }
      vagabondLocation = spec.vagabondLocation ?? 'F1';
      factions.vagabond = {
        character: charId,
        items: vbItems,
        relationships,
        questDeck: BASE_QUESTS.slice(3).map((q) => q.id),
        activeQuests: BASE_QUESTS.slice(0, 3).map((q) => q.id),
        completedQuests: { FOX: 0, RABBIT: 0, MOUSE: 0 },
      };
    }
  });

  // Apply board placements and subtract from supplies
  let placedKeep = false;
  for (const p of opts.placements ?? []) {
    const clearing = clearings[p.clearingId];
    for (const [f, count] of Object.entries(p.warriors ?? {})) {
      const n = count ?? 0;
      if (n <= 0) continue;
      clearing.warriors[f as FactionId] = (clearing.warriors[f as FactionId] ?? 0) + n;
      if (f === 'MARQUISE' && factions.marquise) factions.marquise.warriorSupply -= n;
      if (f === 'EYRIE' && factions.eyrie) factions.eyrie.warriorSupply -= n;
      if (f === 'ALLIANCE' && factions.alliance) factions.alliance.warriorSupply -= n;
    }

    for (const b of p.buildings ?? []) {
      const emptyIdx = clearing.slots.findIndex((s) => s.kind === 'EMPTY');
      if (emptyIdx === -1) {
        throw new Error(`No empty building slot in ${p.clearingId} for ${b.type}`);
      }
      clearing.slots[emptyIdx] = { kind: 'BUILDING', owner: b.owner, type: b.type };
      if (b.type === 'MARQUISE_SAWMILL' && factions.marquise) factions.marquise.buildingsRemaining.sawmill -= 1;
      if (b.type === 'MARQUISE_WORKSHOP' && factions.marquise) factions.marquise.buildingsRemaining.workshop -= 1;
      if (b.type === 'MARQUISE_RECRUITER' && factions.marquise) factions.marquise.buildingsRemaining.recruiter -= 1;
      if (b.type === 'EYRIE_ROOST' && factions.eyrie) factions.eyrie.roostsRemaining -= 1;
      if (b.type === 'ALLIANCE_BASE_FOX' && factions.alliance) factions.alliance.basesRemaining.FOX = false;
      if (b.type === 'ALLIANCE_BASE_RABBIT' && factions.alliance) factions.alliance.basesRemaining.RABBIT = false;
      if (b.type === 'ALLIANCE_BASE_MOUSE' && factions.alliance) factions.alliance.basesRemaining.MOUSE = false;
    }

    for (const [t, count] of Object.entries(p.tokens ?? {})) {
      const n = count ?? 0;
      if (n <= 0) continue;
      const tok = t as TokenType;
      clearing.tokens[tok] = (clearing.tokens[tok] ?? 0) + n;
      if (tok === 'MARQUISE_WOOD' && factions.marquise) factions.marquise.woodSupply -= n;
      if (tok === 'MARQUISE_KEEP') placedKeep = true;
      if (tok === 'ALLIANCE_SYMPATHY' && factions.alliance) factions.alliance.sympathyRemaining -= n;
    }
  }

  if (factions.marquise && !placedKeep) {
    factions.marquise.keepDestroyed = true;
  }

  const drawPile = BASE_DECK_CARDS.filter((c) => {
    if (playerCount === 2 && c.kind === 'DOMINANCE') return false;
    return !usedCards.has(c.id);
  }).map((c) => c.id);

  return {
    meta: {
      gameId: 'test-game',
      engineVersion: 1,
      mapId: 'AUTUMN',
      playerCount,
      seq: 0,
      irreversibleSeq: 0,
    },
    rng,
    turn: {
      order: opts.players.map((p) => p.id),
      activePlayerIndex: opts.activePlayerIndex ?? 0,
      roundNumber: 1,
      phase: opts.phase ?? 'DAYLIGHT',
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
      vagabondLocation,
    },
    zones: {
      drawPile,
      discardPile: [],
      availableDominance: [],
      craftedItemSupply,
      removedItems,
      items,
    },
    players,
    factions,
    execStack: opts.execStack ? structuredClone(opts.execStack) : [],
    pendingDecision: null,
    winner: null,
  };
}
