import {
  ALL_CLEARING_IDS,
  areClearingsConnectedByPath,
  areLocationsAdjacentForVagabond,
  AUTUMN_MAP,
  isClearingId,
} from '../data/autumnMap.js';
import { getCardDef } from '../data/cards.js';
import type {
  AllowedMoveSpec,
  DecisionInput,
  LegalInputs,
  LossTarget,
  OptionItem,
} from '../types/decisions.js';
import type { DomainEvent } from '../types/events.js';
import type {
  BattleContext,
  Frame,
  PendingTrigger,
  RemovedPieceRecord,
} from '../types/frames.js';
import type { CardId, ClearingId, PlayerId, TokenType } from '../types/ids.js';
import type { GameState } from '../types/state.js';
import {
  getClearingEnemiesForPlayer,
  getLegalMarquiseMoves,
  getMarquiseSawmillClearings,
  handleMarquiseInput,
  stepMarquiseFrame,
} from '../factions/marquise.js';
import { handleEyrieInput, stepEyrieFrame } from '../factions/eyrie.js';
import { handleAllianceInput, stepAllianceFrame } from '../factions/alliance.js';
import {
  countUndamagedTrackItems,
  handleVagabondInput,
  stepVagabondFrame,
} from '../factions/vagabond.js';
import {
  buildHookRegistry,
  cardMatchesSuit,
  countVagabondUndamagedItems,
  HookRegistry,
} from './hooks.js';
import {
  addCardToSupporters,
  checkDominanceVictory,
  countAllianceBasesOnMap,
  discardCard,
  drawCards,
  executeMovePieces,
  findKeepClearingId,
  placeWarriorsFromSupply,
  pushTriggers,
  removePiecesBatch,
  scoreVp,
} from './primitives.js';
import { nextInt, rollBattleDice } from './rng.js';
import { calculateRule } from './rule.js';
import {
  buildInitialGameState,
  type CreateGameConfig,
  handleSetupInput,
  stepSetupFrame,
} from './setup.js';

export class EngineValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineValidationError';
  }
}

export interface EngineResult {
  state: GameState;
  events: DomainEvent[];
}

const MAX_PUMP_STEPS = 500;

export function getLegalInputs(state: GameState): LegalInputs | null {
  const pd = state.pendingDecision;
  if (!pd) return null;
  switch (pd.kind) {
    case 'CHOOSE_OPTION':
      return { kind: 'CHOOSE_OPTION', optionIds: pd.options.map((o) => o.id) };
    case 'CHOOSE_LOCATION':
      return { kind: 'CHOOSE_LOCATION', locationIds: [...pd.locationIds] };
    case 'CHOOSE_CARDS':
      return { kind: 'CHOOSE_CARDS', pool: [...pd.pool], min: pd.min, max: pd.max };
    case 'CHOOSE_MOVE':
      return { kind: 'CHOOSE_MOVE', allowedMoves: structuredClone(pd.allowedMoves) };
    case 'ASSIGN_LOSSES':
      return {
        kind: 'ASSIGN_LOSSES',
        hitsRemaining: pd.hitsRemaining,
        targetIds: pd.targets.map((t) => t.targetId),
      };
    case 'ORDER_TRIGGERS':
      return {
        kind: 'ORDER_TRIGGERS',
        triggerIds: pd.triggers.map((t) => t.triggerId),
      };
  }
}

function validateInput(state: GameState, actorId: PlayerId, input: DecisionInput): void {
  const pd = state.pendingDecision;
  if (!pd) {
    throw new EngineValidationError('No pending decision in current state');
  }
  if (state.winner) {
    throw new EngineValidationError('Game is already over');
  }
  if (pd.playerId !== actorId) {
    throw new EngineValidationError(
      `Expected decision from ${pd.playerId}, got ${actorId}`,
    );
  }
  if (input.kind !== pd.kind) {
    throw new EngineValidationError(`Expected input kind ${pd.kind}, got ${input.kind}`);
  }

  switch (pd.kind) {
    case 'CHOOSE_OPTION': {
      const i = input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>;
      if (!pd.options.some((o) => o.id === i.optionId)) {
        throw new EngineValidationError(`Illegal optionId: ${i.optionId}`);
      }
      break;
    }
    case 'CHOOSE_LOCATION': {
      const i = input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>;
      if (!pd.locationIds.includes(i.locationId)) {
        throw new EngineValidationError(`Illegal locationId: ${i.locationId}`);
      }
      break;
    }
    case 'CHOOSE_CARDS': {
      const i = input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>;
      if (i.cardIds.length < pd.min || i.cardIds.length > pd.max) {
        throw new EngineValidationError(
          `Expected between ${pd.min} and ${pd.max} cards, got ${i.cardIds.length}`,
        );
      }
      const unique = new Set(i.cardIds);
      if (unique.size !== i.cardIds.length) {
        throw new EngineValidationError('Duplicate cardIds in selection');
      }
      for (const id of i.cardIds) {
        if (!pd.pool.includes(id)) {
          throw new EngineValidationError(`Card ${id} is not in legal pool`);
        }
      }
      break;
    }
    case 'CHOOSE_MOVE': {
      const i = input as Extract<DecisionInput, { kind: 'CHOOSE_MOVE' }>;
      const spec = pd.allowedMoves.find((m) => m.from === i.from && m.to === i.to);
      if (!spec) {
        throw new EngineValidationError(`Illegal move ${i.from} -> ${i.to}`);
      }
      if (i.count < spec.minCount || i.count > spec.maxCount) {
        throw new EngineValidationError(`Illegal move count ${i.count}`);
      }
      if (i.allyCount !== undefined) {
        if (i.allyCount < 0 || i.allyCount > (spec.maxAllyCount ?? 0)) {
          throw new EngineValidationError(`Illegal ally move count ${i.allyCount}`);
        }
      }
      break;
    }
    case 'ASSIGN_LOSSES': {
      const i = input as Extract<DecisionInput, { kind: 'ASSIGN_LOSSES' }>;
      if (i.targetIds.length !== pd.hitsRemaining) {
        throw new EngineValidationError(
          `Expected ${pd.hitsRemaining} loss targets, got ${i.targetIds.length}`,
        );
      }
      const unique = new Set(i.targetIds);
      if (unique.size !== i.targetIds.length) {
        throw new EngineValidationError('Duplicate targetIds in ASSIGN_LOSSES');
      }
      const validIds = new Set(pd.targets.map((t) => t.targetId));
      for (const id of i.targetIds) {
        if (!validIds.has(id)) {
          throw new EngineValidationError(`Illegal loss targetId: ${id}`);
        }
      }
      break;
    }
    case 'ORDER_TRIGGERS': {
      const i = input as Extract<DecisionInput, { kind: 'ORDER_TRIGGERS' }>;
      const expected = new Set(pd.triggers.map((t) => t.triggerId));
      if (i.orderedTriggerIds.length !== expected.size) {
        throw new EngineValidationError('Must order all pending triggers');
      }
      const seen = new Set<string>();
      for (const id of i.orderedTriggerIds) {
        if (!expected.has(id) || seen.has(id)) {
          throw new EngineValidationError(`Invalid triggerId in ordering: ${id}`);
        }
        seen.add(id);
      }
      break;
    }
  }
}

function triggerToFrame(trigger: PendingTrigger): Frame {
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

export { pushTriggers };

function findMatchingAmbushCards(
  state: GameState,
  playerId: PlayerId,
  clearingId: ClearingId,
): CardId[] {
  const player = state.players[playerId];
  if (!player) return [];
  const clearingSuit = AUTUMN_MAP.clearings[clearingId].suit;
  return player.hand.filter((cId) => {
    const def = getCardDef(cId);
    return def.kind === 'AMBUSH' && cardMatchesSuit(def.suit, clearingSuit);
  });
}

function findBattleFrameBelowTop(state: GameState): Extract<Frame, { kind: 'ACTION_BATTLE' }> | null {
  for (let i = state.execStack.length - 1; i >= 0; i--) {
    const f = state.execStack[i];
    if (f && f.kind === 'ACTION_BATTLE') return f;
  }
  return null;
}

function collectLossTargetsForWarriorFaction(
  state: GameState,
  playerId: PlayerId,
  clearingId: ClearingId,
): LossTarget[] {
  const player = state.players[playerId];
  if (!player) return [];
  const clearing = state.board.clearings[clearingId];
  const targets: LossTarget[] = [];

  clearing.slots.forEach((slot, slotIndex) => {
    if (slot.kind === 'BUILDING' && slot.owner === playerId) {
      targets.push({
        targetId: `BLD_${clearingId}_${slotIndex}`,
        kind: 'BUILDING',
        clearingId,
        slotIndex,
        buildingType: slot.type,
      });
    }
  });

  if (player.faction === 'MARQUISE') {
    const woodCount = clearing.tokens.MARQUISE_WOOD ?? 0;
    for (let i = 0; i < woodCount; i++) {
      targets.push({
        targetId: `TOK_${clearingId}_MARQUISE_WOOD_${i}`,
        kind: 'TOKEN',
        clearingId,
        tokenType: 'MARQUISE_WOOD',
      });
    }
    const keepCount = clearing.tokens.MARQUISE_KEEP ?? 0;
    for (let i = 0; i < keepCount; i++) {
      targets.push({
        targetId: `TOK_${clearingId}_MARQUISE_KEEP_${i}`,
        kind: 'TOKEN',
        clearingId,
        tokenType: 'MARQUISE_KEEP',
      });
    }
  } else if (player.faction === 'ALLIANCE') {
    const sympCount = clearing.tokens.ALLIANCE_SYMPATHY ?? 0;
    for (let i = 0; i < sympCount; i++) {
      targets.push({
        targetId: `TOK_${clearingId}_ALLIANCE_SYMPATHY_${i}`,
        kind: 'TOKEN',
        clearingId,
        tokenType: 'ALLIANCE_SYMPATHY',
      });
    }
  }

  return targets;
}

function targetToRemovedRecord(
  state: GameState,
  ownerPlayerId: PlayerId,
  target: LossTarget,
): RemovedPieceRecord {
  const ownerFaction = state.players[ownerPlayerId]!.faction;
  if (target.kind === 'BUILDING') {
    return {
      ownerPlayerId,
      ownerFaction,
      clearingId: target.clearingId,
      pieceKind: 'BUILDING',
      buildingType: target.buildingType as RemovedPieceRecord['buildingType'],
      slotIndex: target.slotIndex,
    };
  }
  if (target.kind === 'TOKEN') {
    return {
      ownerPlayerId,
      ownerFaction,
      clearingId: target.clearingId,
      pieceKind: 'TOKEN',
      tokenType: target.tokenType as TokenType,
    };
  }
  throw new Error(`Unsupported target kind for piece removal: ${target.kind}`);
}

function collectVagabondLossTargets(
  state: GameState,
  clearingId: ClearingId,
  allyPlayerId?: PlayerId,
): LossTarget[] {
  const vb = state.factions.vagabond;
  if (!vb) return [];
  const targets: LossTarget[] = [];

  for (const [itemId, itemState] of Object.entries(vb.items)) {
    if (itemState.zone === 'DAMAGED') continue;
    const def = state.zones.items[itemId];
    if (!def) continue;
    targets.push({
      targetId: `ITEM_${itemId}`,
      kind: 'ITEM',
      itemId,
      itemType: def.type,
      zone: itemState.zone,
    });
  }

  if (allyPlayerId) {
    const allyFaction = state.players[allyPlayerId]?.faction;
    if (allyFaction) {
      const allyCount = state.board.clearings[clearingId].warriors[allyFaction] ?? 0;
      for (let i = 0; i < allyCount; i++) {
        targets.push({
          targetId: `ALLY_${allyPlayerId}_${i}`,
          kind: 'ALLY_WARRIOR',
          allyPlayerId,
          clearingId,
        });
      }
    }
  }

  return targets;
}

function finalizeApplyHits(
  state: GameState,
  frame: Extract<Frame, { kind: 'APPLY_HITS' }>,
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  state.execStack.pop();

  if (frame.applyImmediately) {
    const triggers: PendingTrigger[] = [];
    if (frame.collectedRemovals.length > 0) {
      const res = removePiecesBatch(
        state,
        frame.clearingId,
        frame.cause,
        frame.collectedRemovals,
        frame.opponentPlayerId,
        registry,
        events,
      );
      triggers.push(...res.triggers);
    }
    if (frame.collectedDamagedItems.length > 0 && state.factions.vagabond) {
      for (const itemId of frame.collectedDamagedItems) {
        const item = state.factions.vagabond.items[itemId];
        if (item) item.zone = 'DAMAGED';
      }
      events.push({
        seq: state.meta.seq,
        type: 'VAGABOND_ITEMS_DAMAGED',
        revealsHiddenInfo: false,
        playerId: frame.targetPlayerId,
        itemIds: [...frame.collectedDamagedItems],
      });
    }
    pushTriggers(state, triggers);
    return;
  }

  const battle = findBattleFrameBelowTop(state);
  if (!battle) {
    throw new Error('APPLY_HITS(applyImmediately: false) missing parent ACTION_BATTLE frame');
  }

  if (frame.role === 'DEFENDER') {
    battle.ctx.pendingDefenderRemovals = frame.collectedRemovals;
    battle.ctx.pendingDefenderDamagedItems = frame.collectedDamagedItems;
  } else if (frame.role === 'ATTACKER') {
    battle.ctx.pendingAttackerRemovals = frame.collectedRemovals;
    battle.ctx.pendingAttackerDamagedItems = frame.collectedDamagedItems;
  }
}

const PHASE_START_CARD_KINDS: Record<
  'BIRDSONG' | 'DAYLIGHT' | 'EVENING',
  readonly ('BETTER_BURROW_BANK' | 'ROYAL_CLAIM' | 'STAND_AND_DELIVER' | 'COMMAND_WARREN' | 'COBBLER')[]
> = {
  BIRDSONG: ['BETTER_BURROW_BANK', 'ROYAL_CLAIM', 'STAND_AND_DELIVER'],
  DAYLIGHT: ['COMMAND_WARREN'],
  EVENING: ['COBBLER'],
};

function getLegalGenericMoves(
  state: GameState,
  playerId: PlayerId,
  registry: HookRegistry,
): AllowedMoveSpec[] {
  const player = state.players[playerId]!;
  if (player.faction === 'VAGABOND') {
    const loc = state.board.vagabondLocation;
    if (!loc || !isClearingId(loc)) return [];
    return AUTUMN_MAP.clearings[loc].paths.map((to) => ({
      from: loc,
      to,
      minCount: 1,
      maxCount: 1,
    }));
  }
  const moves: AllowedMoveSpec[] = [];
  for (const from of ALL_CLEARING_IDS) {
    const count = state.board.clearings[from].warriors[player.faction] ?? 0;
    if (count <= 0) continue;
    const ruleFrom = calculateRule(state, from, registry).rulerId === playerId;
    for (const to of AUTUMN_MAP.clearings[from].paths) {
      const ruleTo = calculateRule(state, to, registry).rulerId === playerId;
      if (ruleFrom || ruleTo) {
        moves.push({ from, to, minCount: 1, maxCount: count });
      }
    }
  }
  return moves;
}

function getBattleableClearingsGeneric(state: GameState, playerId: PlayerId): ClearingId[] {
  const player = state.players[playerId]!;
  if (player.faction === 'VAGABOND') {
    const loc = state.board.vagabondLocation;
    if (!loc || !isClearingId(loc)) return [];
    return getClearingEnemiesForPlayer(state, loc, playerId).length > 0 ? [loc] : [];
  }
  const res: ClearingId[] = [];
  for (const cId of ALL_CLEARING_IDS) {
    if ((state.board.clearings[cId].warriors[player.faction] ?? 0) <= 0) continue;
    if (getClearingEnemiesForPlayer(state, cId, playerId).length > 0) res.push(cId);
  }
  return res;
}

function canUsePhaseStartCardKind(
  state: GameState,
  playerId: PlayerId,
  kind: 'BETTER_BURROW_BANK' | 'ROYAL_CLAIM' | 'STAND_AND_DELIVER' | 'COMMAND_WARREN' | 'COBBLER',
  registry: HookRegistry,
): boolean {
  const player = state.players[playerId]!;
  const prefix =
    kind === 'BETTER_BURROW_BANK'
      ? 'better_burrow_bank_'
      : kind === 'ROYAL_CLAIM'
        ? 'royal_claim_'
        : kind === 'STAND_AND_DELIVER'
          ? 'stand_and_deliver_'
          : kind === 'COMMAND_WARREN'
            ? 'command_warren_'
            : 'cobbler_';
  if (!player.craftedCards.some((c) => c.startsWith(prefix))) return false;

  if (kind === 'STAND_AND_DELIVER') {
    return Object.values(state.players).some((p) => p.id !== playerId && p.hand.length > 0);
  }
  if (kind === 'COBBLER') {
    return getLegalGenericMoves(state, playerId, registry).length > 0;
  }
  if (kind === 'COMMAND_WARREN') {
    return getBattleableClearingsGeneric(state, playerId).length > 0;
  }
  return true;
}

function stepTopFrame(
  state: GameState,
  registry: HookRegistry,
  events: DomainEvent[],
): 'CONTINUE' | 'WAIT_INPUT' | 'DONE' {
  if (state.winner) return 'DONE';
  const top = state.execStack[state.execStack.length - 1];
  if (!top) return 'DONE';

  switch (top.kind) {
    case 'SETUP_MARQUISE':
    case 'SETUP_EYRIE':
    case 'SETUP_ALLIANCE':
    case 'SETUP_VAGABOND':
      return stepSetupFrame(state, top, registry, events);

    case 'MARQUISE_BIRDSONG':
    case 'MARQUISE_DAYLIGHT':
    case 'MARQUISE_MARCH':
    case 'MARQUISE_RECRUIT':
    case 'MARQUISE_BUILD':
    case 'MARQUISE_OVERWORK':
    case 'MARQUISE_BATTLE_SELECT':
    case 'MARQUISE_EVENING':
      return stepMarquiseFrame(state, top, registry, events);

    case 'EYRIE_BIRDSONG':
    case 'EYRIE_DAYLIGHT':
    case 'EYRIE_DECREE_STEP':
    case 'EYRIE_TURMOIL':
    case 'EYRIE_EVENING':
      return stepEyrieFrame(state, top, registry, events);

    case 'WA_BIRDSONG':
    case 'WA_DAYLIGHT':
    case 'WA_EVENING':
      return stepAllianceFrame(state, top, registry, events);

    case 'VAGABOND_BIRDSONG':
    case 'VAGABOND_DAYLIGHT':
    case 'VAGABOND_MOVE_FLOW':
    case 'VAGABOND_BATTLE_FLOW':
    case 'VAGABOND_AID_FLOW':
    case 'VAGABOND_QUEST_FLOW':
    case 'VAGABOND_STRIKE_FLOW':
    case 'VAGABOND_REPAIR_FLOW':
    case 'VAGABOND_SPECIAL_FLOW':
    case 'VAGABOND_COALITION_FLOW':
    case 'VAGABOND_EVENING':
    case 'VAGABOND_SATCHEL_DISCARD':
      return stepVagabondFrame(state, top, registry, events);

    case 'TURN_LOOP': {
      const activePlayerId = state.turn.order[state.turn.activePlayerIndex]!;
      if (state.turn.phase === 'SETUP') {
        events.push({
          seq: state.meta.seq,
          type: 'TURN_STARTED',
          revealsHiddenInfo: false,
          playerId: activePlayerId,
          roundNumber: state.turn.roundNumber,
        });
      }
      state.execStack.push({ kind: 'TURN_ADVANCE' });
      state.execStack.push({ kind: 'PHASE_DRIVER', phase: 'EVENING', stage: 'START' });
      state.execStack.push({ kind: 'PHASE_DRIVER', phase: 'DAYLIGHT', stage: 'START' });
      state.execStack.push({ kind: 'PHASE_DRIVER', phase: 'BIRDSONG', stage: 'START' });
      return 'CONTINUE';
    }

    case 'TURN_ADVANCE': {
      state.turn.flags = {
        usedCraftLocations: [],
        usedPersistentCards: [],
        marquiseActionsRemaining: 3,
        marquiseRecruitedThisTurn: false,
        eyrieBirdAddedToDecreeThisTurn: false,
        vagabondAidsThisTurn: {},
      };
      if (state.factions.eyrie) {
        state.factions.eyrie.resolvedDecreeEntryIds = [];
      }
      state.turn.activePlayerIndex =
        (state.turn.activePlayerIndex + 1) % state.turn.order.length;
      if (state.turn.activePlayerIndex === 0) {
        state.turn.roundNumber += 1;
      }
      const nextPlayerId = state.turn.order[state.turn.activePlayerIndex]!;
      events.push({
        seq: state.meta.seq,
        type: 'TURN_STARTED',
        revealsHiddenInfo: false,
        playerId: nextPlayerId,
        roundNumber: state.turn.roundNumber,
      });
      state.execStack.pop();
      return 'CONTINUE';
    }

    case 'PHASE_DRIVER': {
      const activePlayerId = state.turn.order[state.turn.activePlayerIndex]!;
      const activePlayer = state.players[activePlayerId]!;

      if (top.stage === 'START') {
        state.turn.phase = top.phase;
        events.push({
          seq: state.meta.seq,
          type: 'PHASE_CHANGED',
          revealsHiddenInfo: false,
          playerId: activePlayerId,
          phase: top.phase,
        });
        if (top.phase === 'BIRDSONG') {
          if (checkDominanceVictory(state, activePlayerId, registry, events)) {
            return 'DONE';
          }
        }
        top.stage = 'BODY';
        state.execStack.push({
          kind: 'PHASE_START_CARDS',
          playerId: activePlayerId,
          phase: top.phase,
          cardIndex: 0,
        });
        return 'CONTINUE';
      }

      if (top.stage === 'BODY') {
        top.stage = 'END';
        if (activePlayer.faction === 'MARQUISE') {
          if (top.phase === 'BIRDSONG') {
            state.execStack.push({
              kind: 'MARQUISE_BIRDSONG',
              playerId: activePlayerId,
              remainingSawmillClearings: getMarquiseSawmillClearings(state),
            });
          } else if (top.phase === 'DAYLIGHT') {
            state.execStack.push({
              kind: 'MARQUISE_DAYLIGHT',
              playerId: activePlayerId,
              stage: 'CRAFT',
            });
          } else {
            state.execStack.push({ kind: 'MARQUISE_EVENING', playerId: activePlayerId });
          }
        } else if (activePlayer.faction === 'EYRIE') {
          if (top.phase === 'BIRDSONG') {
            state.execStack.push({
              kind: 'EYRIE_BIRDSONG',
              playerId: activePlayerId,
              stage: 'EMPTY_DRAW',
            });
          } else if (top.phase === 'DAYLIGHT') {
            state.execStack.push({
              kind: 'EYRIE_DAYLIGHT',
              playerId: activePlayerId,
              stage: 'CRAFT',
              columnIndex: 0,
            });
          } else {
            state.execStack.push({ kind: 'EYRIE_EVENING', playerId: activePlayerId });
          }
        } else if (activePlayer.faction === 'ALLIANCE') {
          if (top.phase === 'BIRDSONG') {
            state.execStack.push({
              kind: 'WA_BIRDSONG',
              playerId: activePlayerId,
              stage: 'REVOLT',
            });
          } else if (top.phase === 'DAYLIGHT') {
            state.execStack.push({
              kind: 'WA_DAYLIGHT',
              playerId: activePlayerId,
              stage: 'HUB',
            });
          } else {
            state.execStack.push({
              kind: 'WA_EVENING',
              playerId: activePlayerId,
              opsRemaining: state.factions.alliance?.officers ?? 0,
              stage: 'HUB',
            });
          }
        } else if (activePlayer.faction === 'VAGABOND') {
          if (top.phase === 'BIRDSONG') {
            state.execStack.push({
              kind: 'VAGABOND_BIRDSONG',
              playerId: activePlayerId,
              stage: 'REFRESH',
              refreshRemaining: 3 + 2 * countUndamagedTrackItems(state, 'TEA'),
            });
          } else if (top.phase === 'DAYLIGHT') {
            state.execStack.push({
              kind: 'VAGABOND_DAYLIGHT',
              playerId: activePlayerId,
            });
          } else {
            state.execStack.push({
              kind: 'VAGABOND_EVENING',
              playerId: activePlayerId,
            });
          }
        }
        return 'CONTINUE';
      }

      // stage === 'END'
      state.execStack.pop();
      if (top.phase === 'EVENING') {
        state.execStack.push({
          kind: 'DISCARD_TO_HAND_LIMIT',
          playerId: activePlayerId,
          limit: 5,
        });
      }
      return 'CONTINUE';
    }

    case 'PHASE_START_CARDS': {
      const list = PHASE_START_CARD_KINDS[top.phase];
      while (top.cardIndex < list.length) {
        const cardKind = list[top.cardIndex]!;
        if (canUsePhaseStartCardKind(state, top.playerId, cardKind, registry)) {
          state.pendingDecision = {
            kind: 'CHOOSE_OPTION',
            playerId: top.playerId,
            reason: 'PHASE_START_CARD',
            options: [
              { id: `USE:${cardKind}`, label: `Use ${cardKind}` },
              { id: 'PASS', label: `Skip ${cardKind}` },
            ],
            context: { phase: top.phase, cardKind },
          };
          return 'WAIT_INPUT';
        }
        top.cardIndex += 1;
      }
      state.execStack.pop();
      return 'CONTINUE';
    }

    case 'DISCARD_TO_HAND_LIMIT': {
      const player = state.players[top.playerId]!;
      const excess = player.hand.length - top.limit;
      if (excess <= 0) {
        state.execStack.pop();
        return 'CONTINUE';
      }
      state.pendingDecision = {
        kind: 'CHOOSE_CARDS',
        playerId: top.playerId,
        reason: 'DISCARD_TO_HAND_LIMIT',
        pool: [...player.hand],
        min: excess,
        max: excess,
      };
      return 'WAIT_INPUT';
    }

    case 'PERSISTENT_CARD_ACTION': {
      const player = state.players[top.playerId]!;
      if (top.cardKind === 'ROYAL_CLAIM') {
        const cardId = player.craftedCards.find((c) => c.startsWith('royal_claim_'));
        if (cardId) {
          discardCard(state, top.playerId, cardId, 'CRAFTED', registry, events);
          let ruled = 0;
          for (const cId of ALL_CLEARING_IDS) {
            if (calculateRule(state, cId, registry).rulerId === top.playerId) ruled += 1;
          }
          scoreVp(state, top.playerId, ruled, 'ROYAL_CLAIM', events);
        }
        state.execStack.pop();
        return 'CONTINUE';
      }

      if (top.cardKind === 'TAX_COLLECTOR') {
        const clearings = ALL_CLEARING_IDS.filter(
          (cId) => (state.board.clearings[cId].warriors[player.faction] ?? 0) > 0,
        );
        if (clearings.length === 0) {
          state.execStack.pop();
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_LOCATION',
          playerId: top.playerId,
          reason: 'TAX_COLLECTOR_CLEARING',
          locationIds: clearings,
        };
        return 'WAIT_INPUT';
      }

      if (top.cardKind === 'CODEBREAKERS') {
        const targets = Object.values(state.players).filter(
          (p) => p.id !== top.playerId && p.hand.length > 0,
        );
        if (targets.length === 0) {
          state.execStack.pop();
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: top.playerId,
          reason: 'CODEBREAKERS_TARGET',
          options: targets.map((t) => ({ id: t.id, label: `View ${t.faction}'s hand` })),
        };
        return 'WAIT_INPUT';
      }

      if (top.cardKind === 'BETTER_BURROW_BANK') {
        const others = Object.values(state.players).filter((p) => p.id !== top.playerId);
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: top.playerId,
          reason: 'BETTER_BURROW_BANK_TARGET',
          options: others.map((t) => ({ id: t.id, label: `Both draw 1 (${t.faction})` })),
        };
        return 'WAIT_INPUT';
      }

      if (top.cardKind === 'STAND_AND_DELIVER') {
        const targets = Object.values(state.players).filter(
          (p) => p.id !== top.playerId && p.hand.length > 0,
        );
        if (targets.length === 0) {
          state.execStack.pop();
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: top.playerId,
          reason: 'STAND_AND_DELIVER_TARGET',
          options: targets.map((t) => ({
            id: t.id,
            label: `Steal 1 card from ${t.faction} (they gain 1 VP)`,
          })),
        };
        return 'WAIT_INPUT';
      }

      if (top.cardKind === 'COBBLER') {
        const moves = getLegalGenericMoves(state, top.playerId, registry);
        if (moves.length === 0) {
          state.execStack.pop();
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_MOVE',
          playerId: top.playerId,
          reason: 'COBBLER_MOVE',
          allowedMoves: moves,
        };
        return 'WAIT_INPUT';
      }

      // COMMAND_WARREN
      if (!top.clearingId) {
        const clearings = getBattleableClearingsGeneric(state, top.playerId);
        if (clearings.length === 0) {
          state.execStack.pop();
          return 'CONTINUE';
        }
        if (clearings.length === 1) {
          top.clearingId = clearings[0]!;
        } else {
          state.pendingDecision = {
            kind: 'CHOOSE_LOCATION',
            playerId: top.playerId,
            reason: 'COMMAND_WARREN_BATTLE',
            locationIds: clearings,
          };
          return 'WAIT_INPUT';
        }
      }
      const enemies = getClearingEnemiesForPlayer(state, top.clearingId, top.playerId);
      if (enemies.length === 1) {
        const ctx: BattleContext = {
          battleId: `battle_${state.meta.seq}`,
          clearingId: top.clearingId,
          attackerPlayerId: top.playerId,
          defenderPlayerId: enemies[0]!,
          step: 'AMBUSH_DEFENDER',
          attackerRolledHits: 0,
          defenderRolledHits: 0,
          attackerExtraHits: 0,
          defenderExtraHits: 0,
          attackerMitigatedRolledHits: false,
          defenderMitigatedRolledHits: false,
          extraHitsStepIndex: 0,
          mitigationStepIndex: 0,
          enemyBuildingsAndTokensRemovedByAttacker: 0,
          enemyBuildingsAndTokensRemovedByDefender: 0,
          hostilePiecesRemovedByVagabond: 0,
        };
        state.execStack.pop();
        state.execStack.push({ kind: 'ACTION_BATTLE', ctx });
        return 'CONTINUE';
      }
      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: top.playerId,
        reason: 'COMMAND_WARREN_BATTLE',
        options: enemies.map((eId) => ({
          id: eId,
          label: `Battle ${state.players[eId]!.faction}`,
        })),
      };
      return 'WAIT_INPUT';
    }

    case 'TAKE_DOMINANCE_FLOW': {
      const player = state.players[top.playerId]!;
      if (!top.dominanceCardId) {
        const options = state.zones.availableDominance
          .filter((domId) => {
            const domSuit = getCardDef(domId).suit;
            return player.hand.some((c) => cardMatchesSuit(getCardDef(c).suit, domSuit));
          })
          .map((domId) => ({ id: domId, label: `Take ${getCardDef(domId).name}` }));
        if (options.length === 0) {
          state.execStack.pop();
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: top.playerId,
          reason: 'TAKE_DOMINANCE_CARD',
          options,
        };
        return 'WAIT_INPUT';
      }

      const domSuit = getCardDef(top.dominanceCardId).suit;
      const validPay = player.hand.filter((c) => cardMatchesSuit(getCardDef(c).suit, domSuit));
      state.pendingDecision = {
        kind: 'CHOOSE_CARDS',
        playerId: top.playerId,
        reason: 'TAKE_DOMINANCE_PAY_CARD',
        pool: validPay,
        min: 1,
        max: 1,
      };
      return 'WAIT_INPUT';
    }

    case 'ACTION_MOVE': {
      const player = state.players[top.playerId];
      if (!player) throw new EngineValidationError(`Unknown player ${top.playerId}`);

      const moveRules = registry.getMoveRules(state, top.playerId, top.from, top.to);

      if (player.faction === 'VAGABOND') {
        if (!areLocationsAdjacentForVagabond(top.from, top.to)) {
          throw new EngineValidationError(`Locations ${top.from} and ${top.to} are not adjacent`);
        }
        if (isForestIdOrClearing(top.to) === 'FOREST' && !moveRules.canEnterForest) {
          throw new EngineValidationError('Cannot enter forest');
        }
        if (top.allyPlayerId && top.allyCount && top.allyCount > 0) {
          if (!isClearingId(top.from) || !isClearingId(top.to)) {
            throw new EngineValidationError('Allied warriors cannot enter forests');
          }
          const ruleFrom = calculateRule(state, top.from, registry).rulerId;
          const ruleTo = calculateRule(state, top.to, registry).rulerId;
          if (ruleFrom !== top.allyPlayerId && ruleTo !== top.allyPlayerId) {
            throw new EngineValidationError('Ally must rule origin or destination clearing');
          }
        }
      } else {
        if (!isClearingId(top.from) || !isClearingId(top.to)) {
          throw new EngineValidationError('Only Vagabond can move to/from forests');
        }
        if (!areClearingsConnectedByPath(top.from, top.to)) {
          throw new EngineValidationError(`No path between ${top.from} and ${top.to}`);
        }
        if (!moveRules.ignoresRule) {
          const ruleFrom = calculateRule(state, top.from, registry).rulerId;
          const ruleTo = calculateRule(state, top.to, registry).rulerId;
          if (ruleFrom !== top.playerId && ruleTo !== top.playerId) {
            throw new EngineValidationError(
              `Player ${top.playerId} must rule ${top.from} or ${top.to} to move`,
            );
          }
        }
      }

      const triggers = executeMovePieces(
        state,
        top.playerId,
        top.from,
        top.to,
        top.count,
        top.allyPlayerId,
        top.allyCount,
        registry,
        events,
      );
      state.execStack.pop();
      pushTriggers(state, triggers);
      return 'CONTINUE';
    }

    case 'APPLY_HITS': {
      const targetPlayer = state.players[top.targetPlayerId];
      if (!targetPlayer) throw new Error(`Unknown player ${top.targetPlayerId}`);

      if (targetPlayer.faction === 'VAGABOND') {
        const targets = collectVagabondLossTargets(state, top.clearingId, top.allyPlayerId);
        if (targets.length === 0 || top.hitsRemaining <= 0) {
          finalizeApplyHits(state, top, registry, events);
          return 'CONTINUE';
        }
        if (top.hitsRemaining >= targets.length) {
          for (const t of targets) {
            if (t.kind === 'ITEM') {
              top.collectedDamagedItems.push(t.itemId);
            } else if (t.kind === 'ALLY_WARRIOR') {
              const allyFaction = state.players[t.allyPlayerId]!.faction;
              top.collectedRemovals.push({
                ownerPlayerId: t.allyPlayerId,
                ownerFaction: allyFaction,
                clearingId: t.clearingId,
                pieceKind: 'WARRIOR',
              });
            }
          }
          finalizeApplyHits(state, top, registry, events);
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'ASSIGN_LOSSES',
          playerId: top.targetPlayerId,
          reason: top.cause === 'AMBUSH' ? 'ASSIGN_AMBUSH_LOSSES' : 'ASSIGN_BATTLE_LOSSES',
          hitsRemaining: top.hitsRemaining,
          targets,
        };
        return 'WAIT_INPUT';
      }

      // Warrior faction: mandatory warriors first
      const clearing = state.board.clearings[top.clearingId];
      const warriorsPresent = clearing.warriors[targetPlayer.faction] ?? 0;
      const warriorHits = Math.min(warriorsPresent, top.hitsRemaining);
      for (let i = 0; i < warriorHits; i++) {
        top.collectedRemovals.push({
          ownerPlayerId: top.targetPlayerId,
          ownerFaction: targetPlayer.faction,
          clearingId: top.clearingId,
          pieceKind: 'WARRIOR',
        });
      }
      top.hitsRemaining -= warriorHits;

      if (top.hitsRemaining <= 0) {
        finalizeApplyHits(state, top, registry, events);
        return 'CONTINUE';
      }

      const cardboardTargets = collectLossTargetsForWarriorFaction(
        state,
        top.targetPlayerId,
        top.clearingId,
      );
      if (cardboardTargets.length === 0) {
        finalizeApplyHits(state, top, registry, events);
        return 'CONTINUE';
      }
      if (top.hitsRemaining >= cardboardTargets.length) {
        for (const t of cardboardTargets) {
          top.collectedRemovals.push(targetToRemovedRecord(state, top.targetPlayerId, t));
        }
        finalizeApplyHits(state, top, registry, events);
        return 'CONTINUE';
      }

      state.pendingDecision = {
        kind: 'ASSIGN_LOSSES',
        playerId: top.targetPlayerId,
        reason: top.cause === 'AMBUSH' ? 'ASSIGN_AMBUSH_LOSSES' : 'ASSIGN_BATTLE_LOSSES',
        hitsRemaining: top.hitsRemaining,
        targets: cardboardTargets,
      };
      return 'WAIT_INPUT';
    }

    case 'ACTION_BATTLE': {
      return stepBattleFrame(state, top.ctx, registry, events);
    }

    case 'ORDER_TRIGGERS': {
      state.pendingDecision = {
        kind: 'ORDER_TRIGGERS',
        playerId: top.playerId,
        reason: 'ORDER_TRIGGERS',
        triggers: top.triggers.map((t) => ({
          triggerId: t.triggerId,
          kind: t.kind,
          description:
            t.kind === 'OUTRAGE'
              ? `Outrage (${t.clearingId})`
              : t.kind === 'FIELD_HOSPITALS'
                ? `Field Hospitals (${t.clearingId})`
                : `Base Loss (${t.baseSuit})`,
          clearingId: t.kind !== 'WA_BASE_LOSS' ? t.clearingId : undefined,
        })),
      };
      return 'WAIT_INPUT';
    }

    case 'TRIGGER_OUTRAGE': {
      const infractor = state.players[top.infractorPlayerId];
      const alliance = state.players[top.alliancePlayerId];
      if (!infractor || !alliance) {
        state.execStack.pop();
        return 'CONTINUE';
      }
      const clearingSuit = AUTUMN_MAP.clearings[top.clearingId].suit;
      const validCards = infractor.hand.filter((cId) =>
        cardMatchesSuit(getCardDef(cId).suit, clearingSuit),
      );

      if (validCards.length === 0) {
        events.push({
          seq: state.meta.seq,
          type: 'HAND_REVEALED',
          revealsHiddenInfo: true,
          ownerId: infractor.id,
          viewerTargetId: alliance.id,
          cardIds: [...infractor.hand],
        });
        drawCards(state, alliance.id, 1, 'SUPPORTERS', registry, events);
        state.execStack.pop();
        return 'CONTINUE';
      }

      state.pendingDecision = {
        kind: 'CHOOSE_CARDS',
        playerId: infractor.id,
        reason: 'OUTRAGE_PAY_CARD',
        pool: validCards,
        min: 1,
        max: 1,
        context: { clearingId: top.clearingId, suit: clearingSuit },
      };
      return 'WAIT_INPUT';
    }

    case 'TRIGGER_FIELD_HOSPITALS': {
      const keepClearingId = findKeepClearingId(state);
      const marquise = state.players[top.marquisePlayerId];
      if (!keepClearingId || !marquise) {
        state.execStack.pop();
        return 'CONTINUE';
      }
      const clearingSuit = AUTUMN_MAP.clearings[top.clearingId].suit;
      const validCards = marquise.hand.filter((cId) =>
        cardMatchesSuit(getCardDef(cId).suit, clearingSuit),
      );
      if (validCards.length === 0) {
        state.execStack.pop();
        return 'CONTINUE';
      }

      const options: OptionItem[] = [
        ...validCards.map((cId) => ({
          id: `CARD:${cId}`,
          label: `Spend ${getCardDef(cId).name} to restore ${top.warriorCount} warrior(s)`,
        })),
        { id: 'PASS', label: 'Decline Field Hospitals' },
      ];

      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: marquise.id,
        reason: 'FIELD_HOSPITALS',
        options,
        context: {
          clearingId: top.clearingId,
          keepClearingId,
          warriorCount: top.warriorCount,
        },
      };
      return 'WAIT_INPUT';
    }

    case 'TRIGGER_WA_BASE_LOSS': {
      const wa = state.factions.alliance;
      if (!wa) {
        state.execStack.pop();
        return 'CONTINUE';
      }

      if (top.stage === 'APPLY_PENALTY') {
        const toDiscard = wa.supporters.filter((cId) => {
          const suit = getCardDef(cId).suit;
          return suit === top.baseSuit || suit === 'BIRD';
        });
        for (const cId of toDiscard) {
          discardCard(state, top.alliancePlayerId, cId, 'SUPPORTERS', registry, events);
        }

        const officersReturned = Math.ceil(wa.officers / 2);
        wa.officers -= officersReturned;
        wa.warriorSupply += officersReturned;

        events.push({
          seq: state.meta.seq,
          type: 'WA_BASE_LOST',
          revealsHiddenInfo: false,
          alliancePlayerId: top.alliancePlayerId,
          baseSuit: top.baseSuit,
          discardedSupportersCount: toDiscard.length,
          officersReturned,
        });

        const basesLeft = countAllianceBasesOnMap(state);
        if (basesLeft === 0 && wa.supporters.length > 5) {
          top.stage = 'DISCARD_EXCESS';
          state.pendingDecision = {
            kind: 'CHOOSE_CARDS',
            playerId: top.alliancePlayerId,
            reason: 'WA_BASE_LOSS_DISCARD_SUPPORTERS',
            pool: [...wa.supporters],
            min: wa.supporters.length - 5,
            max: wa.supporters.length - 5,
          };
          return 'WAIT_INPUT';
        }
      }

      state.execStack.pop();
      return 'CONTINUE';
    }
  }
}

function isForestIdOrClearing(loc: string): 'CLEARING' | 'FOREST' {
  return loc.startsWith('F') ? 'FOREST' : 'CLEARING';
}

function stepBattleFrame(
  state: GameState,
  ctx: BattleContext,
  registry: HookRegistry,
  events: DomainEvent[],
): 'CONTINUE' | 'WAIT_INPUT' | 'DONE' {
  const params = registry.getBattleParams(state, ctx);

  switch (ctx.step) {
    case 'AMBUSH_DEFENDER': {
      events.push({
        seq: state.meta.seq,
        type: 'BATTLE_STARTED',
        revealsHiddenInfo: false,
        battleId: ctx.battleId,
        clearingId: ctx.clearingId,
        attackerPlayerId: ctx.attackerPlayerId,
        defenderPlayerId: ctx.defenderPlayerId,
      });

      if (params.skipAmbush) {
        ctx.step = 'ROLL_DICE';
        return 'CONTINUE';
      }

      const ambushes = findMatchingAmbushCards(state, ctx.defenderPlayerId, ctx.clearingId);
      if (ambushes.length === 0) {
        ctx.step = 'ROLL_DICE';
        return 'CONTINUE';
      }

      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: ctx.defenderPlayerId,
        reason: 'AMBUSH_DEFENDER',
        options: [
          ...ambushes.map((cId) => ({
            id: `CARD:${cId}`,
            label: `Play ${getCardDef(cId).name}`,
          })),
          { id: 'PASS', label: 'Do not play Ambush' },
        ],
        context: { battleId: ctx.battleId, clearingId: ctx.clearingId },
      };
      return 'WAIT_INPUT';
    }

    case 'AMBUSH_COUNTER': {
      const counterAmbushes = findMatchingAmbushCards(
        state,
        ctx.attackerPlayerId,
        ctx.clearingId,
      );
      if (counterAmbushes.length === 0) {
        if (ctx.ambushCardId) {
          discardCard(state, ctx.defenderPlayerId, ctx.ambushCardId, 'HAND', registry, events);
        }
        ctx.step = 'ROLL_DICE';
        state.execStack.push({
          kind: 'APPLY_HITS',
          role: 'SINGLE',
          targetPlayerId: ctx.attackerPlayerId,
          opponentPlayerId: ctx.defenderPlayerId,
          clearingId: ctx.clearingId,
          hitsRemaining: 2,
          cause: 'AMBUSH',
          allyPlayerId: ctx.allyPlayerId,
          applyImmediately: true,
          collectedRemovals: [],
          collectedDamagedItems: [],
        });
        return 'CONTINUE';
      }

      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: ctx.attackerPlayerId,
        reason: 'AMBUSH_COUNTER',
        options: [
          ...counterAmbushes.map((cId) => ({
            id: `CARD:${cId}`,
            label: `Counter with ${getCardDef(cId).name}`,
          })),
          { id: 'PASS', label: 'Take 2 Ambush hits' },
        ],
        context: { battleId: ctx.battleId, clearingId: ctx.clearingId },
      };
      return 'WAIT_INPUT';
    }

    case 'ROLL_DICE': {
      const attacker = state.players[ctx.attackerPlayerId]!;
      if (attacker.faction !== 'VAGABOND') {
        const atkWarriors = state.board.clearings[ctx.clearingId].warriors[attacker.faction] ?? 0;
        if (atkWarriors <= 0) {
          ctx.step = 'SCORE_AND_CLEANUP';
          return 'CONTINUE';
        }
      }

      const [dice, nextRng] = rollBattleDice(state.rng);
      state.rng = nextRng;
      ctx.rolledDice = dice;
      const high = Math.max(dice[0], dice[1]);
      const low = Math.min(dice[0], dice[1]);

      ctx.attackerRolledHits = params.swapDiceToDefender ? low : high;
      ctx.defenderRolledHits = params.swapDiceToDefender ? high : low;

      events.push({
        seq: state.meta.seq,
        type: 'DICE_ROLLED',
        revealsHiddenInfo: true,
        battleId: ctx.battleId,
        dice,
        attackerRolledHits: ctx.attackerRolledHits,
        defenderRolledHits: ctx.defenderRolledHits,
      });

      ctx.step = 'CAP_HITS';
      return 'CONTINUE';
    }

    case 'CAP_HITS': {
      ctx.attackerRolledHits = Math.min(ctx.attackerRolledHits, params.attackerDieCap);
      ctx.defenderRolledHits = Math.min(ctx.defenderRolledHits, params.defenderDieCap);
      ctx.step = 'EXTRA_HITS';
      ctx.extraHitsStepIndex = 0;
      return 'CONTINUE';
    }

    case 'EXTRA_HITS': {
      if (ctx.extraHitsStepIndex === 0) {
        const defPlayer = state.players[ctx.defenderPlayerId]!;
        const isDefenseless =
          defPlayer.faction === 'VAGABOND'
            ? countVagabondUndamagedItems(state, 'SWORD') === 0
            : (state.board.clearings[ctx.clearingId].warriors[defPlayer.faction] ?? 0) === 0;
        if (isDefenseless) {
          ctx.attackerExtraHits += 1;
        }

        if (params.attackerAutoExtraHits > 0) {
          ctx.attackerExtraHits += params.attackerAutoExtraHits;
          events.push({
            seq: state.meta.seq,
            type: 'BATTLE_MODIFIER_USED',
            revealsHiddenInfo: false,
            battleId: ctx.battleId,
            playerId: ctx.attackerPlayerId,
            cardName: 'COMMANDER',
            extraHits: params.attackerAutoExtraHits,
          });
        }
        ctx.defenderExtraHits += params.defenderAutoExtraHits;

        ctx.extraHitsStepIndex = 1;
        if (registry.hasBattleModifier(state, ctx, 'ATTACKER', 'CARD_BRUTAL_TACTICS')) {
          state.pendingDecision = {
            kind: 'CHOOSE_OPTION',
            playerId: ctx.attackerPlayerId,
            reason: 'BRUTAL_TACTICS',
            options: [
              { id: 'USE', label: 'Use Brutal Tactics (+1 hit, defender +1 VP)' },
              { id: 'PASS', label: 'Do not use Brutal Tactics' },
            ],
          };
          return 'WAIT_INPUT';
        }
        return 'CONTINUE';
      }

      if (ctx.extraHitsStepIndex === 1) {
        ctx.extraHitsStepIndex = 2;
        if (registry.hasBattleModifier(state, ctx, 'DEFENDER', 'CARD_SAPPERS')) {
          state.pendingDecision = {
            kind: 'CHOOSE_OPTION',
            playerId: ctx.defenderPlayerId,
            reason: 'SAPPERS',
            options: [
              { id: 'USE', label: 'Discard Sappers (+1 extra hit)' },
              { id: 'PASS', label: 'Keep Sappers' },
            ],
          };
          return 'WAIT_INPUT';
        }
        return 'CONTINUE';
      }

      ctx.step = 'MITIGATION';
      ctx.mitigationStepIndex = 0;
      return 'CONTINUE';
    }

    case 'MITIGATION': {
      if (ctx.mitigationStepIndex === 0) {
        ctx.mitigationStepIndex = 1;
        if (
          ctx.defenderRolledHits > 0 &&
          registry.hasBattleMitigation(state, ctx, 'ATTACKER', 'CARD_ARMORERS')
        ) {
          state.pendingDecision = {
            kind: 'CHOOSE_OPTION',
            playerId: ctx.attackerPlayerId,
            reason: 'ARMORERS_ATTACKER',
            options: [
              { id: 'USE', label: 'Discard Armorers (ignore all rolled hits)' },
              { id: 'PASS', label: 'Keep Armorers' },
            ],
          };
          return 'WAIT_INPUT';
        }
        return 'CONTINUE';
      }

      if (ctx.mitigationStepIndex === 1) {
        ctx.mitigationStepIndex = 2;
        if (
          ctx.attackerRolledHits > 0 &&
          registry.hasBattleMitigation(state, ctx, 'DEFENDER', 'CARD_ARMORERS')
        ) {
          state.pendingDecision = {
            kind: 'CHOOSE_OPTION',
            playerId: ctx.defenderPlayerId,
            reason: 'ARMORERS_DEFENDER',
            options: [
              { id: 'USE', label: 'Discard Armorers (ignore all rolled hits)' },
              { id: 'PASS', label: 'Keep Armorers' },
            ],
          };
          return 'WAIT_INPUT';
        }
        return 'CONTINUE';
      }

      ctx.step = 'DEAL_HITS';
      return 'CONTINUE';
    }

    case 'DEAL_HITS': {
      const hitsToDefender =
        (ctx.defenderMitigatedRolledHits ? 0 : ctx.attackerRolledHits) + ctx.attackerExtraHits;
      const hitsToAttacker =
        (ctx.attackerMitigatedRolledHits ? 0 : ctx.defenderRolledHits) + ctx.defenderExtraHits;

      if (!ctx.defenderLossSelectionDone) {
        ctx.defenderLossSelectionDone = true;
        if (hitsToDefender > 0) {
          state.execStack.push({
            kind: 'APPLY_HITS',
            role: 'DEFENDER',
            targetPlayerId: ctx.defenderPlayerId,
            opponentPlayerId: ctx.attackerPlayerId,
            clearingId: ctx.clearingId,
            hitsRemaining: hitsToDefender,
            cause: 'BATTLE',
            applyImmediately: false,
            collectedRemovals: [],
            collectedDamagedItems: [],
          });
          return 'CONTINUE';
        }
      }

      if (!ctx.attackerLossSelectionDone) {
        ctx.attackerLossSelectionDone = true;
        if (hitsToAttacker > 0) {
          state.execStack.push({
            kind: 'APPLY_HITS',
            role: 'ATTACKER',
            targetPlayerId: ctx.attackerPlayerId,
            opponentPlayerId: ctx.defenderPlayerId,
            clearingId: ctx.clearingId,
            hitsRemaining: hitsToAttacker,
            cause: 'BATTLE',
            allyPlayerId: ctx.allyPlayerId,
            applyImmediately: false,
            collectedRemovals: [],
            collectedDamagedItems: [],
          });
          return 'CONTINUE';
        }
      }

      const triggers: PendingTrigger[] = [];
      const defRemovals = ctx.pendingDefenderRemovals ?? [];
      const atkRemovals = ctx.pendingAttackerRemovals ?? [];

      if (defRemovals.length > 0) {
        const res = removePiecesBatch(
          state,
          ctx.clearingId,
          'BATTLE',
          defRemovals,
          ctx.attackerPlayerId,
          registry,
          events,
        );
        triggers.push(...res.triggers);
        ctx.enemyBuildingsAndTokensRemovedByAttacker += defRemovals.filter(
          (r) => r.pieceKind === 'BUILDING' || r.pieceKind === 'TOKEN',
        ).length;
        ctx.hostilePiecesRemovedByVagabond += res.hostilePiecesRemovedByVagabond;
      }

      if (atkRemovals.length > 0) {
        const res = removePiecesBatch(
          state,
          ctx.clearingId,
          'BATTLE',
          atkRemovals,
          ctx.defenderPlayerId,
          registry,
          events,
        );
        triggers.push(...res.triggers);
        ctx.enemyBuildingsAndTokensRemovedByDefender += atkRemovals.filter(
          (r) =>
            r.ownerPlayerId === ctx.attackerPlayerId &&
            (r.pieceKind === 'BUILDING' || r.pieceKind === 'TOKEN'),
        ).length;
      }

      const atkDmgItems = ctx.pendingAttackerDamagedItems ?? [];
      const defDmgItems = ctx.pendingDefenderDamagedItems ?? [];

      if (atkDmgItems.length > 0 && state.factions.vagabond) {
        for (const itemId of atkDmgItems) {
          const item = state.factions.vagabond.items[itemId];
          if (item) item.zone = 'DAMAGED';
        }
        events.push({
          seq: state.meta.seq,
          type: 'VAGABOND_ITEMS_DAMAGED',
          revealsHiddenInfo: false,
          playerId: ctx.attackerPlayerId,
          itemIds: [...atkDmgItems],
        });
      }

      if (defDmgItems.length > 0 && state.factions.vagabond) {
        for (const itemId of defDmgItems) {
          const item = state.factions.vagabond.items[itemId];
          if (item) item.zone = 'DAMAGED';
        }
        events.push({
          seq: state.meta.seq,
          type: 'VAGABOND_ITEMS_DAMAGED',
          revealsHiddenInfo: false,
          playerId: ctx.defenderPlayerId,
          itemIds: [...defDmgItems],
        });
      }

      if (ctx.allyPlayerId && state.factions.vagabond) {
        const allyWarriorsLost = atkRemovals.filter(
          (r) => r.ownerPlayerId === ctx.allyPlayerId && r.pieceKind === 'WARRIOR',
        ).length;
        if (allyWarriorsLost > atkDmgItems.length) {
          const prevRel = state.factions.vagabond.relationships[ctx.allyPlayerId] ?? 'ALLIED';
          if (prevRel !== 'HOSTILE') {
            state.factions.vagabond.relationships[ctx.allyPlayerId] = 'HOSTILE';
            events.push({
              seq: state.meta.seq,
              type: 'VAGABOND_RELATIONSHIP_CHANGED',
              revealsHiddenInfo: false,
              targetPlayerId: ctx.allyPlayerId,
              previous: prevRel,
              next: 'HOSTILE',
            });
          }
        }
      }

      scoreBattleVictoryPoints(state, ctx, events);

      state.execStack.pop();
      if (!state.winner) {
        pushTriggers(state, triggers);
      }
      return state.winner ? 'DONE' : 'CONTINUE';
    }

    case 'SCORE_AND_CLEANUP': {
      scoreBattleVictoryPoints(state, ctx, events);
      state.execStack.pop();
      return state.winner ? 'DONE' : 'CONTINUE';
    }
  }
}

function scoreBattleVictoryPoints(
  state: GameState,
  ctx: BattleContext,
  events: DomainEvent[],
): void {
  const attacker = state.players[ctx.attackerPlayerId]!;
  const defender = state.players[ctx.defenderPlayerId]!;
  const activeTurnPlayerId = state.turn.order[state.turn.activePlayerIndex];

  if (ctx.enemyBuildingsAndTokensRemovedByAttacker > 0) {
    scoreVp(
      state,
      attacker.id,
      ctx.enemyBuildingsAndTokensRemovedByAttacker,
      'BATTLE_REMOVED_PIECES',
      events,
    );
    if (
      attacker.faction === 'EYRIE' &&
      state.factions.eyrie?.currentLeader === 'DESPOT'
    ) {
      scoreVp(state, attacker.id, 1, 'EYRIE_DESPOT_BONUS', events);
    }
  }

  if (ctx.enemyBuildingsAndTokensRemovedByDefender > 0) {
    scoreVp(
      state,
      defender.id,
      ctx.enemyBuildingsAndTokensRemovedByDefender,
      'BATTLE_REMOVED_PIECES',
      events,
    );
    if (
      defender.faction === 'EYRIE' &&
      state.factions.eyrie?.currentLeader === 'DESPOT'
    ) {
      scoreVp(state, defender.id, 1, 'EYRIE_DESPOT_BONUS', events);
    }
  }

  if (
    attacker.faction === 'VAGABOND' &&
    activeTurnPlayerId === attacker.id &&
    ctx.hostilePiecesRemovedByVagabond > 0
  ) {
    scoreVp(
      state,
      attacker.id,
      ctx.hostilePiecesRemovedByVagabond,
      'VAGABOND_INFAMY',
      events,
    );
  }
}

function handleFrameInput(
  state: GameState,
  input: DecisionInput,
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  const top = state.execStack[state.execStack.length - 1];
  if (!top) throw new Error('Empty execStack while handling input');

  switch (top.kind) {
    case 'SETUP_MARQUISE':
    case 'SETUP_EYRIE':
    case 'SETUP_ALLIANCE':
    case 'SETUP_VAGABOND':
      handleSetupInput(state, top, input, registry, events);
      return;

    case 'MARQUISE_BIRDSONG':
    case 'MARQUISE_DAYLIGHT':
    case 'MARQUISE_MARCH':
    case 'MARQUISE_RECRUIT':
    case 'MARQUISE_BUILD':
    case 'MARQUISE_OVERWORK':
    case 'MARQUISE_BATTLE_SELECT':
      handleMarquiseInput(state, top, input, registry, events);
      return;

    case 'EYRIE_BIRDSONG':
    case 'EYRIE_DAYLIGHT':
    case 'EYRIE_DECREE_STEP':
    case 'EYRIE_TURMOIL':
      handleEyrieInput(state, top, input, registry, events);
      return;

    case 'WA_BIRDSONG':
    case 'WA_DAYLIGHT':
    case 'WA_EVENING':
      handleAllianceInput(state, top, input, registry, events);
      return;

    case 'VAGABOND_BIRDSONG':
    case 'VAGABOND_DAYLIGHT':
    case 'VAGABOND_MOVE_FLOW':
    case 'VAGABOND_BATTLE_FLOW':
    case 'VAGABOND_AID_FLOW':
    case 'VAGABOND_QUEST_FLOW':
    case 'VAGABOND_STRIKE_FLOW':
    case 'VAGABOND_REPAIR_FLOW':
    case 'VAGABOND_SPECIAL_FLOW':
    case 'VAGABOND_COALITION_FLOW':
    case 'VAGABOND_SATCHEL_DISCARD':
      handleVagabondInput(state, top, input, registry, events);
      return;

    case 'PHASE_START_CARDS': {
      const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      top.cardIndex += 1;
      if (opt !== 'PASS') {
        const cardKind = opt.replace(/^USE:/, '') as
          | 'BETTER_BURROW_BANK'
          | 'ROYAL_CLAIM'
          | 'STAND_AND_DELIVER'
          | 'COMMAND_WARREN'
          | 'COBBLER';
        state.execStack.push({
          kind: 'PERSISTENT_CARD_ACTION',
          playerId: top.playerId,
          cardKind,
        });
      }
      return;
    }

    case 'DISCARD_TO_HAND_LIMIT': {
      const cardIds = (input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>).cardIds;
      for (const cId of cardIds) {
        discardCard(state, top.playerId, cId, 'HAND', registry, events);
      }
      state.execStack.pop();
      return;
    }

    case 'PERSISTENT_CARD_ACTION': {
      const player = state.players[top.playerId]!;
      if (top.cardKind === 'TAX_COLLECTOR') {
        const cId = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
          .locationId as ClearingId;
        const res = removePiecesBatch(
          state,
          cId,
          'TAX_COLLECTOR',
          [
            {
              ownerPlayerId: top.playerId,
              ownerFaction: player.faction,
              clearingId: cId,
              pieceKind: 'WARRIOR',
            },
          ],
          top.playerId,
          registry,
          events,
        );
        drawCards(state, top.playerId, 1, 'HAND', registry, events);
        state.execStack.pop();
        pushTriggers(state, res.triggers);
        return;
      }

      if (top.cardKind === 'CODEBREAKERS') {
        const targetId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
        const target = state.players[targetId]!;
        events.push({
          seq: state.meta.seq,
          type: 'HAND_REVEALED',
          revealsHiddenInfo: true,
          ownerId: targetId,
          viewerTargetId: top.playerId,
          cardIds: [...target.hand],
        });
        state.execStack.pop();
        return;
      }

      if (top.cardKind === 'BETTER_BURROW_BANK') {
        const targetId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
        drawCards(state, top.playerId, 1, 'HAND', registry, events);
        drawCards(state, targetId, 1, 'HAND', registry, events);
        state.execStack.pop();
        return;
      }

      if (top.cardKind === 'STAND_AND_DELIVER') {
        const targetId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
        const target = state.players[targetId]!;
        const [idx, nextRng] = nextInt(state.rng, target.hand.length);
        state.rng = nextRng;
        const stolenCardId = target.hand.splice(idx, 1)[0]!;
        player.hand.push(stolenCardId);
        events.push({
          seq: state.meta.seq,
          type: 'CARD_STOLEN',
          revealsHiddenInfo: true,
          fromPlayerId: targetId,
          toPlayerId: top.playerId,
          cardId: stolenCardId,
        });
        scoreVp(state, targetId, 1, 'STAND_AND_DELIVER', events);
        state.execStack.pop();
        return;
      }

      if (top.cardKind === 'COBBLER') {
        const mv = input as Extract<DecisionInput, { kind: 'CHOOSE_MOVE' }>;
        state.execStack.pop();
        state.execStack.push({
          kind: 'ACTION_MOVE',
          playerId: top.playerId,
          from: mv.from,
          to: mv.to,
          count: mv.count,
        });
        return;
      }

      // COMMAND_WARREN
      if (input.kind === 'CHOOSE_LOCATION') {
        top.clearingId = input.locationId as ClearingId;
        return;
      }
      const defenderId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      const ctx: BattleContext = {
        battleId: `battle_${state.meta.seq}`,
        clearingId: top.clearingId!,
        attackerPlayerId: top.playerId,
        defenderPlayerId: defenderId,
        step: 'AMBUSH_DEFENDER',
        attackerRolledHits: 0,
        defenderRolledHits: 0,
        attackerExtraHits: 0,
        defenderExtraHits: 0,
        attackerMitigatedRolledHits: false,
        defenderMitigatedRolledHits: false,
        extraHitsStepIndex: 0,
        mitigationStepIndex: 0,
        enemyBuildingsAndTokensRemovedByAttacker: 0,
        enemyBuildingsAndTokensRemovedByDefender: 0,
        hostilePiecesRemovedByVagabond: 0,
      };
      state.execStack.pop();
      state.execStack.push({ kind: 'ACTION_BATTLE', ctx });
      return;
    }

    case 'TAKE_DOMINANCE_FLOW': {
      if (!top.dominanceCardId) {
        top.dominanceCardId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
        return;
      }
      const paidCardId = (input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>).cardIds[0]!;
      const domId = top.dominanceCardId;
      const domIdx = state.zones.availableDominance.indexOf(domId);
      if (domIdx !== -1) state.zones.availableDominance.splice(domIdx, 1);
      discardCard(state, top.playerId, paidCardId, 'HAND', registry, events);
      state.players[top.playerId]!.hand.push(domId);
      events.push({
        seq: state.meta.seq,
        type: 'DOMINANCE_TAKEN',
        revealsHiddenInfo: false,
        playerId: top.playerId,
        dominanceCardId: domId,
        spentCardId: paidCardId,
      });
      state.execStack.pop();
      return;
    }

    case 'ACTION_BATTLE': {
      const ctx = top.ctx;
      const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;

      if (ctx.step === 'AMBUSH_DEFENDER') {
        if (opt === 'PASS') {
          ctx.step = 'ROLL_DICE';
        } else {
          const cardId = opt.replace(/^CARD:/, '');
          ctx.ambushCardId = cardId;
          ctx.step = 'AMBUSH_COUNTER';
          events.push({
            seq: state.meta.seq,
            type: 'AMBUSH_PLAYED',
            revealsHiddenInfo: false,
            battleId: ctx.battleId,
            playerId: ctx.defenderPlayerId,
            cardId,
          });
        }
        return;
      }

      if (ctx.step === 'AMBUSH_COUNTER') {
        if (opt === 'PASS') {
          if (ctx.ambushCardId) {
            discardCard(state, ctx.defenderPlayerId, ctx.ambushCardId, 'HAND', registry, events);
          }
          ctx.step = 'ROLL_DICE';
          state.execStack.push({
            kind: 'APPLY_HITS',
            role: 'SINGLE',
            targetPlayerId: ctx.attackerPlayerId,
            opponentPlayerId: ctx.defenderPlayerId,
            clearingId: ctx.clearingId,
            hitsRemaining: 2,
            cause: 'AMBUSH',
            allyPlayerId: ctx.allyPlayerId,
            applyImmediately: true,
            collectedRemovals: [],
            collectedDamagedItems: [],
          });
        } else {
          const counterCardId = opt.replace(/^CARD:/, '');
          ctx.ambushCounterCardId = counterCardId;
          if (ctx.ambushCardId) {
            discardCard(state, ctx.defenderPlayerId, ctx.ambushCardId, 'HAND', registry, events);
          }
          discardCard(state, ctx.attackerPlayerId, counterCardId, 'HAND', registry, events);
          events.push({
            seq: state.meta.seq,
            type: 'AMBUSH_CANCELED',
            revealsHiddenInfo: false,
            battleId: ctx.battleId,
            defenderCardId: ctx.ambushCardId ?? '',
            attackerCardId: counterCardId,
          });
          ctx.step = 'ROLL_DICE';
        }
        return;
      }

      if (ctx.step === 'EXTRA_HITS') {
        if (ctx.extraHitsStepIndex === 1) {
          if (opt === 'USE') {
            ctx.attackerExtraHits += 1;
            scoreVp(state, ctx.defenderPlayerId, 1, 'BRUTAL_TACTICS', events);
            events.push({
              seq: state.meta.seq,
              type: 'BATTLE_MODIFIER_USED',
              revealsHiddenInfo: false,
              battleId: ctx.battleId,
              playerId: ctx.attackerPlayerId,
              cardName: 'BRUTAL_TACTICS',
              extraHits: 1,
            });
          }
          return;
        }
        if (ctx.extraHitsStepIndex === 2) {
          if (opt === 'USE') {
            const sappersId = state.players[ctx.defenderPlayerId]!.craftedCards.find((c) =>
              c.startsWith('sappers_'),
            );
            if (sappersId) {
              discardCard(state, ctx.defenderPlayerId, sappersId, 'CRAFTED', registry, events);
              ctx.defenderExtraHits += 1;
              events.push({
                seq: state.meta.seq,
                type: 'BATTLE_MODIFIER_USED',
                revealsHiddenInfo: false,
                battleId: ctx.battleId,
                playerId: ctx.defenderPlayerId,
                cardName: 'SAPPERS',
                extraHits: 1,
              });
            }
          }
          return;
        }
      }

      if (ctx.step === 'MITIGATION') {
        if (ctx.mitigationStepIndex === 1) {
          if (opt === 'USE') {
            const cardId = state.players[ctx.attackerPlayerId]!.craftedCards.find((c) =>
              c.startsWith('armorers_'),
            );
            if (cardId) {
              discardCard(state, ctx.attackerPlayerId, cardId, 'CRAFTED', registry, events);
              ctx.attackerMitigatedRolledHits = true;
              events.push({
                seq: state.meta.seq,
                type: 'BATTLE_MITIGATION_USED',
                revealsHiddenInfo: false,
                battleId: ctx.battleId,
                playerId: ctx.attackerPlayerId,
                cardId,
              });
            }
          }
          return;
        }
        if (ctx.mitigationStepIndex === 2) {
          if (opt === 'USE') {
            const cardId = state.players[ctx.defenderPlayerId]!.craftedCards.find((c) =>
              c.startsWith('armorers_'),
            );
            if (cardId) {
              discardCard(state, ctx.defenderPlayerId, cardId, 'CRAFTED', registry, events);
              ctx.defenderMitigatedRolledHits = true;
              events.push({
                seq: state.meta.seq,
                type: 'BATTLE_MITIGATION_USED',
                revealsHiddenInfo: false,
                battleId: ctx.battleId,
                playerId: ctx.defenderPlayerId,
                cardId,
              });
            }
          }
          return;
        }
      }
      throw new Error(`Unhandled battle input in step ${ctx.step}`);
    }

    case 'APPLY_HITS': {
      const sel = (input as Extract<DecisionInput, { kind: 'ASSIGN_LOSSES' }>).targetIds;
      const targetPlayer = state.players[top.targetPlayerId]!;
      const targets =
        targetPlayer.faction === 'VAGABOND'
          ? collectVagabondLossTargets(state, top.clearingId, top.allyPlayerId)
          : collectLossTargetsForWarriorFaction(state, top.targetPlayerId, top.clearingId);

      for (const id of sel) {
        const target = targets.find((t) => t.targetId === id);
        if (!target) throw new Error(`Missing target ${id}`);
        if (target.kind === 'ITEM') {
          top.collectedDamagedItems.push(target.itemId);
        } else if (target.kind === 'ALLY_WARRIOR') {
          top.collectedRemovals.push({
            ownerPlayerId: target.allyPlayerId,
            ownerFaction: state.players[target.allyPlayerId]!.faction,
            clearingId: target.clearingId,
            pieceKind: 'WARRIOR',
          });
        } else {
          top.collectedRemovals.push(targetToRemovedRecord(state, top.targetPlayerId, target));
        }
      }
      finalizeApplyHits(state, top, registry, events);
      return;
    }

    case 'ORDER_TRIGGERS': {
      const ordered = (input as Extract<DecisionInput, { kind: 'ORDER_TRIGGERS' }>)
        .orderedTriggerIds;
      const triggerMap = new Map(top.triggers.map((t) => [t.triggerId, t]));
      state.execStack.pop();
      for (let i = ordered.length - 1; i >= 0; i--) {
        const trig = triggerMap.get(ordered[i]!);
        if (trig) {
          state.execStack.push(triggerToFrame(trig));
        }
      }
      return;
    }

    case 'TRIGGER_OUTRAGE': {
      const chosen = (input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>).cardIds[0]!;
      const infractor = state.players[top.infractorPlayerId]!;
      const idx = infractor.hand.indexOf(chosen);
      if (idx === -1) throw new Error(`Card ${chosen} not in infractor hand`);
      infractor.hand.splice(idx, 1);
      const added = addCardToSupporters(state, chosen, registry, events);
      events.push({
        seq: state.meta.seq,
        type: 'OUTRAGE_CARD_GIVEN',
        revealsHiddenInfo: false,
        fromPlayerId: infractor.id,
        alliancePlayerId: top.alliancePlayerId,
        clearingId: top.clearingId,
        cardId: chosen,
        discardedForLimit: !added,
      });
      state.execStack.pop();
      return;
    }

    case 'TRIGGER_FIELD_HOSPITALS': {
      const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      if (opt !== 'PASS') {
        const cardId = opt.replace(/^CARD:/, '');
        const keepClearingId = findKeepClearingId(state);
        if (keepClearingId) {
          discardCard(state, top.marquisePlayerId, cardId, 'HAND', registry, events);
          const restored = placeWarriorsFromSupply(
            state,
            top.marquisePlayerId,
            keepClearingId,
            top.warriorCount,
            registry,
            events,
          );
          events.push({
            seq: state.meta.seq,
            type: 'FIELD_HOSPITALS_USED',
            revealsHiddenInfo: false,
            marquisePlayerId: top.marquisePlayerId,
            fromClearingId: top.clearingId,
            keepClearingId,
            cardId,
            restoredCount: restored,
          });
        }
      }
      state.execStack.pop();
      return;
    }

    case 'TRIGGER_WA_BASE_LOSS': {
      const chosen = (input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>).cardIds;
      for (const cId of chosen) {
        discardCard(state, top.alliancePlayerId, cId, 'SUPPORTERS', registry, events);
      }
      state.execStack.pop();
      return;
    }

    default:
      throw new Error(`Cannot handle input for frame kind: ${top.kind}`);
  }
}

export function createGame(config: CreateGameConfig): EngineResult {
  const initial = buildInitialGameState(config);
  const res = pump(initial);
  res.events.unshift({
    seq: 0,
    type: 'GAME_CREATED',
    revealsHiddenInfo: true,
    gameId: config.gameId,
    playerOrder: [...res.state.turn.order],
  });
  return res;
}

export function pump(inputState: GameState): EngineResult {
  const state = structuredClone(inputState);
  const registry = buildHookRegistry(state);
  const events: DomainEvent[] = [];

  pumpInternal(state, registry, events);

  if (events.some((e) => e.revealsHiddenInfo)) {
    state.meta.irreversibleSeq = state.meta.seq;
  }

  return { state, events };
}

function pumpInternal(
  state: GameState,
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  let steps = 0;
  while (true) {
    if (steps >= MAX_PUMP_STEPS) {
      throw new Error(`Engine exceeded MAX_PUMP_STEPS (${MAX_PUMP_STEPS})`);
    }
    steps += 1;
    const status = stepTopFrame(state, registry, events);
    if (status === 'WAIT_INPUT' || status === 'DONE') {
      break;
    }
  }
}

export function applyDecision(
  inputState: GameState,
  actorId: PlayerId,
  input: DecisionInput,
): EngineResult {
  validateInput(inputState, actorId, input);

  const state = structuredClone(inputState);
  state.meta.seq += 1;
  state.pendingDecision = null;

  const registry = buildHookRegistry(state);
  const events: DomainEvent[] = [];

  handleFrameInput(state, input, registry, events);
  pumpInternal(state, registry, events);

  if (events.some((e) => e.revealsHiddenInfo)) {
    state.meta.irreversibleSeq = state.meta.seq;
  }

  return { state, events };
}
