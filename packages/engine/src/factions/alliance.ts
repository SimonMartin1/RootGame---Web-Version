import { ALL_CLEARING_IDS, AUTUMN_MAP } from '../data/autumnMap.js';
import { getCardDef } from '../data/cards.js';
import { ALLIANCE_SYMPATHY_TRACK } from '../data/factions.js';
import type { AllowedMoveSpec, DecisionInput, OptionItem } from '../types/decisions.js';
import type { DomainEvent } from '../types/events.js';
import type { BattleContext, Frame, RemovedPieceRecord } from '../types/frames.js';
import type { BuildingType, CardId, ClearingId, ClearingSuit, PlayerId } from '../types/ids.js';
import type { GameState } from '../types/state.js';
import { executeCraftCard, getCraftableCardIds } from '../core/craft.js';
import { cardMatchesSuit, HookRegistry } from '../core/hooks.js';
import {
  addCardToSupporters,
  countAllianceBasesOnMap,
  discardCard,
  drawCards,
  placeBuilding,
  placeToken,
  placeWarriorsFromSupply,
  pushTriggers,
  removePiecesBatch,
  scoreVp,
} from '../core/primitives.js';
import { calculateRule } from '../core/rule.js';
import {
  buildSharedDaylightCardOptions,
  getClearingEnemiesForPlayer,
  handleSharedDaylightChoice,
} from './marquise.js';

function getBaseTypeForSuit(suit: ClearingSuit): BuildingType {
  return suit === 'FOX'
    ? 'ALLIANCE_BASE_FOX'
    : suit === 'RABBIT'
      ? 'ALLIANCE_BASE_RABBIT'
      : 'ALLIANCE_BASE_MOUSE';
}

export function getMatchingSupporters(state: GameState, suit: ClearingSuit): CardId[] {
  const wa = state.factions.alliance;
  if (!wa) return [];
  return wa.supporters.filter((cId) => cardMatchesSuit(getCardDef(cId).suit, suit));
}

export function getAllianceSympathyCost(
  state: GameState,
  clearingId: ClearingId,
  registry: HookRegistry,
): number | null {
  const wa = state.factions.alliance;
  if (!wa || wa.sympathyRemaining <= 0) return null;
  const placed = 10 - wa.sympathyRemaining;
  const track = ALLIANCE_SYMPATHY_TRACK[placed];
  if (!track) return null;
  return registry.modifySpreadCost(state, clearingId, track.supporterCost);
}

export function getLegalRevoltClearings(
  state: GameState,
  alliancePlayerId: PlayerId,
  registry: HookRegistry,
): ClearingId[] {
  const wa = state.factions.alliance;
  if (!wa) return [];
  const res: ClearingId[] = [];

  for (const cId of ALL_CLEARING_IDS) {
    const clearing = state.board.clearings[cId];
    if ((clearing.tokens.ALLIANCE_SYMPATHY ?? 0) === 0) continue;
    const suit = AUTUMN_MAP.clearings[cId].suit;
    if (!wa.basesRemaining[suit]) continue;
    if (getMatchingSupporters(state, suit).length < 2) continue;

    const baseType = getBaseTypeForSuit(suit);
    if (
      !registry.canPlacePiece({
        state,
        actorPlayerId: alliancePlayerId,
        actorFaction: 'ALLIANCE',
        clearingId: cId,
        pieceKind: 'BUILDING',
        buildingType: baseType,
      })
    ) {
      continue;
    }

    const hasSlotAfterCleanup = clearing.slots.some(
      (s) => s.kind === 'EMPTY' || (s.kind === 'BUILDING' && s.owner !== alliancePlayerId),
    );
    if (!hasSlotAfterCleanup) continue;

    res.push(cId);
  }
  return res;
}

export function getLegalSpreadSympathyClearings(
  state: GameState,
  alliancePlayerId: PlayerId,
  registry: HookRegistry,
): ClearingId[] {
  const wa = state.factions.alliance;
  if (!wa || wa.sympathyRemaining <= 0) return [];

  const hasAnySympathy = wa.sympathyRemaining < 10;
  const res: ClearingId[] = [];

  for (const cId of ALL_CLEARING_IDS) {
    const clearing = state.board.clearings[cId];
    if ((clearing.tokens.ALLIANCE_SYMPATHY ?? 0) > 0) continue;

    if (hasAnySympathy) {
      const adjacentToSympathy = AUTUMN_MAP.clearings[cId].paths.some(
        (n) => (state.board.clearings[n].tokens.ALLIANCE_SYMPATHY ?? 0) > 0,
      );
      if (!adjacentToSympathy) continue;
    }

    if (
      !registry.canPlacePiece({
        state,
        actorPlayerId: alliancePlayerId,
        actorFaction: 'ALLIANCE',
        clearingId: cId,
        pieceKind: 'TOKEN',
        tokenType: 'ALLIANCE_SYMPATHY',
      })
    ) {
      continue;
    }

    const cost = getAllianceSympathyCost(state, cId, registry);
    if (cost === null) continue;
    const suit = AUTUMN_MAP.clearings[cId].suit;
    if (getMatchingSupporters(state, suit).length < cost) continue;

    res.push(cId);
  }
  return res;
}

export function getLegalOrganizeClearings(
  state: GameState,
  alliancePlayerId: PlayerId,
  registry: HookRegistry,
): ClearingId[] {
  const wa = state.factions.alliance;
  if (!wa || wa.sympathyRemaining <= 0) return [];
  const res: ClearingId[] = [];
  for (const cId of ALL_CLEARING_IDS) {
    const clearing = state.board.clearings[cId];
    if ((clearing.warriors.ALLIANCE ?? 0) === 0) continue;
    if ((clearing.tokens.ALLIANCE_SYMPATHY ?? 0) > 0) continue;
    if (
      !registry.canPlacePiece({
        state,
        actorPlayerId: alliancePlayerId,
        actorFaction: 'ALLIANCE',
        clearingId: cId,
        pieceKind: 'TOKEN',
        tokenType: 'ALLIANCE_SYMPATHY',
      })
    ) {
      continue;
    }
    res.push(cId);
  }
  return res;
}

export function getAllianceBaseClearings(state: GameState, playerId: PlayerId): ClearingId[] {
  const res: ClearingId[] = [];
  for (const cId of ALL_CLEARING_IDS) {
    const hasBase = state.board.clearings[cId].slots.some(
      (s) =>
        s.kind === 'BUILDING' &&
        s.owner === playerId &&
        (s.type === 'ALLIANCE_BASE_FOX' ||
          s.type === 'ALLIANCE_BASE_RABBIT' ||
          s.type === 'ALLIANCE_BASE_MOUSE'),
    );
    if (hasBase) res.push(cId);
  }
  return res;
}

export function getLegalAllianceMoves(
  state: GameState,
  alliancePlayerId: PlayerId,
  registry: HookRegistry,
): AllowedMoveSpec[] {
  const moves: AllowedMoveSpec[] = [];
  for (const from of ALL_CLEARING_IDS) {
    const count = state.board.clearings[from].warriors.ALLIANCE ?? 0;
    if (count <= 0) continue;
    const ruleFrom = calculateRule(state, from, registry).rulerId === alliancePlayerId;
    for (const to of AUTUMN_MAP.clearings[from].paths) {
      const ruleTo = calculateRule(state, to, registry).rulerId === alliancePlayerId;
      if (ruleFrom || ruleTo) {
        moves.push({ from, to, minCount: 1, maxCount: count });
      }
    }
  }
  return moves;
}

function getBattleableClearingsForAlliance(state: GameState, playerId: PlayerId): ClearingId[] {
  const res: ClearingId[] = [];
  for (const cId of ALL_CLEARING_IDS) {
    if ((state.board.clearings[cId].warriors.ALLIANCE ?? 0) <= 0) continue;
    if (getClearingEnemiesForPlayer(state, cId, playerId).length > 0) {
      res.push(cId);
    }
  }
  return res;
}

function getTrainableCards(state: GameState, playerId: PlayerId): CardId[] {
  const wa = state.factions.alliance;
  if (!wa || wa.warriorSupply <= 0) return [];
  const builtSuits = new Set<ClearingSuit>();
  if (!wa.basesRemaining.FOX) builtSuits.add('FOX');
  if (!wa.basesRemaining.RABBIT) builtSuits.add('RABBIT');
  if (!wa.basesRemaining.MOUSE) builtSuits.add('MOUSE');
  if (builtSuits.size === 0) return [];

  return state.players[playerId]!.hand.filter((cId) => {
    const suit = getCardDef(cId).suit;
    for (const bs of builtSuits) {
      if (cardMatchesSuit(suit, bs)) return true;
    }
    return false;
  });
}

function executeRevolt(
  state: GameState,
  playerId: PlayerId,
  clearingId: ClearingId,
  supporterIds: CardId[],
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  const wa = state.factions.alliance!;
  const suit = AUTUMN_MAP.clearings[clearingId].suit;

  for (const cId of supporterIds) {
    discardCard(state, playerId, cId, 'SUPPORTERS', registry, events);
  }

  const clearing = state.board.clearings[clearingId];
  const toRemove: RemovedPieceRecord[] = [];
  for (const other of Object.values(state.players)) {
    if (other.id === playerId) continue;
    const w = clearing.warriors[other.faction] ?? 0;
    for (let i = 0; i < w; i++) {
      toRemove.push({
        ownerPlayerId: other.id,
        ownerFaction: other.faction,
        clearingId,
        pieceKind: 'WARRIOR',
      });
    }
  }
  clearing.slots.forEach((slot, slotIndex) => {
    if (slot.kind === 'BUILDING' && slot.owner !== playerId) {
      toRemove.push({
        ownerPlayerId: slot.owner,
        ownerFaction: state.players[slot.owner]!.faction,
        clearingId,
        pieceKind: 'BUILDING',
        buildingType: slot.type,
        slotIndex,
      });
    }
  });
  const mq = Object.values(state.players).find((p) => p.faction === 'MARQUISE');
  if (mq) {
    for (let i = 0; i < (clearing.tokens.MARQUISE_WOOD ?? 0); i++) {
      toRemove.push({
        ownerPlayerId: mq.id,
        ownerFaction: 'MARQUISE',
        clearingId,
        pieceKind: 'TOKEN',
        tokenType: 'MARQUISE_WOOD',
      });
    }
    for (let i = 0; i < (clearing.tokens.MARQUISE_KEEP ?? 0); i++) {
      toRemove.push({
        ownerPlayerId: mq.id,
        ownerFaction: 'MARQUISE',
        clearingId,
        pieceKind: 'TOKEN',
        tokenType: 'MARQUISE_KEEP',
      });
    }
  }

  const cardboardCount = toRemove.filter(
    (r) => r.pieceKind === 'BUILDING' || r.pieceKind === 'TOKEN',
  ).length;
  const remRes = removePiecesBatch(state, clearingId, 'REVOLT', toRemove, playerId, registry, events);
  scoreVp(state, playerId, cardboardCount, 'WA_REVOLT', events);

  placeBuilding(state, playerId, clearingId, getBaseTypeForSuit(suit), registry, events);

  let matchingSympathetic = 0;
  for (const cId of ALL_CLEARING_IDS) {
    if (
      AUTUMN_MAP.clearings[cId].suit === suit &&
      (state.board.clearings[cId].tokens.ALLIANCE_SYMPATHY ?? 0) > 0
    ) {
      matchingSympathetic += 1;
    }
  }
  const warriorsPlaced = placeWarriorsFromSupply(
    state,
    playerId,
    clearingId,
    matchingSympathetic,
    registry,
    events,
  );

  let officerGained = false;
  if (wa.warriorSupply > 0) {
    wa.warriorSupply -= 1;
    wa.officers += 1;
    officerGained = true;
  }

  events.push({
    seq: state.meta.seq,
    type: 'WA_REVOLT',
    revealsHiddenInfo: false,
    alliancePlayerId: playerId,
    clearingId,
    baseSuit: suit,
    warriorsPlaced,
    officerGained,
  });

  pushTriggers(state, remRes.triggers);
}

function executeSpreadSympathy(
  state: GameState,
  playerId: PlayerId,
  clearingId: ClearingId,
  supporterIds: CardId[],
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  const wa = state.factions.alliance!;
  const placedBefore = 10 - wa.sympathyRemaining;
  const vpGain = ALLIANCE_SYMPATHY_TRACK[placedBefore]?.vp ?? 0;

  for (const cId of supporterIds) {
    discardCard(state, playerId, cId, 'SUPPORTERS', registry, events);
  }
  placeToken(state, playerId, clearingId, 'ALLIANCE_SYMPATHY', 1, registry, events);
  scoreVp(state, playerId, vpGain, 'WA_SPREAD_SYMPATHY', events);

  events.push({
    seq: state.meta.seq,
    type: 'WA_SYMPATHY_SPREAD',
    revealsHiddenInfo: false,
    alliancePlayerId: playerId,
    clearingId,
    supportersSpent: supporterIds.length,
    vpGained: vpGain,
  });
}

export function stepAllianceFrame(
  state: GameState,
  frame: Extract<Frame, { kind: 'WA_BIRDSONG' } | { kind: 'WA_DAYLIGHT' } | { kind: 'WA_EVENING' }>,
  registry: HookRegistry,
  events: DomainEvent[],
): 'CONTINUE' | 'WAIT_INPUT' {
  const wa = state.factions.alliance!;
  const player = state.players[frame.playerId]!;

  switch (frame.kind) {
    case 'WA_BIRDSONG': {
      if (frame.stage === 'REVOLT') {
        const legal = getLegalRevoltClearings(state, frame.playerId, registry);
        if (legal.length === 0) {
          frame.stage = 'SPREAD';
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'WA_REVOLT_CLEARING',
          options: [
            ...legal.map((cId) => ({
              id: `REVOLT:${cId}`,
              label: `Revolt in ${cId} (${AUTUMN_MAP.clearings[cId].suit})`,
            })),
            { id: 'DONE', label: 'End Revolts' },
          ],
        };
        return 'WAIT_INPUT';
      }

      if (frame.stage === 'REVOLT_PAY') {
        const cId = frame.pendingClearingId!;
        const suit = AUTUMN_MAP.clearings[cId].suit;
        const pool = getMatchingSupporters(state, suit);
        if (pool.length === 2) {
          frame.stage = 'REVOLT';
          frame.pendingClearingId = undefined;
          executeRevolt(state, frame.playerId, cId, pool, registry, events);
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_CARDS',
          playerId: frame.playerId,
          reason: 'WA_REVOLT_SUPPORTERS',
          pool,
          min: 2,
          max: 2,
        };
        return 'WAIT_INPUT';
      }

      if (frame.stage === 'SPREAD') {
        const legal = getLegalSpreadSympathyClearings(state, frame.playerId, registry);
        if (legal.length === 0) {
          state.execStack.pop();
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'WA_SPREAD_CLEARING',
          options: [
            ...legal.map((cId) => {
              const cost = getAllianceSympathyCost(state, cId, registry);
              return {
                id: `SPREAD:${cId}`,
                label: `Spread Sympathy to ${cId} (${AUTUMN_MAP.clearings[cId].suit}, cost ${cost})`,
              };
            }),
            { id: 'DONE', label: 'End Birdsong' },
          ],
        };
        return 'WAIT_INPUT';
      }

      // SPREAD_PAY
      const cId = frame.pendingClearingId!;
      const suit = AUTUMN_MAP.clearings[cId].suit;
      const cost = getAllianceSympathyCost(state, cId, registry)!;
      const pool = getMatchingSupporters(state, suit);
      if (pool.length === cost) {
        frame.stage = 'SPREAD';
        frame.pendingClearingId = undefined;
        executeSpreadSympathy(state, frame.playerId, cId, pool, registry, events);
        return 'CONTINUE';
      }
      state.pendingDecision = {
        kind: 'CHOOSE_CARDS',
        playerId: frame.playerId,
        reason: 'WA_SPREAD_SUPPORTERS',
        pool,
        min: cost,
        max: cost,
      };
      return 'WAIT_INPUT';
    }

    case 'WA_DAYLIGHT': {
      if (frame.stage === 'HUB') {
        const options: OptionItem[] = [];
        for (const cId of getCraftableCardIds(state, frame.playerId)) {
          options.push({ id: `CRAFT:${cId}`, label: `Craft ${getCardDef(cId).name}` });
        }
        const canMobilize =
          player.hand.length > 0 && (countAllianceBasesOnMap(state) > 0 || wa.supporters.length < 5);
        if (canMobilize) {
          options.push({ id: 'MOBILIZE', label: 'Mobilize (move 1 card to Supporters)' });
        }
        if (getTrainableCards(state, frame.playerId).length > 0) {
          options.push({ id: 'TRAIN', label: 'Train (spend matching card for +1 Officer)' });
        }
        options.push(...buildSharedDaylightCardOptions(state, frame.playerId));

        if (options.length === 0) {
          state.execStack.pop();
          return 'CONTINUE';
        }
        options.push({ id: 'END_DAYLIGHT', label: 'End Daylight' });
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'WA_DAYLIGHT_HUB',
          options,
        };
        return 'WAIT_INPUT';
      }

      if (frame.stage === 'MOBILIZE') {
        state.pendingDecision = {
          kind: 'CHOOSE_CARDS',
          playerId: frame.playerId,
          reason: 'WA_MOBILIZE_CARD',
          pool: [...player.hand],
          min: 1,
          max: 1,
        };
        return 'WAIT_INPUT';
      }

      // TRAIN
      const pool = getTrainableCards(state, frame.playerId);
      state.pendingDecision = {
        kind: 'CHOOSE_CARDS',
        playerId: frame.playerId,
        reason: 'WA_TRAIN_CARD',
        pool,
        min: 1,
        max: 1,
      };
      return 'WAIT_INPUT';
    }

    case 'WA_EVENING': {
      if (frame.stage === 'HUB') {
        if (frame.opsRemaining <= 0) {
          drawCards(state, frame.playerId, 1 + countAllianceBasesOnMap(state), 'HAND', registry, events);
          state.execStack.pop();
          return 'CONTINUE';
        }

        const options: OptionItem[] = [];
        if (getLegalAllianceMoves(state, frame.playerId, registry).length > 0) {
          options.push({ id: 'MOVE', label: 'Move' });
        }
        if (getBattleableClearingsForAlliance(state, frame.playerId).length > 0) {
          options.push({ id: 'BATTLE', label: 'Battle' });
        }
        if (wa.warriorSupply > 0 && getAllianceBaseClearings(state, frame.playerId).length > 0) {
          options.push({ id: 'RECRUIT', label: 'Recruit (+1 warrior at a Base)' });
        }
        if (getLegalOrganizeClearings(state, frame.playerId, registry).length > 0) {
          options.push({ id: 'ORGANIZE', label: 'Organize (remove 1 warrior -> place Sympathy)' });
        }

        if (options.length === 0) {
          frame.opsRemaining = 0;
          return 'CONTINUE';
        }
        options.push({ id: 'DONE', label: 'End Military Operations' });
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'WA_MILITARY_OPS_HUB',
          options,
          context: { opsRemaining: frame.opsRemaining },
        };
        return 'WAIT_INPUT';
      }

      if (frame.stage === 'MOVE') {
        state.pendingDecision = {
          kind: 'CHOOSE_MOVE',
          playerId: frame.playerId,
          reason: 'WA_OP_MOVE',
          allowedMoves: getLegalAllianceMoves(state, frame.playerId, registry),
        };
        return 'WAIT_INPUT';
      }

      if (frame.stage === 'RECRUIT') {
        const bases = getAllianceBaseClearings(state, frame.playerId);
        if (bases.length === 1) {
          placeWarriorsFromSupply(state, frame.playerId, bases[0]!, 1, registry, events);
          frame.stage = 'HUB';
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_LOCATION',
          playerId: frame.playerId,
          reason: 'WA_OP_RECRUIT',
          locationIds: bases,
        };
        return 'WAIT_INPUT';
      }

      if (frame.stage === 'ORGANIZE') {
        const clearings = getLegalOrganizeClearings(state, frame.playerId, registry);
        state.pendingDecision = {
          kind: 'CHOOSE_LOCATION',
          playerId: frame.playerId,
          reason: 'WA_OP_ORGANIZE',
          locationIds: clearings,
        };
        return 'WAIT_INPUT';
      }

      if (frame.stage === 'BATTLE_CLEARING') {
        const clearings = getBattleableClearingsForAlliance(state, frame.playerId);
        if (clearings.length === 1) {
          frame.clearingId = clearings[0]!;
          frame.stage = 'BATTLE_DEFENDER';
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_LOCATION',
          playerId: frame.playerId,
          reason: 'WA_OP_BATTLE_CLEARING',
          locationIds: clearings,
        };
        return 'WAIT_INPUT';
      }

      // BATTLE_DEFENDER
      const enemies = getClearingEnemiesForPlayer(state, frame.clearingId!, frame.playerId);
      if (enemies.length === 1) {
        const ctx: BattleContext = {
          battleId: `battle_${state.meta.seq}`,
          clearingId: frame.clearingId!,
          attackerPlayerId: frame.playerId,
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
        frame.clearingId = undefined;
        frame.stage = 'HUB';
        state.execStack.push({ kind: 'ACTION_BATTLE', ctx });
        return 'CONTINUE';
      }
      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: frame.playerId,
        reason: 'WA_OP_BATTLE_DEFENDER',
        options: enemies.map((eId) => ({
          id: eId,
          label: `Attack ${state.players[eId]!.faction}`,
        })),
      };
      return 'WAIT_INPUT';
    }
  }
}

export function handleAllianceInput(
  state: GameState,
  frame: Extract<Frame, { kind: 'WA_BIRDSONG' } | { kind: 'WA_DAYLIGHT' } | { kind: 'WA_EVENING' }>,
  input: DecisionInput,
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  const wa = state.factions.alliance!;
  const player = state.players[frame.playerId]!;

  switch (frame.kind) {
    case 'WA_BIRDSONG': {
      if (frame.stage === 'REVOLT') {
        const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
        if (opt === 'DONE') {
          frame.stage = 'SPREAD';
          return;
        }
        frame.pendingClearingId = opt.replace(/^REVOLT:/, '') as ClearingId;
        frame.stage = 'REVOLT_PAY';
        return;
      }

      if (frame.stage === 'REVOLT_PAY') {
        const cards = (input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>).cardIds;
        const cId = frame.pendingClearingId!;
        frame.pendingClearingId = undefined;
        frame.stage = 'REVOLT';
        executeRevolt(state, frame.playerId, cId, cards, registry, events);
        return;
      }

      if (frame.stage === 'SPREAD') {
        const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
        if (opt === 'DONE') {
          state.execStack.pop();
          return;
        }
        frame.pendingClearingId = opt.replace(/^SPREAD:/, '') as ClearingId;
        frame.stage = 'SPREAD_PAY';
        return;
      }

      // SPREAD_PAY
      const cards = (input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>).cardIds;
      const cId = frame.pendingClearingId!;
      frame.pendingClearingId = undefined;
      frame.stage = 'SPREAD';
      executeSpreadSympathy(state, frame.playerId, cId, cards, registry, events);
      return;
    }

    case 'WA_DAYLIGHT': {
      if (frame.stage === 'HUB') {
        const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
        if (opt === 'END_DAYLIGHT') {
          state.execStack.pop();
          return;
        }
        if (opt.startsWith('CRAFT:')) {
          executeCraftCard(state, frame.playerId, opt.replace(/^CRAFT:/, ''), registry, events);
          return;
        }
        if (opt === 'MOBILIZE') {
          frame.stage = 'MOBILIZE';
          return;
        }
        if (opt === 'TRAIN') {
          frame.stage = 'TRAIN';
          return;
        }
        handleSharedDaylightChoice(state, frame.playerId, opt, registry, events);
        return;
      }

      const cardId = (input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>).cardIds[0]!;
      if (frame.stage === 'MOBILIZE') {
        const idx = player.hand.indexOf(cardId);
        if (idx !== -1) player.hand.splice(idx, 1);
        addCardToSupporters(state, cardId, registry, events);
        events.push({
          seq: state.meta.seq,
          type: 'WA_MOBILIZED',
          revealsHiddenInfo: false,
          alliancePlayerId: frame.playerId,
          cardId,
        });
        frame.stage = 'HUB';
        return;
      }

      // TRAIN
      discardCard(state, frame.playerId, cardId, 'HAND', registry, events);
      if (wa.warriorSupply > 0) {
        wa.warriorSupply -= 1;
        wa.officers += 1;
      }
      events.push({
        seq: state.meta.seq,
        type: 'WA_TRAINED',
        revealsHiddenInfo: false,
        alliancePlayerId: frame.playerId,
        cardId,
      });
      frame.stage = 'HUB';
      return;
    }

    case 'WA_EVENING': {
      if (frame.stage === 'HUB') {
        const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
        if (opt === 'DONE') {
          frame.opsRemaining = 0;
          return;
        }
        frame.opsRemaining -= 1;
        if (opt === 'MOVE') frame.stage = 'MOVE';
        else if (opt === 'BATTLE') frame.stage = 'BATTLE_CLEARING';
        else if (opt === 'RECRUIT') frame.stage = 'RECRUIT';
        else if (opt === 'ORGANIZE') frame.stage = 'ORGANIZE';
        return;
      }

      if (frame.stage === 'MOVE') {
        const mv = input as Extract<DecisionInput, { kind: 'CHOOSE_MOVE' }>;
        frame.stage = 'HUB';
        state.execStack.push({
          kind: 'ACTION_MOVE',
          playerId: frame.playerId,
          from: mv.from,
          to: mv.to,
          count: mv.count,
        });
        return;
      }

      if (frame.stage === 'RECRUIT') {
        const cId = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
          .locationId as ClearingId;
        placeWarriorsFromSupply(state, frame.playerId, cId, 1, registry, events);
        frame.stage = 'HUB';
        return;
      }

      if (frame.stage === 'ORGANIZE') {
        const cId = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
          .locationId as ClearingId;
        const clearing = state.board.clearings[cId];
        const w = clearing.warriors.ALLIANCE ?? 0;
        if (w > 0) {
          if (w === 1) delete clearing.warriors.ALLIANCE;
          else clearing.warriors.ALLIANCE = w - 1;
          wa.warriorSupply += 1;
          const placedBefore = 10 - wa.sympathyRemaining;
          const vpGain = ALLIANCE_SYMPATHY_TRACK[placedBefore]?.vp ?? 0;
          placeToken(state, frame.playerId, cId, 'ALLIANCE_SYMPATHY', 1, registry, events);
          scoreVp(state, frame.playerId, vpGain, 'WA_ORGANIZE', events);
          events.push({
            seq: state.meta.seq,
            type: 'WA_ORGANIZED',
            revealsHiddenInfo: false,
            alliancePlayerId: frame.playerId,
            clearingId: cId,
            vpGained: vpGain,
          });
        }
        frame.stage = 'HUB';
        return;
      }

      if (frame.stage === 'BATTLE_CLEARING') {
        frame.clearingId = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
          .locationId as ClearingId;
        frame.stage = 'BATTLE_DEFENDER';
        return;
      }

      // BATTLE_DEFENDER
      const defenderId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      const cId = frame.clearingId!;
      frame.clearingId = undefined;
      frame.stage = 'HUB';
      const ctx: BattleContext = {
        battleId: `battle_${state.meta.seq}`,
        clearingId: cId,
        attackerPlayerId: frame.playerId,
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
      state.execStack.push({ kind: 'ACTION_BATTLE', ctx });
      return;
    }
  }
}
