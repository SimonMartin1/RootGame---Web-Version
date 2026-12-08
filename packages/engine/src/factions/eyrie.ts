import { ALL_CLEARING_IDS, AUTUMN_MAP } from '../data/autumnMap.js';
import { getCardDef } from '../data/cards.js';
import { EYRIE_LEADERS, EYRIE_ROOST_TRACK } from '../data/factions.js';
import type { AllowedMoveSpec, DecisionInput, OptionItem } from '../types/decisions.js';
import type { DomainEvent } from '../types/events.js';
import type { BattleContext, Frame } from '../types/frames.js';
import type {
  CardId,
  ClearingId,
  EyrieDecreeColumn,
  EyrieLeaderId,
  PlayerId,
  Suit,
} from '../types/ids.js';
import type { DecreeEntry, GameState } from '../types/state.js';
import { executeCraftCard, getCraftableCardIds } from '../core/craft.js';
import { cardMatchesSuit, HookRegistry } from '../core/hooks.js';
import {
  drawCards,
  placeBuilding,
  placeWarriorsFromSupply,
  routeDiscardedCard,
  scoreVp,
} from '../core/primitives.js';
import { calculateRule } from '../core/rule.js';
import {
  buildSharedDaylightCardOptions,
  getClearingEnemiesForPlayer,
  handleSharedDaylightChoice,
} from './marquise.js';

const DECREE_COLUMNS: readonly EyrieDecreeColumn[] = ['RECRUIT', 'MOVE', 'BATTLE', 'BUILD'];

export function getDecreeEntrySuit(entry: DecreeEntry): Suit {
  return entry.kind === 'VIZIER' ? 'BIRD' : getCardDef(entry.cardId).suit;
}

export function getLegalDecreeRecruitClearings(
  state: GameState,
  playerId: PlayerId,
  suit: Suit,
  registry: HookRegistry,
): ClearingId[] {
  const eyrie = state.factions.eyrie;
  if (!eyrie) return [];
  const needed = eyrie.currentLeader === 'CHARISMATIC' ? 2 : 1;
  if (eyrie.warriorSupply < needed) return [];

  const res: ClearingId[] = [];
  for (const cId of ALL_CLEARING_IDS) {
    if (!cardMatchesSuit(suit, AUTUMN_MAP.clearings[cId].suit)) continue;
    const hasRoost = state.board.clearings[cId].slots.some(
      (s) => s.kind === 'BUILDING' && s.type === 'EYRIE_ROOST',
    );
    if (!hasRoost) continue;
    if (
      registry.canPlacePiece({
        state,
        actorPlayerId: playerId,
        actorFaction: 'EYRIE',
        clearingId: cId,
        pieceKind: 'WARRIOR',
      })
    ) {
      res.push(cId);
    }
  }
  return res;
}

export function getLegalDecreeMoves(
  state: GameState,
  playerId: PlayerId,
  suit: Suit,
  registry: HookRegistry,
): AllowedMoveSpec[] {
  const moves: AllowedMoveSpec[] = [];
  for (const from of ALL_CLEARING_IDS) {
    if (!cardMatchesSuit(suit, AUTUMN_MAP.clearings[from].suit)) continue;
    const count = state.board.clearings[from].warriors.EYRIE ?? 0;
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

export function getLegalDecreeBattleClearings(
  state: GameState,
  playerId: PlayerId,
  suit: Suit,
): ClearingId[] {
  const res: ClearingId[] = [];
  for (const cId of ALL_CLEARING_IDS) {
    if (!cardMatchesSuit(suit, AUTUMN_MAP.clearings[cId].suit)) continue;
    if ((state.board.clearings[cId].warriors.EYRIE ?? 0) <= 0) continue;
    if (getClearingEnemiesForPlayer(state, cId, playerId).length > 0) {
      res.push(cId);
    }
  }
  return res;
}

export function getLegalDecreeBuildClearings(
  state: GameState,
  playerId: PlayerId,
  suit: Suit,
  registry: HookRegistry,
): ClearingId[] {
  const eyrie = state.factions.eyrie;
  if (!eyrie || eyrie.roostsRemaining <= 0) return [];
  const res: ClearingId[] = [];
  for (const cId of ALL_CLEARING_IDS) {
    if (!cardMatchesSuit(suit, AUTUMN_MAP.clearings[cId].suit)) continue;
    const clearing = state.board.clearings[cId];
    if (!clearing.slots.some((s) => s.kind === 'EMPTY')) continue;
    if (clearing.slots.some((s) => s.kind === 'BUILDING' && s.type === 'EYRIE_ROOST')) continue;
    if (calculateRule(state, cId, registry).rulerId !== playerId) continue;
    if (
      registry.canPlacePiece({
        state,
        actorPlayerId: playerId,
        actorFaction: 'EYRIE',
        clearingId: cId,
        pieceKind: 'BUILDING',
        buildingType: 'EYRIE_ROOST',
      })
    ) {
      res.push(cId);
    }
  }
  return res;
}

export function canResolveDecreeEntry(
  state: GameState,
  playerId: PlayerId,
  column: EyrieDecreeColumn,
  suit: Suit,
  registry: HookRegistry,
): boolean {
  switch (column) {
    case 'RECRUIT':
      return getLegalDecreeRecruitClearings(state, playerId, suit, registry).length > 0;
    case 'MOVE':
      return getLegalDecreeMoves(state, playerId, suit, registry).length > 0;
    case 'BATTLE':
      return getLegalDecreeBattleClearings(state, playerId, suit).length > 0;
    case 'BUILD':
      return getLegalDecreeBuildClearings(state, playerId, suit, registry).length > 0;
  }
}

function getNewRoostCandidateClearings(
  state: GameState,
  playerId: PlayerId,
  registry: HookRegistry,
): ClearingId[] {
  const candidates: Array<{ cId: ClearingId; totalWarriors: number }> = [];
  for (const cId of ALL_CLEARING_IDS) {
    const clearing = state.board.clearings[cId];
    if (!clearing.slots.some((s) => s.kind === 'EMPTY')) continue;
    if (
      !registry.canPlacePiece({
        state,
        actorPlayerId: playerId,
        actorFaction: 'EYRIE',
        clearingId: cId,
        pieceKind: 'BUILDING',
        buildingType: 'EYRIE_ROOST',
      })
    ) {
      continue;
    }
    let totalWarriors = 0;
    for (const w of Object.values(clearing.warriors)) {
      totalWarriors += w ?? 0;
    }
    candidates.push({ cId, totalWarriors });
  }
  if (candidates.length === 0) return [];
  const minW = Math.min(...candidates.map((c) => c.totalWarriors));
  return candidates.filter((c) => c.totalWarriors === minW).map((c) => c.cId);
}

export function stepEyrieFrame(
  state: GameState,
  frame: Extract<
    Frame,
    | { kind: 'EYRIE_BIRDSONG' }
    | { kind: 'EYRIE_DAYLIGHT' }
    | { kind: 'EYRIE_DECREE_STEP' }
    | { kind: 'EYRIE_TURMOIL' }
    | { kind: 'EYRIE_EVENING' }
  >,
  registry: HookRegistry,
  events: DomainEvent[],
): 'CONTINUE' | 'WAIT_INPUT' {
  const eyrie = state.factions.eyrie!;
  const player = state.players[frame.playerId]!;

  switch (frame.kind) {
    case 'EYRIE_BIRDSONG': {
      if (frame.stage === 'EMPTY_DRAW') {
        if (player.hand.length === 0) {
          drawCards(state, frame.playerId, 1, 'HAND', registry, events);
        }
        frame.stage = 'ADD_CARD_1';
        return 'CONTINUE';
      }

      if (frame.stage === 'ADD_CARD_1') {
        if (player.hand.length === 0) {
          frame.stage = 'NEW_ROOST';
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_CARDS',
          playerId: frame.playerId,
          reason: 'EYRIE_DECREE_CARD',
          pool: [...player.hand],
          min: 1,
          max: 1,
          context: { step: 1 },
        };
        return 'WAIT_INPUT';
      }

      if (frame.stage === 'ADD_CARD_1_COL' || frame.stage === 'ADD_CARD_2_COL') {
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'EYRIE_DECREE_COLUMN',
          options: DECREE_COLUMNS.map((col) => ({ id: col, label: col })),
          context: { cardId: frame.pendingCardId },
        };
        return 'WAIT_INPUT';
      }

      if (frame.stage === 'ADD_CARD_2') {
        const pool = player.hand.filter((cId) => {
          if (state.turn.flags.eyrieBirdAddedToDecreeThisTurn && getCardDef(cId).suit === 'BIRD') {
            return false;
          }
          return true;
        });
        if (pool.length === 0) {
          frame.stage = 'NEW_ROOST';
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_CARDS',
          playerId: frame.playerId,
          reason: 'EYRIE_DECREE_CARD',
          pool,
          min: 0,
          max: 1,
          context: { step: 2 },
        };
        return 'WAIT_INPUT';
      }

      // stage === 'NEW_ROOST'
      if (eyrie.roostsRemaining < 7) {
        state.execStack.pop();
        return 'CONTINUE';
      }
      const candidates = getNewRoostCandidateClearings(state, frame.playerId, registry);
      if (candidates.length === 0) {
        state.execStack.pop();
        return 'CONTINUE';
      }
      if (candidates.length === 1) {
        const cId = candidates[0]!;
        placeBuilding(state, frame.playerId, cId, 'EYRIE_ROOST', registry, events);
        placeWarriorsFromSupply(state, frame.playerId, cId, 3, registry, events);
        state.execStack.pop();
        return 'CONTINUE';
      }
      state.pendingDecision = {
        kind: 'CHOOSE_LOCATION',
        playerId: frame.playerId,
        reason: 'EYRIE_NEW_ROOST',
        locationIds: candidates,
      };
      return 'WAIT_INPUT';
    }

    case 'EYRIE_DAYLIGHT': {
      if (frame.stage === 'CRAFT') {
        const craftable = getCraftableCardIds(state, frame.playerId);
        const shared = buildSharedDaylightCardOptions(state, frame.playerId);
        if (craftable.length === 0 && shared.length === 0) {
          frame.stage = 'RESOLVE_DECREE';
          frame.columnIndex = 0;
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'CRAFT_SELECT_CARD',
          options: [
            ...craftable.map((cId) => ({
              id: `CRAFT:${cId}`,
              label: `Craft ${getCardDef(cId).name}`,
            })),
            ...shared,
            { id: 'DONE', label: 'Start Decree Resolution' },
          ],
        };
        return 'WAIT_INPUT';
      }

      // stage === 'RESOLVE_DECREE'
      while (frame.columnIndex < DECREE_COLUMNS.length) {
        const col = DECREE_COLUMNS[frame.columnIndex]!;
        const unresolved = eyrie.decree[col].filter(
          (e) => !eyrie.resolvedDecreeEntryIds.includes(e.entryId),
        );
        if (unresolved.length === 0) {
          frame.columnIndex += 1;
          continue;
        }

        const playable = unresolved.filter((e) =>
          canResolveDecreeEntry(state, frame.playerId, col, getDecreeEntrySuit(e), registry),
        );

        if (playable.length === 0) {
          state.execStack.push({
            kind: 'EYRIE_TURMOIL',
            playerId: frame.playerId,
            stage: 'EXECUTE',
          });
          return 'CONTINUE';
        }

        const uniqueSuits = new Set(playable.map((e) => getDecreeEntrySuit(e)));
        if (playable.length === 1 || uniqueSuits.size === 1) {
          const picked = playable[0]!;
          state.execStack.push({
            kind: 'EYRIE_DECREE_STEP',
            playerId: frame.playerId,
            column: col,
            entryId: picked.entryId,
            suit: getDecreeEntrySuit(picked),
            stage: 'SELECT_CLEARING',
          });
          return 'CONTINUE';
        }

        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'EYRIE_DECREE_SELECT_ENTRY',
          options: playable.map((e) => ({
            id: e.entryId,
            label: `${col}: ${getDecreeEntrySuit(e)} (${e.kind === 'VIZIER' ? 'Vizier' : getCardDef(e.cardId).name})`,
          })),
        };
        return 'WAIT_INPUT';
      }

      // All 4 Decree columns resolved!
      state.execStack.pop();
      return 'CONTINUE';
    }

    case 'EYRIE_DECREE_STEP': {
      const col = frame.column;
      if (col === 'RECRUIT') {
        const clearings = getLegalDecreeRecruitClearings(state, frame.playerId, frame.suit, registry);
        if (clearings.length === 0) {
          state.execStack.push({ kind: 'EYRIE_TURMOIL', playerId: frame.playerId, stage: 'EXECUTE' });
          return 'CONTINUE';
        }
        const amount = eyrie.currentLeader === 'CHARISMATIC' ? 2 : 1;
        if (clearings.length === 1) {
          placeWarriorsFromSupply(state, frame.playerId, clearings[0]!, amount, registry, events);
          eyrie.resolvedDecreeEntryIds.push(frame.entryId);
          state.execStack.pop();
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_LOCATION',
          playerId: frame.playerId,
          reason: 'EYRIE_DECREE_RECRUIT',
          locationIds: clearings,
        };
        return 'WAIT_INPUT';
      }

      if (col === 'MOVE') {
        const moves = getLegalDecreeMoves(state, frame.playerId, frame.suit, registry);
        if (moves.length === 0) {
          state.execStack.push({ kind: 'EYRIE_TURMOIL', playerId: frame.playerId, stage: 'EXECUTE' });
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_MOVE',
          playerId: frame.playerId,
          reason: 'EYRIE_DECREE_MOVE',
          allowedMoves: moves,
        };
        return 'WAIT_INPUT';
      }

      if (col === 'BATTLE') {
        if (!frame.clearingId) {
          const clearings = getLegalDecreeBattleClearings(state, frame.playerId, frame.suit);
          if (clearings.length === 0) {
            state.execStack.push({
              kind: 'EYRIE_TURMOIL',
              playerId: frame.playerId,
              stage: 'EXECUTE',
            });
            return 'CONTINUE';
          }
          if (clearings.length === 1) {
            frame.clearingId = clearings[0]!;
            frame.stage = 'SELECT_DEFENDER';
          } else {
            state.pendingDecision = {
              kind: 'CHOOSE_LOCATION',
              playerId: frame.playerId,
              reason: 'EYRIE_DECREE_BATTLE_CLEARING',
              locationIds: clearings,
            };
            return 'WAIT_INPUT';
          }
        }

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
          eyrie.resolvedDecreeEntryIds.push(frame.entryId);
          state.execStack.pop();
          state.execStack.push({ kind: 'ACTION_BATTLE', ctx });
          return 'CONTINUE';
        }

        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'EYRIE_DECREE_BATTLE_DEFENDER',
          options: enemies.map((eId) => ({
            id: eId,
            label: `Attack ${state.players[eId]!.faction}`,
          })),
        };
        return 'WAIT_INPUT';
      }

      // col === 'BUILD'
      const clearings = getLegalDecreeBuildClearings(state, frame.playerId, frame.suit, registry);
      if (clearings.length === 0) {
        state.execStack.push({ kind: 'EYRIE_TURMOIL', playerId: frame.playerId, stage: 'EXECUTE' });
        return 'CONTINUE';
      }
      if (clearings.length === 1) {
        placeBuilding(state, frame.playerId, clearings[0]!, 'EYRIE_ROOST', registry, events);
        eyrie.resolvedDecreeEntryIds.push(frame.entryId);
        state.execStack.pop();
        return 'CONTINUE';
      }
      state.pendingDecision = {
        kind: 'CHOOSE_LOCATION',
        playerId: frame.playerId,
        reason: 'EYRIE_DECREE_BUILD',
        locationIds: clearings,
      };
      return 'WAIT_INPUT';
    }

    case 'EYRIE_TURMOIL': {
      if (frame.stage === 'EXECUTE') {
        // Unwind any EYRIE_DECREE_STEP and EYRIE_DAYLIGHT frames directly below this frame
        state.execStack.pop();
        while (state.execStack.length > 0) {
          const below = state.execStack[state.execStack.length - 1]!;
          if (below.kind === 'EYRIE_DECREE_STEP' || below.kind === 'EYRIE_DAYLIGHT') {
            state.execStack.pop();
          } else {
            break;
          }
        }
        state.execStack.push(frame);

        // 1. Humiliate: -1 VP per Bird card + Vizier in Decree (min 0)
        let birdCount = 0;
        const purgedCardIds: CardId[] = [];
        for (const col of DECREE_COLUMNS) {
          for (const entry of eyrie.decree[col]) {
            if (entry.kind === 'VIZIER') {
              birdCount += 1;
            } else {
              if (getCardDef(entry.cardId).suit === 'BIRD') birdCount += 1;
              purgedCardIds.push(entry.cardId);
            }
          }
          eyrie.decree[col] = [];
        }
        eyrie.resolvedDecreeEntryIds = [];

        let vpLost = 0;
        if (player.vp !== null && birdCount > 0) {
          vpLost = Math.min(player.vp, birdCount);
          player.vp -= vpLost;
        }

        // 2. Purge: route all Decree cards to discard / availableDominance
        for (const cId of purgedCardIds) {
          events.push({
            seq: state.meta.seq,
            type: 'CARD_DISCARDED',
            revealsHiddenInfo: false,
            playerId: frame.playerId,
            cardId: cId,
            from: 'DECREE',
          });
          routeDiscardedCard(state, cId, registry, events);
        }

        events.push({
          seq: state.meta.seq,
          type: 'EYRIE_TURMOIL',
          revealsHiddenInfo: false,
          playerId: frame.playerId,
          birdCount,
          vpLost,
          purgedCardIds,
        });

        // 3. Depose
        if (eyrie.availableLeaders.length === 0) {
          eyrie.availableLeaders = ['BUILDER', 'CHARISMATIC', 'COMMANDER', 'DESPOT'];
        }
        frame.stage = 'CHOOSE_LEADER';
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'EYRIE_TURMOIL_CHOOSE_LEADER',
          options: eyrie.availableLeaders.map((lId) => ({
            id: lId,
            label: EYRIE_LEADERS[lId].name,
          })),
        };
        return 'WAIT_INPUT';
      }

      state.execStack.pop();
      return 'CONTINUE';
    }

    case 'EYRIE_EVENING': {
      const roostsOnMap = 7 - eyrie.roostsRemaining;
      if (roostsOnMap > 0) {
        const vpGain = EYRIE_ROOST_TRACK[roostsOnMap - 1]!.vp;
        scoreVp(state, frame.playerId, vpGain, 'EYRIE_EVENING_ROOSTS', events);
      }
      let drawBonus = 0;
      for (let i = 0; i < roostsOnMap; i++) {
        drawBonus += EYRIE_ROOST_TRACK[i]!.drawBonus;
      }
      drawCards(state, frame.playerId, 1 + drawBonus, 'HAND', registry, events);
      state.execStack.pop();
      return 'CONTINUE';
    }
  }
}

export function handleEyrieInput(
  state: GameState,
  frame: Extract<
    Frame,
    | { kind: 'EYRIE_BIRDSONG' }
    | { kind: 'EYRIE_DAYLIGHT' }
    | { kind: 'EYRIE_DECREE_STEP' }
    | { kind: 'EYRIE_TURMOIL' }
  >,
  input: DecisionInput,
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  const eyrie = state.factions.eyrie!;
  const player = state.players[frame.playerId]!;

  switch (frame.kind) {
    case 'EYRIE_BIRDSONG': {
      if (frame.stage === 'ADD_CARD_1') {
        const cardId = (input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>).cardIds[0]!;
        frame.pendingCardId = cardId;
        frame.stage = 'ADD_CARD_1_COL';
        return;
      }
      if (frame.stage === 'ADD_CARD_1_COL' || frame.stage === 'ADD_CARD_2_COL') {
        const col = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>)
          .optionId as EyrieDecreeColumn;
        const cardId = frame.pendingCardId!;
        const idx = player.hand.indexOf(cardId);
        if (idx !== -1) player.hand.splice(idx, 1);

        eyrie.decree[col].push({
          entryId: `dec_${state.meta.seq}_${cardId}`,
          kind: 'CARD',
          cardId,
        });
        if (getCardDef(cardId).suit === 'BIRD') {
          state.turn.flags.eyrieBirdAddedToDecreeThisTurn = true;
        }
        events.push({
          seq: state.meta.seq,
          type: 'EYRIE_DECREE_ADDED',
          revealsHiddenInfo: false,
          playerId: frame.playerId,
          column: col,
          cardId,
        });

        frame.pendingCardId = undefined;
        frame.stage = frame.stage === 'ADD_CARD_1_COL' ? 'ADD_CARD_2' : 'NEW_ROOST';
        return;
      }
      if (frame.stage === 'ADD_CARD_2') {
        const cardIds = (input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>).cardIds;
        if (cardIds.length === 0) {
          frame.stage = 'NEW_ROOST';
          return;
        }
        frame.pendingCardId = cardIds[0]!;
        frame.stage = 'ADD_CARD_2_COL';
        return;
      }
      if (frame.stage === 'NEW_ROOST') {
        const cId = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
          .locationId as ClearingId;
        placeBuilding(state, frame.playerId, cId, 'EYRIE_ROOST', registry, events);
        placeWarriorsFromSupply(state, frame.playerId, cId, 3, registry, events);
        state.execStack.pop();
        return;
      }
      return;
    }

    case 'EYRIE_DAYLIGHT': {
      const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      if (frame.stage === 'CRAFT') {
        if (opt === 'DONE') {
          frame.stage = 'RESOLVE_DECREE';
          frame.columnIndex = 0;
          return;
        }
        if (opt.startsWith('CRAFT:')) {
          const cardId = opt.replace(/^CRAFT:/, '');
          executeCraftCard(state, frame.playerId, cardId, registry, events);
          return;
        }
        handleSharedDaylightChoice(state, frame.playerId, opt, registry, events);
        return;
      }

      // EYRIE_DECREE_SELECT_ENTRY
      const col = DECREE_COLUMNS[frame.columnIndex]!;
      const entry = eyrie.decree[col].find((e) => e.entryId === opt)!;
      state.execStack.push({
        kind: 'EYRIE_DECREE_STEP',
        playerId: frame.playerId,
        column: col,
        entryId: entry.entryId,
        suit: getDecreeEntrySuit(entry),
        stage: 'SELECT_CLEARING',
      });
      return;
    }

    case 'EYRIE_DECREE_STEP': {
      if (frame.column === 'RECRUIT') {
        const cId = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
          .locationId as ClearingId;
        const amount = eyrie.currentLeader === 'CHARISMATIC' ? 2 : 1;
        placeWarriorsFromSupply(state, frame.playerId, cId, amount, registry, events);
        eyrie.resolvedDecreeEntryIds.push(frame.entryId);
        state.execStack.pop();
        return;
      }

      if (frame.column === 'MOVE') {
        const mv = input as Extract<DecisionInput, { kind: 'CHOOSE_MOVE' }>;
        eyrie.resolvedDecreeEntryIds.push(frame.entryId);
        state.execStack.pop();
        state.execStack.push({
          kind: 'ACTION_MOVE',
          playerId: frame.playerId,
          from: mv.from,
          to: mv.to,
          count: mv.count,
        });
        return;
      }

      if (frame.column === 'BATTLE') {
        if (input.kind === 'CHOOSE_LOCATION') {
          frame.clearingId = input.locationId as ClearingId;
          frame.stage = 'SELECT_DEFENDER';
          return;
        }
        const defenderId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
        const ctx: BattleContext = {
          battleId: `battle_${state.meta.seq}`,
          clearingId: frame.clearingId!,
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
        eyrie.resolvedDecreeEntryIds.push(frame.entryId);
        state.execStack.pop();
        state.execStack.push({ kind: 'ACTION_BATTLE', ctx });
        return;
      }

      // BUILD
      const cId = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
        .locationId as ClearingId;
      placeBuilding(state, frame.playerId, cId, 'EYRIE_ROOST', registry, events);
      eyrie.resolvedDecreeEntryIds.push(frame.entryId);
      state.execStack.pop();
      return;
    }

    case 'EYRIE_TURMOIL': {
      const leaderId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>)
        .optionId as EyrieLeaderId;
      eyrie.currentLeader = leaderId;
      eyrie.availableLeaders = eyrie.availableLeaders.filter((l) => l !== leaderId);
      const [col1, col2] = EYRIE_LEADERS[leaderId].viziers;
      eyrie.decree[col1].push({ entryId: `vizier_${state.meta.seq}_1`, kind: 'VIZIER' });
      eyrie.decree[col2].push({ entryId: `vizier_${state.meta.seq}_2`, kind: 'VIZIER' });
      events.push({
        seq: state.meta.seq,
        type: 'EYRIE_LEADER_CHOSEN',
        revealsHiddenInfo: false,
        playerId: frame.playerId,
        leaderId,
      });
      state.execStack.pop();
      return;
    }
  }
}
