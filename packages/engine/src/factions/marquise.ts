import { ALL_CLEARING_IDS, AUTUMN_MAP } from '../data/autumnMap.js';
import { getCardDef } from '../data/cards.js';
import { MARQUISE_BUILDING_TRACK } from '../data/factions.js';
import type { AllowedMoveSpec, DecisionInput, OptionItem } from '../types/decisions.js';
import type { DomainEvent } from '../types/events.js';
import type { BattleContext, Frame } from '../types/frames.js';
import type { BuildingType, CardId, ClearingId, PlayerId } from '../types/ids.js';
import type { GameState } from '../types/state.js';
import { canCraftCard, executeCraftCard, getCraftableCardIds } from '../core/craft.js';
import { cardMatchesSuit, HookRegistry } from '../core/hooks.js';
import {
  drawCards,
  discardCard,
  placeBuilding,
  placeToken,
  placeWarriorsFromSupply,
  removeWoodToken,
  scoreVp,
} from '../core/primitives.js';
import { calculateRule } from '../core/rule.js';

export type MarquiseBuildingType =
  | 'MARQUISE_SAWMILL'
  | 'MARQUISE_WORKSHOP'
  | 'MARQUISE_RECRUITER';

export function findMarquiseConnectedWood(
  state: GameState,
  targetClearingId: ClearingId,
  marquisePlayerId: PlayerId,
  registry: HookRegistry,
): { connectedClearings: ClearingId[]; totalWood: number } {
  if (calculateRule(state, targetClearingId, registry).rulerId !== marquisePlayerId) {
    return { connectedClearings: [], totalWood: 0 };
  }

  const visited = new Set<ClearingId>([targetClearingId]);
  const queue: ClearingId[] = [targetClearingId];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const neighbor of AUTUMN_MAP.clearings[cur].paths) {
      if (visited.has(neighbor)) continue;
      if (calculateRule(state, neighbor, registry).rulerId === marquisePlayerId) {
        visited.add(neighbor);
        queue.push(neighbor);
      }
    }
  }

  const connectedClearings = [...visited];
  let totalWood = 0;
  for (const cId of connectedClearings) {
    totalWood += state.board.clearings[cId].tokens.MARQUISE_WOOD ?? 0;
  }
  return { connectedClearings, totalWood };
}

export interface LegalMarquiseBuild {
  clearingId: ClearingId;
  buildingType: MarquiseBuildingType;
  woodCost: number;
  vpReward: number;
  connectedClearings: ClearingId[];
}

export function getLegalMarquiseBuilds(
  state: GameState,
  marquisePlayerId: PlayerId,
  registry: HookRegistry,
): LegalMarquiseBuild[] {
  const mq = state.factions.marquise;
  if (!mq) return [];
  const results: LegalMarquiseBuild[] = [];

  for (const cId of ALL_CLEARING_IDS) {
    const clearing = state.board.clearings[cId];
    if (!clearing.slots.some((s) => s.kind === 'EMPTY')) continue;
    if (calculateRule(state, cId, registry).rulerId !== marquisePlayerId) continue;

    const { connectedClearings, totalWood } = findMarquiseConnectedWood(
      state,
      cId,
      marquisePlayerId,
      registry,
    );

    const specs: Array<{
      buildingType: MarquiseBuildingType;
      remaining: number;
      vpKey: 'sawmillVp' | 'workshopVp' | 'recruiterVp';
    }> = [
      {
        buildingType: 'MARQUISE_SAWMILL',
        remaining: mq.buildingsRemaining.sawmill,
        vpKey: 'sawmillVp',
      },
      {
        buildingType: 'MARQUISE_WORKSHOP',
        remaining: mq.buildingsRemaining.workshop,
        vpKey: 'workshopVp',
      },
      {
        buildingType: 'MARQUISE_RECRUITER',
        remaining: mq.buildingsRemaining.recruiter,
        vpKey: 'recruiterVp',
      },
    ];

    for (const spec of specs) {
      if (spec.remaining <= 0) continue;
      const trackCol = MARQUISE_BUILDING_TRACK[6 - spec.remaining]!;
      if (totalWood >= trackCol.woodCost) {
        results.push({
          clearingId: cId,
          buildingType: spec.buildingType,
          woodCost: trackCol.woodCost,
          vpReward: trackCol[spec.vpKey],
          connectedClearings,
        });
      }
    }
  }
  return results;
}

export function getLegalMarquiseMoves(
  state: GameState,
  marquisePlayerId: PlayerId,
  registry: HookRegistry,
): AllowedMoveSpec[] {
  const moves: AllowedMoveSpec[] = [];
  for (const from of ALL_CLEARING_IDS) {
    const count = state.board.clearings[from].warriors.MARQUISE ?? 0;
    if (count <= 0) continue;
    const ruleFrom = calculateRule(state, from, registry).rulerId === marquisePlayerId;
    for (const to of AUTUMN_MAP.clearings[from].paths) {
      const ruleTo = calculateRule(state, to, registry).rulerId === marquisePlayerId;
      if (ruleFrom || ruleTo) {
        moves.push({ from, to, minCount: 1, maxCount: count });
      }
    }
  }
  return moves;
}

export function getClearingEnemiesForPlayer(
  state: GameState,
  clearingId: ClearingId,
  attackerId: PlayerId,
): PlayerId[] {
  const clearing = state.board.clearings[clearingId];
  const enemies: PlayerId[] = [];
  for (const other of Object.values(state.players)) {
    if (other.id === attackerId) continue;
    let hasPiece = false;
    if (other.faction === 'VAGABOND') {
      hasPiece = state.board.vagabondLocation === clearingId;
    } else {
      if ((clearing.warriors[other.faction] ?? 0) > 0) hasPiece = true;
      if (clearing.slots.some((s) => s.kind === 'BUILDING' && s.owner === other.id)) hasPiece = true;
      if (other.faction === 'MARQUISE') {
        if ((clearing.tokens.MARQUISE_WOOD ?? 0) > 0 || (clearing.tokens.MARQUISE_KEEP ?? 0) > 0) {
          hasPiece = true;
        }
      } else if (other.faction === 'ALLIANCE') {
        if ((clearing.tokens.ALLIANCE_SYMPATHY ?? 0) > 0) hasPiece = true;
      }
    }
    if (hasPiece) enemies.push(other.id);
  }
  return enemies;
}

function getBattleableClearingsForMarquise(state: GameState, playerId: PlayerId): ClearingId[] {
  const clearings: ClearingId[] = [];
  for (const cId of ALL_CLEARING_IDS) {
    if ((state.board.clearings[cId].warriors.MARQUISE ?? 0) <= 0) continue;
    if (getClearingEnemiesForPlayer(state, cId, playerId).length > 0) {
      clearings.push(cId);
    }
  }
  return clearings;
}

function getOverworkClearings(state: GameState, playerId: PlayerId): ClearingId[] {
  const mq = state.factions.marquise;
  if (!mq || mq.woodSupply <= 0) return [];
  const hand = state.players[playerId]!.hand;
  const clearings: ClearingId[] = [];
  for (const cId of ALL_CLEARING_IDS) {
    const hasSawmill = state.board.clearings[cId].slots.some(
      (s) => s.kind === 'BUILDING' && s.type === 'MARQUISE_SAWMILL',
    );
    if (!hasSawmill) continue;
    const suit = AUTUMN_MAP.clearings[cId].suit;
    if (hand.some((c) => cardMatchesSuit(getCardDef(c).suit, suit))) {
      clearings.push(cId);
    }
  }
  return clearings;
}

export function getMarquiseSawmillClearings(state: GameState): ClearingId[] {
  const res: ClearingId[] = [];
  for (const cId of ALL_CLEARING_IDS) {
    for (const s of state.board.clearings[cId].slots) {
      if (s.kind === 'BUILDING' && s.type === 'MARQUISE_SAWMILL') {
        res.push(cId);
      }
    }
  }
  return res;
}

function getMarquiseRecruiterClearings(state: GameState): ClearingId[] {
  const res: ClearingId[] = [];
  for (const cId of ALL_CLEARING_IDS) {
    for (const s of state.board.clearings[cId].slots) {
      if (s.kind === 'BUILDING' && s.type === 'MARQUISE_RECRUITER') {
        res.push(cId);
      }
    }
  }
  return res;
}

export function buildSharedDaylightCardOptions(
  state: GameState,
  playerId: PlayerId,
): OptionItem[] {
  const options: OptionItem[] = [];
  const player = state.players[playerId]!;

  // Tax Collector (1/turn)
  if (
    player.craftedCards.some((c) => c.startsWith('tax_collector_')) &&
    !state.turn.flags.usedPersistentCards.includes('TAX_COLLECTOR') &&
    player.faction !== 'VAGABOND'
  ) {
    const hasWarrior = ALL_CLEARING_IDS.some(
      (cId) => (state.board.clearings[cId].warriors[player.faction] ?? 0) > 0,
    );
    if (hasWarrior) {
      options.push({ id: 'PERSISTENT:TAX_COLLECTOR', label: 'Use Tax Collector (-1 warrior, +1 card)' });
    }
  }

  // Codebreakers (1/turn)
  if (
    player.craftedCards.some((c) => c.startsWith('codebreakers_')) &&
    !state.turn.flags.usedPersistentCards.includes('CODEBREAKERS')
  ) {
    const hasTarget = Object.values(state.players).some(
      (other) => other.id !== playerId && other.hand.length > 0,
    );
    if (hasTarget) {
      options.push({ id: 'PERSISTENT:CODEBREAKERS', label: 'Use Codebreakers (view hand)' });
    }
  }

  // Dominance activation (>=10 VP, 3-4 players)
  if (player.vp !== null && player.vp >= 10 && state.meta.playerCount >= 3) {
    for (const cId of player.hand) {
      const def = getCardDef(cId);
      if (def.kind === 'DOMINANCE') {
        options.push({
          id: `ACTIVATE_DOM:${cId}`,
          label: `Activate ${def.name}`,
        });
      }
    }
  }

  // Take Dominance from availableDominance
  if (state.zones.availableDominance.length > 0) {
    const canTake = state.zones.availableDominance.some((domId) => {
      const domSuit = getCardDef(domId).suit;
      return player.hand.some((hId) => cardMatchesSuit(getCardDef(hId).suit, domSuit));
    });
    if (canTake) {
      options.push({ id: 'TAKE_DOMINANCE', label: 'Take an Available Dominance card' });
    }
  }

  return options;
}

export function stepMarquiseFrame(
  state: GameState,
  frame: Extract<
    Frame,
    | { kind: 'MARQUISE_BIRDSONG' }
    | { kind: 'MARQUISE_DAYLIGHT' }
    | { kind: 'MARQUISE_MARCH' }
    | { kind: 'MARQUISE_RECRUIT' }
    | { kind: 'MARQUISE_BUILD' }
    | { kind: 'MARQUISE_OVERWORK' }
    | { kind: 'MARQUISE_BATTLE_SELECT' }
    | { kind: 'MARQUISE_EVENING' }
  >,
  registry: HookRegistry,
  events: DomainEvent[],
): 'CONTINUE' | 'WAIT_INPUT' {
  const mq = state.factions.marquise!;

  switch (frame.kind) {
    case 'MARQUISE_BIRDSONG': {
      const rem = frame.remainingSawmillClearings;
      if (rem.length === 0 || mq.woodSupply === 0) {
        state.execStack.pop();
        return 'CONTINUE';
      }
      if (mq.woodSupply >= rem.length) {
        for (const cId of rem) {
          placeToken(state, frame.playerId, cId, 'MARQUISE_WOOD', 1, registry, events);
        }
        state.execStack.pop();
        return 'CONTINUE';
      }
      const uniqueClearings = [...new Set(rem)];
      state.pendingDecision = {
        kind: 'CHOOSE_LOCATION',
        playerId: frame.playerId,
        reason: 'MARQUISE_WOOD_PLACEMENT',
        locationIds: uniqueClearings,
      };
      return 'WAIT_INPUT';
    }

    case 'MARQUISE_DAYLIGHT': {
      if (frame.stage === 'CRAFT') {
        const craftable = getCraftableCardIds(state, frame.playerId);
        if (craftable.length === 0) {
          frame.stage = 'ACTIONS';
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
            { id: 'DONE', label: 'Finish Crafting' },
          ],
        };
        return 'WAIT_INPUT';
      }

      // stage === 'ACTIONS'
      const options: OptionItem[] = [];
      if (state.turn.flags.marquiseActionsRemaining > 0) {
        if (getBattleableClearingsForMarquise(state, frame.playerId).length > 0) {
          options.push({ id: 'BATTLE', label: 'Battle' });
        }
        if (getLegalMarquiseMoves(state, frame.playerId, registry).length > 0) {
          options.push({ id: 'MARCH', label: 'March (up to 2 moves)' });
        }
        if (
          !state.turn.flags.marquiseRecruitedThisTurn &&
          mq.warriorSupply > 0 &&
          getMarquiseRecruiterClearings(state).length > 0
        ) {
          options.push({ id: 'RECRUIT', label: 'Recruit' });
        }
        if (getLegalMarquiseBuilds(state, frame.playerId, registry).length > 0) {
          options.push({ id: 'BUILD', label: 'Build' });
        }
        if (getOverworkClearings(state, frame.playerId).length > 0) {
          options.push({ id: 'OVERWORK', label: 'Overwork' });
        }
      }

      // Hawks for Hire (spend Bird card for +1 action)
      for (const cId of state.players[frame.playerId]!.hand) {
        const def = getCardDef(cId);
        if (def.suit === 'BIRD') {
          options.push({ id: `HAWKS:${cId}`, label: `Hawks for Hire (${def.name}: +1 action)` });
        }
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
        reason: 'DAYLIGHT_ACTION_HUB',
        options,
        context: { actionsRemaining: state.turn.flags.marquiseActionsRemaining },
      };
      return 'WAIT_INPUT';
    }

    case 'MARQUISE_MARCH': {
      const moves = getLegalMarquiseMoves(state, frame.playerId, registry);
      if (moves.length === 0 || frame.movesRemaining === 0) {
        state.execStack.pop();
        return 'CONTINUE';
      }
      if (frame.movesRemaining === 1) {
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'MARQUISE_MARCH_MOVE',
          options: [
            { id: 'SECOND_MOVE', label: 'Perform 2nd Move' },
            { id: 'DONE', label: 'Finish March' },
          ],
        };
        return 'WAIT_INPUT';
      }
      state.pendingDecision = {
        kind: 'CHOOSE_MOVE',
        playerId: frame.playerId,
        reason: 'MARQUISE_MARCH_MOVE',
        allowedMoves: moves,
      };
      return 'WAIT_INPUT';
    }

    case 'MARQUISE_RECRUIT': {
      const rem = frame.remainingRecruiterClearings;
      if (rem.length === 0 || mq.warriorSupply === 0) {
        state.execStack.pop();
        return 'CONTINUE';
      }
      if (mq.warriorSupply >= rem.length) {
        for (const cId of rem) {
          placeWarriorsFromSupply(state, frame.playerId, cId, 1, registry, events);
        }
        state.execStack.pop();
        return 'CONTINUE';
      }
      state.pendingDecision = {
        kind: 'CHOOSE_LOCATION',
        playerId: frame.playerId,
        reason: 'MARQUISE_RECRUIT_PLACEMENT',
        locationIds: [...new Set(rem)],
      };
      return 'WAIT_INPUT';
    }

    case 'MARQUISE_BUILD': {
      const legalBuilds = getLegalMarquiseBuilds(state, frame.playerId, registry);
      if (frame.stage === 'CHOOSE_CLEARING') {
        const clearings = [...new Set(legalBuilds.map((b) => b.clearingId))];
        if (clearings.length === 0) {
          state.execStack.pop();
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_LOCATION',
          playerId: frame.playerId,
          reason: 'MARQUISE_BUILD_CLEARING',
          locationIds: clearings,
        };
        return 'WAIT_INPUT';
      }

      if (frame.stage === 'CHOOSE_TYPE') {
        const buildsHere = legalBuilds.filter((b) => b.clearingId === frame.clearingId);
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'MARQUISE_BUILD_TYPE',
          options: buildsHere.map((b) => ({
            id: b.buildingType,
            label: `${b.buildingType} (cost ${b.woodCost} wood, +${b.vpReward} VP)`,
          })),
        };
        return 'WAIT_INPUT';
      }

      // stage === 'SPEND_WOOD'
      const costLeft = frame.woodCostRemaining ?? 0;
      const connected = frame.connectedClearings ?? [];
      const woodClearings = connected.filter(
        (cId) => (state.board.clearings[cId].tokens.MARQUISE_WOOD ?? 0) > 0,
      );

      if (costLeft > 0) {
        const totalWood = woodClearings.reduce(
          (acc, cId) => acc + (state.board.clearings[cId].tokens.MARQUISE_WOOD ?? 0),
          0,
        );
        if (woodClearings.length === 1) {
          const only = woodClearings[0]!;
          for (let i = 0; i < costLeft; i++) removeWoodToken(state, only);
          frame.woodCostRemaining = 0;
        } else if (totalWood === costLeft) {
          for (const cId of woodClearings) {
            const count = state.board.clearings[cId].tokens.MARQUISE_WOOD ?? 0;
            for (let i = 0; i < count; i++) removeWoodToken(state, cId);
          }
          frame.woodCostRemaining = 0;
        } else {
          state.pendingDecision = {
            kind: 'CHOOSE_LOCATION',
            playerId: frame.playerId,
            reason: 'MARQUISE_SPEND_WOOD',
            locationIds: woodClearings,
          };
          return 'WAIT_INPUT';
        }
      }

      // Place building & score VP
      const bType = frame.buildingType!;
      const remBefore =
        bType === 'MARQUISE_SAWMILL'
          ? mq.buildingsRemaining.sawmill
          : bType === 'MARQUISE_WORKSHOP'
            ? mq.buildingsRemaining.workshop
            : mq.buildingsRemaining.recruiter;
      const trackCol = MARQUISE_BUILDING_TRACK[6 - remBefore]!;
      const vpGain =
        bType === 'MARQUISE_SAWMILL'
          ? trackCol.sawmillVp
          : bType === 'MARQUISE_WORKSHOP'
            ? trackCol.workshopVp
            : trackCol.recruiterVp;

      placeBuilding(state, frame.playerId, frame.clearingId!, bType, registry, events);
      scoreVp(state, frame.playerId, vpGain, `MARQUISE_BUILD_${bType}`, events);
      state.execStack.pop();
      return 'CONTINUE';
    }

    case 'MARQUISE_OVERWORK': {
      if (!frame.clearingId) {
        const clearings = getOverworkClearings(state, frame.playerId);
        if (clearings.length === 0) {
          state.execStack.pop();
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_LOCATION',
          playerId: frame.playerId,
          reason: 'MARQUISE_OVERWORK_CLEARING',
          locationIds: clearings,
        };
        return 'WAIT_INPUT';
      }

      const suit = AUTUMN_MAP.clearings[frame.clearingId].suit;
      const validCards = state.players[frame.playerId]!.hand.filter((cId) =>
        cardMatchesSuit(getCardDef(cId).suit, suit),
      );
      state.pendingDecision = {
        kind: 'CHOOSE_CARDS',
        playerId: frame.playerId,
        reason: 'MARQUISE_OVERWORK_CARD',
        pool: validCards,
        min: 1,
        max: 1,
      };
      return 'WAIT_INPUT';
    }

    case 'MARQUISE_BATTLE_SELECT': {
      if (!frame.clearingId) {
        const clearings = getBattleableClearingsForMarquise(state, frame.playerId);
        if (clearings.length === 0) {
          state.execStack.pop();
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_LOCATION',
          playerId: frame.playerId,
          reason: 'MARQUISE_BATTLE_CLEARING',
          locationIds: clearings,
        };
        return 'WAIT_INPUT';
      }

      const enemies = getClearingEnemiesForPlayer(state, frame.clearingId, frame.playerId);
      if (enemies.length === 1) {
        const ctx: BattleContext = {
          battleId: `battle_${state.meta.seq}`,
          clearingId: frame.clearingId,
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
        state.execStack.pop();
        state.execStack.push({ kind: 'ACTION_BATTLE', ctx });
        return 'CONTINUE';
      }

      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: frame.playerId,
        reason: 'MARQUISE_BATTLE_DEFENDER',
        options: enemies.map((eId) => ({
          id: eId,
          label: `Attack ${state.players[eId]!.faction}`,
        })),
      };
      return 'WAIT_INPUT';
    }

    case 'MARQUISE_EVENING': {
      const recruitersOnMap = 6 - mq.buildingsRemaining.recruiter;
      let drawBonus = 0;
      for (let i = 0; i < recruitersOnMap; i++) {
        drawBonus += MARQUISE_BUILDING_TRACK[i]!.recruiterDrawBonus;
      }
      drawCards(state, frame.playerId, 1 + drawBonus, 'HAND', registry, events);
      state.execStack.pop();
      return 'CONTINUE';
    }
  }
}

export function handleMarquiseInput(
  state: GameState,
  frame: Extract<
    Frame,
    | { kind: 'MARQUISE_BIRDSONG' }
    | { kind: 'MARQUISE_DAYLIGHT' }
    | { kind: 'MARQUISE_MARCH' }
    | { kind: 'MARQUISE_RECRUIT' }
    | { kind: 'MARQUISE_BUILD' }
    | { kind: 'MARQUISE_OVERWORK' }
    | { kind: 'MARQUISE_BATTLE_SELECT' }
  >,
  input: DecisionInput,
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  switch (frame.kind) {
    case 'MARQUISE_BIRDSONG': {
      const loc = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
        .locationId as ClearingId;
      placeToken(state, frame.playerId, loc, 'MARQUISE_WOOD', 1, registry, events);
      const idx = frame.remainingSawmillClearings.indexOf(loc);
      if (idx !== -1) frame.remainingSawmillClearings.splice(idx, 1);
      return;
    }

    case 'MARQUISE_DAYLIGHT': {
      const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      if (frame.stage === 'CRAFT') {
        if (opt === 'DONE') {
          frame.stage = 'ACTIONS';
          return;
        }
        const cardId = opt.replace(/^CRAFT:/, '');
        executeCraftCard(state, frame.playerId, cardId, registry, events);
        return;
      }

      if (opt === 'END_DAYLIGHT') {
        state.execStack.pop();
        return;
      }
      if (opt === 'BATTLE') {
        state.turn.flags.marquiseActionsRemaining -= 1;
        state.execStack.push({ kind: 'MARQUISE_BATTLE_SELECT', playerId: frame.playerId });
        return;
      }
      if (opt === 'MARCH') {
        state.turn.flags.marquiseActionsRemaining -= 1;
        state.execStack.push({ kind: 'MARQUISE_MARCH', playerId: frame.playerId, movesRemaining: 2 });
        return;
      }
      if (opt === 'RECRUIT') {
        state.turn.flags.marquiseActionsRemaining -= 1;
        state.turn.flags.marquiseRecruitedThisTurn = true;
        state.execStack.push({
          kind: 'MARQUISE_RECRUIT',
          playerId: frame.playerId,
          remainingRecruiterClearings: getMarquiseRecruiterClearings(state),
        });
        return;
      }
      if (opt === 'BUILD') {
        state.turn.flags.marquiseActionsRemaining -= 1;
        state.execStack.push({
          kind: 'MARQUISE_BUILD',
          playerId: frame.playerId,
          stage: 'CHOOSE_CLEARING',
        });
        return;
      }
      if (opt === 'OVERWORK') {
        state.turn.flags.marquiseActionsRemaining -= 1;
        state.execStack.push({ kind: 'MARQUISE_OVERWORK', playerId: frame.playerId });
        return;
      }
      if (opt.startsWith('HAWKS:')) {
        const cardId = opt.replace(/^HAWKS:/, '');
        discardCard(state, frame.playerId, cardId, 'HAND', registry, events);
        state.turn.flags.marquiseActionsRemaining += 1;
        return;
      }
      handleSharedDaylightChoice(state, frame.playerId, opt, registry, events);
      return;
    }

    case 'MARQUISE_MARCH': {
      if (input.kind === 'CHOOSE_OPTION') {
        if (input.optionId === 'DONE') {
          state.execStack.pop();
          return;
        }
        // SECOND_MOVE -> transition to -1 so stepMarquiseFrame prompts CHOOSE_MOVE
        frame.movesRemaining = -1;
        return;
      }

      const mv = input as Extract<DecisionInput, { kind: 'CHOOSE_MOVE' }>;
      if (frame.movesRemaining === -1) {
        state.execStack.pop();
      } else {
        frame.movesRemaining = 1;
      }
      state.execStack.push({
        kind: 'ACTION_MOVE',
        playerId: frame.playerId,
        from: mv.from,
        to: mv.to,
        count: mv.count,
      });
      return;
    }

    case 'MARQUISE_RECRUIT': {
      const loc = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
        .locationId as ClearingId;
      placeWarriorsFromSupply(state, frame.playerId, loc, 1, registry, events);
      const idx = frame.remainingRecruiterClearings.indexOf(loc);
      if (idx !== -1) frame.remainingRecruiterClearings.splice(idx, 1);
      return;
    }

    case 'MARQUISE_BUILD': {
      if (frame.stage === 'CHOOSE_CLEARING') {
        frame.clearingId = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
          .locationId as ClearingId;
        frame.stage = 'CHOOSE_TYPE';
        return;
      }
      if (frame.stage === 'CHOOSE_TYPE') {
        const bType = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>)
          .optionId as MarquiseBuildingType;
        const spec = getLegalMarquiseBuilds(state, frame.playerId, registry).find(
          (b) => b.clearingId === frame.clearingId && b.buildingType === bType,
        )!;
        frame.buildingType = bType;
        frame.woodCostRemaining = spec.woodCost;
        frame.connectedClearings = spec.connectedClearings;
        frame.stage = 'SPEND_WOOD';
        return;
      }
      // SPEND_WOOD
      const loc = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
        .locationId as ClearingId;
      removeWoodToken(state, loc);
      frame.woodCostRemaining = (frame.woodCostRemaining ?? 1) - 1;
      return;
    }

    case 'MARQUISE_OVERWORK': {
      if (input.kind === 'CHOOSE_LOCATION') {
        frame.clearingId = input.locationId as ClearingId;
        return;
      }
      const cardId = (input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>).cardIds[0]!;
      discardCard(state, frame.playerId, cardId, 'HAND', registry, events);
      placeToken(state, frame.playerId, frame.clearingId!, 'MARQUISE_WOOD', 1, registry, events);
      state.execStack.pop();
      return;
    }

    case 'MARQUISE_BATTLE_SELECT': {
      if (input.kind === 'CHOOSE_LOCATION') {
        frame.clearingId = input.locationId as ClearingId;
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
      state.execStack.pop();
      state.execStack.push({ kind: 'ACTION_BATTLE', ctx });
      return;
    }
  }
}

export function handleSharedDaylightChoice(
  state: GameState,
  playerId: PlayerId,
  optionId: string,
  _registry: HookRegistry,
  events: DomainEvent[],
): void {
  if (optionId === 'PERSISTENT:TAX_COLLECTOR') {
    state.turn.flags.usedPersistentCards.push('TAX_COLLECTOR');
    state.execStack.push({
      kind: 'PERSISTENT_CARD_ACTION',
      playerId,
      cardKind: 'TAX_COLLECTOR',
    });
    return;
  }
  if (optionId === 'PERSISTENT:CODEBREAKERS') {
    state.turn.flags.usedPersistentCards.push('CODEBREAKERS');
    state.execStack.push({
      kind: 'PERSISTENT_CARD_ACTION',
      playerId,
      cardKind: 'CODEBREAKERS',
    });
    return;
  }
  if (optionId.startsWith('ACTIVATE_DOM:')) {
    const cardId = optionId.replace(/^ACTIVATE_DOM:/, '');
    const player = state.players[playerId]!;
    const idx = player.hand.indexOf(cardId);
    if (idx !== -1) player.hand.splice(idx, 1);
    const suit = getCardDef(cardId).suit;
    player.vp = null;
    player.activeDominance = { cardId, suit };
    events.push({
      seq: state.meta.seq,
      type: 'DOMINANCE_ACTIVATED',
      revealsHiddenInfo: false,
      playerId,
      cardId,
      suit,
    });
    return;
  }
  if (optionId === 'TAKE_DOMINANCE') {
    state.execStack.push({ kind: 'TAKE_DOMINANCE_FLOW', playerId });
  }
}
