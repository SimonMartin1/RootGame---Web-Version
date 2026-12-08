import {
  ALL_CLEARING_IDS,
  ALL_FOREST_IDS,
  areLocationsAdjacentForVagabond,
  AUTUMN_MAP,
  isClearingId,
  isForestId,
} from '../data/autumnMap.js';
import { getCardDef } from '../data/cards.js';
import { BASE_QUESTS } from '../data/factions.js';
import type { DecisionInput, OptionItem } from '../types/decisions.js';
import type { DomainEvent } from '../types/events.js';
import type { BattleContext, Frame, RemovedPieceRecord } from '../types/frames.js';
import type {
  CardId,
  ClearingId,
  ItemId,
  ItemType,
  LocationId,
  PlayerId,
  QuestId,
} from '../types/ids.js';
import type { GameState } from '../types/state.js';
import { executeCraftCard, getCraftableCardIds } from '../core/craft.js';
import { cardMatchesSuit, HookRegistry } from '../core/hooks.js';
import {
  addItemToVagabond,
  drawCards,
  pushTriggers,
  removePiecesBatch,
  scoreVp,
} from '../core/primitives.js';
import { nextInt } from '../core/rng.js';
import { calculateRule } from '../core/rule.js';
import {
  buildSharedDaylightCardOptions,
  getClearingEnemiesForPlayer,
  handleSharedDaylightChoice,
} from './marquise.js';

export function countUndamagedTrackItems(
  state: GameState,
  itemType: 'TEA' | 'BAG' | 'COIN',
): number {
  const vb = state.factions.vagabond;
  if (!vb) return 0;
  let count = 0;
  for (const [id, itemState] of Object.entries(vb.items)) {
    if (itemState.zone === 'TRACK' && state.zones.items[id]?.type === itemType) {
      count += 1;
    }
  }
  return count;
}

export function getVagabondSatchelLimit(state: GameState): number {
  return 6 + 2 * countUndamagedTrackItems(state, 'BAG');
}

export function getVagabondItems(
  state: GameState,
  filter: { status?: 'READY' | 'EXHAUSTED'; damaged?: boolean; type?: ItemType; zone?: 'SATCHEL' | 'TRACK' | 'DAMAGED' },
): ItemId[] {
  const vb = state.factions.vagabond;
  if (!vb) return [];
  const res: ItemId[] = [];
  for (const [id, itemState] of Object.entries(vb.items)) {
    if (filter.damaged === false && itemState.zone === 'DAMAGED') continue;
    if (filter.damaged === true && itemState.zone !== 'DAMAGED') continue;
    if (filter.zone && itemState.zone !== filter.zone) continue;
    if (filter.status && itemState.status !== filter.status) continue;
    if (filter.type && state.zones.items[id]?.type !== filter.type) continue;
    res.push(id);
  }
  return res;
}

export function getVagabondMoveDestinations(
  state: GameState,
  playerId: PlayerId,
  registry: HookRegistry,
): Array<{ to: ClearingId; bootsRequired: number }> {
  const curLoc = state.board.vagabondLocation;
  if (!curLoc) return [];
  const readyBoots = getVagabondItems(state, { damaged: false, status: 'READY', type: 'BOOT' }).length;
  const res: Array<{ to: ClearingId; bootsRequired: number }> = [];

  for (const cId of ALL_CLEARING_IDS) {
    if (!areLocationsAdjacentForVagabond(curLoc, cId)) continue;
    const rules = registry.getMoveRules(state, playerId, curLoc, cId);
    const needed = 1 + rules.extraBootsCost;
    if (readyBoots >= needed) {
      res.push({ to: cId, bootsRequired: needed });
    }
  }
  return res;
}

function findQuestItems(state: GameState, questId: QuestId): [ItemId, ItemId] | null {
  const qDef = BASE_QUESTS.find((q) => q.id === questId);
  if (!qDef) return null;
  const loc = state.board.vagabondLocation;
  if (!loc || !isClearingId(loc)) return null;
  if (AUTUMN_MAP.clearings[loc].suit !== qDef.suit) return null;

  const readyItems = getVagabondItems(state, { damaged: false, status: 'READY' });
  const firstIdx = readyItems.findIndex((id) => state.zones.items[id]?.type === qDef.requiredItems[0]);
  if (firstIdx === -1) return null;
  const firstId = readyItems[firstIdx]!;
  const secondId = readyItems.find(
    (id, idx) => idx !== firstIdx && state.zones.items[id]?.type === qDef.requiredItems[1],
  );
  if (!secondId) return null;
  return [firstId, secondId];
}

function getCompletableQuests(state: GameState): QuestId[] {
  const vb = state.factions.vagabond;
  if (!vb) return [];
  return vb.activeQuests.filter((qId) => findQuestItems(state, qId) !== null);
}

function getAidTargets(state: GameState, vbPlayerId: PlayerId): PlayerId[] {
  const vb = state.factions.vagabond;
  const loc = state.board.vagabondLocation;
  if (!vb || !loc || !isClearingId(loc)) return [];

  const clearingSuit = AUTUMN_MAP.clearings[loc].suit;
  const hasCard = state.players[vbPlayerId]!.hand.some((cId) =>
    cardMatchesSuit(getCardDef(cId).suit, clearingSuit),
  );
  if (!hasCard) return [];
  if (getVagabondItems(state, { damaged: false, status: 'READY' }).length === 0) return [];

  return getClearingEnemiesForPlayer(state, loc, vbPlayerId).filter(
    (eId) => vb.relationships[eId] !== 'HOSTILE',
  );
}

function getAlliedMovePartner(
  state: GameState,
  from: LocationId,
  to: ClearingId,
  registry: HookRegistry,
): { allyPlayerId: PlayerId; maxWarriors: number } | null {
  const vb = state.factions.vagabond;
  if (!vb || !isClearingId(from)) return null;
  const ruleFrom = calculateRule(state, from, registry).rulerId;
  const ruleTo = calculateRule(state, to, registry).rulerId;

  for (const [pId, rel] of Object.entries(vb.relationships)) {
    if (rel !== 'ALLIED') continue;
    const p = state.players[pId];
    if (!p) continue;
    const warriors = state.board.clearings[from].warriors[p.faction] ?? 0;
    if (warriors > 0 && (ruleFrom === pId || ruleTo === pId)) {
      return { allyPlayerId: pId, maxWarriors: warriors };
    }
  }
  return null;
}

function getAlliedBattlePartners(
  state: GameState,
  clearingId: ClearingId,
  defenderId: PlayerId,
): PlayerId[] {
  const vb = state.factions.vagabond;
  if (!vb) return [];
  const res: PlayerId[] = [];
  for (const [pId, rel] of Object.entries(vb.relationships)) {
    if (rel !== 'ALLIED' || pId === defenderId) continue;
    const p = state.players[pId];
    if (!p) continue;
    if ((state.board.clearings[clearingId].warriors[p.faction] ?? 0) > 0) {
      res.push(pId);
    }
  }
  return res;
}

export function getCoalitionCandidates(state: GameState, vbPlayerId: PlayerId): PlayerId[] {
  if (state.meta.playerCount !== 4) return [];
  const vbPlayer = state.players[vbPlayerId]!;
  if (vbPlayer.vp === null || vbPlayer.vp < 10) return [];
  const hasDom = vbPlayer.hand.some((cId) => getCardDef(cId).kind === 'DOMINANCE');
  if (!hasDom) return [];

  const eligible = Object.values(state.players).filter(
    (p) => p.id !== vbPlayerId && p.vp !== null && p.coalitionPartnerId === null,
  );
  if (eligible.length === 0) return [];
  const minVp = Math.min(...eligible.map((p) => p.vp!));
  return eligible.filter((p) => p.vp === minVp).map((p) => p.id);
}

function canUseVagabondSpecial(state: GameState, vbPlayerId: PlayerId): boolean {
  const vb = state.factions.vagabond;
  if (!vb || !vb.character) return false;
  if (getVagabondItems(state, { damaged: false, status: 'READY', type: 'TORCH' }).length === 0) {
    return false;
  }
  const loc = state.board.vagabondLocation;

  if (vb.character === 'THIEF') {
    if (!loc || !isClearingId(loc)) return false;
    return getClearingEnemiesForPlayer(state, loc, vbPlayerId).some(
      (eId) => state.players[eId]!.hand.length > 0,
    );
  }
  if (vb.character === 'TINKER') {
    if (!loc || !isClearingId(loc)) return false;
    const suit = AUTUMN_MAP.clearings[loc].suit;
    return state.zones.discardPile.some((cId) => cardMatchesSuit(getCardDef(cId).suit, suit));
  }
  // RANGER
  return getVagabondItems(state, { damaged: true }).length > 0;
}

function advanceVagabondRelationshipOnAid(
  state: GameState,
  vbPlayerId: PlayerId,
  targetPlayerId: PlayerId,
  events: DomainEvent[],
): void {
  const vb = state.factions.vagabond!;
  const rel = vb.relationships[targetPlayerId] ?? 'INDIFFERENT';
  const aidsSoFar = (state.turn.flags.vagabondAidsThisTurn[targetPlayerId] ?? 0) + 1;
  state.turn.flags.vagabondAidsThisTurn[targetPlayerId] = aidsSoFar;

  if (rel === 'ALLIED') {
    scoreVp(state, vbPlayerId, 2, 'VAGABOND_AID_ALLIED', events);
    return;
  }

  const threshold = rel === 'INDIFFERENT' ? 1 : rel === 'LEVEL_1' ? 2 : 3;
  if (aidsSoFar >= threshold) {
    const nextRel = rel === 'INDIFFERENT' ? 'LEVEL_1' : rel === 'LEVEL_1' ? 'LEVEL_2' : 'ALLIED';
    const vpGain = rel === 'INDIFFERENT' ? 1 : 2;
    vb.relationships[targetPlayerId] = nextRel;
    state.turn.flags.vagabondAidsThisTurn[targetPlayerId] = 0;
    events.push({
      seq: state.meta.seq,
      type: 'VAGABOND_RELATIONSHIP_CHANGED',
      revealsHiddenInfo: false,
      targetPlayerId,
      previous: rel,
      next: nextRel,
    });
    scoreVp(state, vbPlayerId, vpGain, `VAGABOND_REL_${nextRel}`, events);
  }
}

export function stepVagabondFrame(
  state: GameState,
  frame: Extract<
    Frame,
    | { kind: 'VAGABOND_BIRDSONG' }
    | { kind: 'VAGABOND_DAYLIGHT' }
    | { kind: 'VAGABOND_MOVE_FLOW' }
    | { kind: 'VAGABOND_BATTLE_FLOW' }
    | { kind: 'VAGABOND_AID_FLOW' }
    | { kind: 'VAGABOND_QUEST_FLOW' }
    | { kind: 'VAGABOND_STRIKE_FLOW' }
    | { kind: 'VAGABOND_REPAIR_FLOW' }
    | { kind: 'VAGABOND_SPECIAL_FLOW' }
    | { kind: 'VAGABOND_COALITION_FLOW' }
    | { kind: 'VAGABOND_EVENING' }
    | { kind: 'VAGABOND_SATCHEL_DISCARD' }
  >,
  registry: HookRegistry,
  events: DomainEvent[],
): 'CONTINUE' | 'WAIT_INPUT' {
  const vb = state.factions.vagabond!;
  const player = state.players[frame.playerId]!;

  switch (frame.kind) {
    case 'VAGABOND_BIRDSONG': {
      if (frame.stage === 'REFRESH') {
        const exhausted = getVagabondItems(state, { damaged: false, status: 'EXHAUSTED' });
        if (exhausted.length === 0 || frame.refreshRemaining <= 0) {
          frame.stage = 'SLIP';
          return 'CONTINUE';
        }
        if (exhausted.length <= frame.refreshRemaining) {
          for (const id of exhausted) {
            vb.items[id]!.status = 'READY';
          }
          frame.refreshRemaining = 0;
          frame.stage = 'SLIP';
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'VAGABOND_REFRESH_ITEM',
          options: exhausted.map((id) => ({
            id,
            label: `Refresh ${state.zones.items[id]!.type} (${id})`,
          })),
          context: { refreshRemaining: frame.refreshRemaining },
        };
        return 'WAIT_INPUT';
      }

      // SLIP
      const curLoc = state.board.vagabondLocation!;
      const adj = [...ALL_CLEARING_IDS, ...ALL_FOREST_IDS].filter((loc) =>
        areLocationsAdjacentForVagabond(curLoc, loc),
      );
      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: frame.playerId,
        reason: 'VAGABOND_SLIP',
        options: [
          ...adj.map((loc) => ({ id: loc, label: `Slip to ${loc}` })),
          { id: 'PASS', label: 'Do not Slip' },
        ],
      };
      return 'WAIT_INPUT';
    }

    case 'VAGABOND_DAYLIGHT': {
      const options: OptionItem[] = [];
      const curLoc = state.board.vagabondLocation;

      if (getVagabondMoveDestinations(state, frame.playerId, registry).length > 0) {
        options.push({ id: 'MOVE', label: 'Move (exhaust Boot)' });
      }
      if (
        curLoc &&
        isClearingId(curLoc) &&
        getVagabondItems(state, { damaged: false, status: 'READY', type: 'SWORD' }).length > 0 &&
        getClearingEnemiesForPlayer(state, curLoc, frame.playerId).length > 0
      ) {
        options.push({ id: 'BATTLE', label: 'Battle (exhaust Sword)' });
      }
      if (
        curLoc &&
        isClearingId(curLoc) &&
        state.board.clearings[curLoc].slots.some((s) => s.kind === 'RUIN') &&
        getVagabondItems(state, { damaged: false, status: 'READY', type: 'TORCH' }).length > 0
      ) {
        options.push({ id: 'EXPLORE', label: 'Explore Ruin (exhaust Torch, +1 VP)' });
      }
      if (getAidTargets(state, frame.playerId).length > 0) {
        options.push({ id: 'AID', label: 'Aid (exhaust item, give card)' });
      }
      for (const qId of getCompletableQuests(state)) {
        const qDef = BASE_QUESTS.find((q) => q.id === qId)!;
        options.push({ id: `QUEST:${qId}`, label: `Complete Quest: ${qDef.name}` });
      }
      if (
        curLoc &&
        isClearingId(curLoc) &&
        getVagabondItems(state, { damaged: false, status: 'READY', type: 'CROSSBOW' }).length > 0 &&
        getClearingEnemiesForPlayer(state, curLoc, frame.playerId).length > 0
      ) {
        options.push({ id: 'STRIKE', label: 'Strike (exhaust Crossbow, remove 1 piece)' });
      }
      if (
        getVagabondItems(state, { damaged: false, status: 'READY', type: 'HAMMER' }).length > 0 &&
        getVagabondItems(state, { damaged: true }).length > 0
      ) {
        options.push({ id: 'REPAIR', label: 'Repair (exhaust Hammer, repair 1 damaged item)' });
      }
      for (const cId of getCraftableCardIds(state, frame.playerId)) {
        options.push({ id: `CRAFT:${cId}`, label: `Craft ${getCardDef(cId).name}` });
      }
      if (canUseVagabondSpecial(state, frame.playerId)) {
        options.push({ id: 'SPECIAL', label: `Special Action (${vb.character})` });
      }
      if (getCoalitionCandidates(state, frame.playerId).length > 0) {
        for (const cId of player.hand) {
          const def = getCardDef(cId);
          if (def.kind === 'DOMINANCE') {
            options.push({ id: `COALITION:${cId}`, label: `Form Coalition (${def.name})` });
          }
        }
      }

      // Shared Daylight persistent cards (Codebreakers / Take Dominance — Vagabond cannot activate normal Dominance)
      for (const opt of buildSharedDaylightCardOptions(state, frame.playerId)) {
        if (!opt.id.startsWith('ACTIVATE_DOM:')) {
          options.push(opt);
        }
      }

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
      };
      return 'WAIT_INPUT';
    }

    case 'VAGABOND_MOVE_FLOW': {
      if (frame.stage === 'DEST') {
        const dests = getVagabondMoveDestinations(state, frame.playerId, registry);
        state.pendingDecision = {
          kind: 'CHOOSE_LOCATION',
          playerId: frame.playerId,
          reason: 'VAGABOND_MOVE_DEST',
          locationIds: dests.map((d) => d.to),
        };
        return 'WAIT_INPUT';
      }

      // ALLY stage
      const from = state.board.vagabondLocation!;
      const to = frame.to!;
      const partner = getAlliedMovePartner(state, from, to, registry);
      if (!partner) {
        state.execStack.pop();
        state.execStack.push({
          kind: 'ACTION_MOVE',
          playerId: frame.playerId,
          from,
          to,
          count: 1,
        });
        return 'CONTINUE';
      }

      const opts: OptionItem[] = [];
      for (let i = 0; i <= partner.maxWarriors; i++) {
        opts.push({
          id: `${i}`,
          label: i === 0 ? 'Move alone' : `Move with ${i} allied warrior(s)`,
        });
      }
      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: frame.playerId,
        reason: 'VAGABOND_MOVE_ALLY',
        options: opts,
      };
      return 'WAIT_INPUT';
    }

    case 'VAGABOND_BATTLE_FLOW': {
      const clearingId = state.board.vagabondLocation as ClearingId;
      if (frame.stage === 'DEFENDER') {
        const enemies = getClearingEnemiesForPlayer(state, clearingId, frame.playerId);
        if (enemies.length === 1) {
          frame.defenderId = enemies[0]!;
          frame.stage = 'ALLY';
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'VAGABOND_BATTLE_DEFENDER',
          options: enemies.map((eId) => ({
            id: eId,
            label: `Attack ${state.players[eId]!.faction}`,
          })),
        };
        return 'WAIT_INPUT';
      }

      const allies = getAlliedBattlePartners(state, clearingId, frame.defenderId!);
      if (allies.length === 0) {
        const ctx: BattleContext = {
          battleId: `battle_${state.meta.seq}`,
          clearingId,
          attackerPlayerId: frame.playerId,
          defenderPlayerId: frame.defenderId!,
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
        reason: 'VAGABOND_BATTLE_ALLY',
        options: [
          ...allies.map((aId) => ({
            id: aId,
            label: `Battle with Ally ${state.players[aId]!.faction}`,
          })),
          { id: 'NONE', label: 'Battle without Allied warriors' },
        ],
      };
      return 'WAIT_INPUT';
    }

    case 'VAGABOND_AID_FLOW': {
      const loc = state.board.vagabondLocation as ClearingId;
      if (frame.stage === 'TARGET') {
        const targets = getAidTargets(state, frame.playerId);
        if (targets.length === 1) {
          frame.targetPlayerId = targets[0]!;
          frame.stage = 'CARD';
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'VAGABOND_AID_TARGET',
          options: targets.map((tId) => ({
            id: tId,
            label: `Aid ${state.players[tId]!.faction}`,
          })),
        };
        return 'WAIT_INPUT';
      }

      if (frame.stage === 'CARD') {
        const suit = AUTUMN_MAP.clearings[loc].suit;
        const pool = player.hand.filter((cId) => cardMatchesSuit(getCardDef(cId).suit, suit));
        if (pool.length === 1) {
          frame.cardId = pool[0]!;
          frame.stage = 'ITEM';
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_CARDS',
          playerId: frame.playerId,
          reason: 'VAGABOND_AID_CARD',
          pool,
          min: 1,
          max: 1,
        };
        return 'WAIT_INPUT';
      }

      if (frame.stage === 'ITEM') {
        const ready = getVagabondItems(state, { damaged: false, status: 'READY' });
        if (ready.length === 1) {
          frame.exhaustItemId = ready[0]!;
          finalizeAidCardAndItem(state, frame, events);
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'VAGABOND_AID_ITEM',
          options: ready.map((id) => ({
            id,
            label: `Exhaust ${state.zones.items[id]!.type} (${id})`,
          })),
        };
        return 'WAIT_INPUT';
      }

      // TAKE_ITEM
      const target = state.players[frame.targetPlayerId!]!;
      if (target.craftedItems.length === 0) {
        events.push({
          seq: state.meta.seq,
          type: 'VAGABOND_AIDED',
          revealsHiddenInfo: false,
          vagabondPlayerId: frame.playerId,
          targetPlayerId: target.id,
          cardId: frame.cardId!,
        });
        state.execStack.pop();
        return 'CONTINUE';
      }

      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: frame.playerId,
        reason: 'VAGABOND_AID_TAKE_ITEM',
        options: [
          ...target.craftedItems.map((id) => ({
            id: `TAKE:${id}`,
            label: `Take ${state.zones.items[id]!.type} (${id})`,
          })),
          { id: 'PASS', label: 'Do not take an item' },
        ],
      };
      return 'WAIT_INPUT';
    }

    case 'VAGABOND_QUEST_FLOW': {
      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: frame.playerId,
        reason: 'VAGABOND_QUEST_REWARD',
        options: [
          { id: 'VP', label: 'Score Victory Points' },
          { id: 'DRAW_2', label: 'Draw 2 Cards' },
        ],
      };
      return 'WAIT_INPUT';
    }

    case 'VAGABOND_STRIKE_FLOW': {
      const loc = state.board.vagabondLocation as ClearingId;
      if (frame.stage === 'TARGET') {
        const targets = getClearingEnemiesForPlayer(state, loc, frame.playerId);
        if (targets.length === 1) {
          frame.targetPlayerId = targets[0]!;
          frame.stage = 'PIECE';
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'VAGABOND_STRIKE_TARGET',
          options: targets.map((tId) => ({
            id: tId,
            label: `Strike ${state.players[tId]!.faction}`,
          })),
        };
        return 'WAIT_INPUT';
      }

      // PIECE stage
      const target = state.players[frame.targetPlayerId!]!;
      const clearing = state.board.clearings[loc];
      const warriors = clearing.warriors[target.faction] ?? 0;
      if (warriors > 0) {
        const res = removePiecesBatch(
          state,
          loc,
          'STRIKE',
          [{ ownerPlayerId: target.id, ownerFaction: target.faction, clearingId: loc, pieceKind: 'WARRIOR' }],
          frame.playerId,
          registry,
          events,
        );
        events.push({
          seq: state.meta.seq,
          type: 'VAGABOND_STRIKE',
          revealsHiddenInfo: false,
          vagabondPlayerId: frame.playerId,
          targetPlayerId: target.id,
          clearingId: loc,
        });
        state.execStack.pop();
        pushTriggers(state, res.triggers);
        return 'CONTINUE';
      }

      const cardboardOpts: OptionItem[] = [];
      clearing.slots.forEach((s, slotIndex) => {
        if (s.kind === 'BUILDING' && s.owner === target.id) {
          cardboardOpts.push({ id: `BLD:${slotIndex}`, label: `Remove ${s.type}` });
        }
      });
      if (target.faction === 'MARQUISE') {
        if ((clearing.tokens.MARQUISE_WOOD ?? 0) > 0) {
          cardboardOpts.push({ id: 'TOK:MARQUISE_WOOD', label: 'Remove Wood' });
        }
        if ((clearing.tokens.MARQUISE_KEEP ?? 0) > 0) {
          cardboardOpts.push({ id: 'TOK:MARQUISE_KEEP', label: 'Remove Keep' });
        }
      } else if (target.faction === 'ALLIANCE' && (clearing.tokens.ALLIANCE_SYMPATHY ?? 0) > 0) {
        cardboardOpts.push({ id: 'TOK:ALLIANCE_SYMPATHY', label: 'Remove Sympathy' });
      }

      if (cardboardOpts.length === 1) {
        applyStrikeCardboard(state, frame.playerId, target.id, loc, cardboardOpts[0]!.id, registry, events);
        return 'CONTINUE';
      }
      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: frame.playerId,
        reason: 'VAGABOND_STRIKE_PIECE',
        options: cardboardOpts,
      };
      return 'WAIT_INPUT';
    }

    case 'VAGABOND_REPAIR_FLOW': {
      const damaged = getVagabondItems(state, { damaged: true });
      if (damaged.length === 0 || frame.maxRepairs <= 0) {
        state.execStack.pop();
        return 'CONTINUE';
      }
      if (damaged.length <= frame.maxRepairs) {
        for (const id of damaged) {
          addItemToVagabond(state, id, 'EXHAUSTED');
        }
        events.push({
          seq: state.meta.seq,
          type: 'VAGABOND_ITEM_REPAIRED',
          revealsHiddenInfo: false,
          vagabondPlayerId: frame.playerId,
          itemIds: [...damaged],
        });
        state.execStack.pop();
        return 'CONTINUE';
      }

      const options: OptionItem[] = damaged.map((id) => ({
        id,
        label: `Repair ${state.zones.items[id]!.type} (${id})`,
      }));
      if (frame.fromSpecial) {
        options.push({ id: 'DONE', label: 'Finish Repairs' });
      }
      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: frame.playerId,
        reason: frame.fromSpecial ? 'VAGABOND_SPECIAL_REPAIR' : 'VAGABOND_REPAIR_ITEM',
        options,
      };
      return 'WAIT_INPUT';
    }

    case 'VAGABOND_SPECIAL_FLOW': {
      const loc = state.board.vagabondLocation as ClearingId;
      if (frame.character === 'THIEF') {
        const targets = getClearingEnemiesForPlayer(state, loc, frame.playerId).filter(
          (eId) => state.players[eId]!.hand.length > 0,
        );
        if (targets.length === 1) {
          executeThiefSteal(state, frame.playerId, targets[0]!, events);
          state.execStack.pop();
          return 'CONTINUE';
        }
        state.pendingDecision = {
          kind: 'CHOOSE_OPTION',
          playerId: frame.playerId,
          reason: 'VAGABOND_SPECIAL_TARGET',
          options: targets.map((tId) => ({
            id: tId,
            label: `Steal 1 card from ${state.players[tId]!.faction}`,
          })),
        };
        return 'WAIT_INPUT';
      }

      // TINKER: Day Labor
      const suit = AUTUMN_MAP.clearings[loc].suit;
      const validDiscard = state.zones.discardPile.filter((cId) =>
        cardMatchesSuit(getCardDef(cId).suit, suit),
      );
      if (validDiscard.length === 1) {
        const cId = validDiscard[0]!;
        state.zones.discardPile.splice(state.zones.discardPile.indexOf(cId), 1);
        player.hand.push(cId);
        state.execStack.pop();
        return 'CONTINUE';
      }
      state.pendingDecision = {
        kind: 'CHOOSE_CARDS',
        playerId: frame.playerId,
        reason: 'VAGABOND_SPECIAL_CARD',
        pool: validDiscard,
        min: 1,
        max: 1,
      };
      return 'WAIT_INPUT';
    }

    case 'VAGABOND_COALITION_FLOW': {
      const candidates = getCoalitionCandidates(state, frame.playerId);
      if (candidates.length === 1) {
        formCoalition(state, frame.playerId, candidates[0]!, frame.cardId, events);
        state.execStack.pop();
        return 'CONTINUE';
      }
      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: frame.playerId,
        reason: 'VAGABOND_COALITION_PARTNER',
        options: candidates.map((cId) => ({
          id: cId,
          label: `Form Coalition with ${state.players[cId]!.faction}`,
        })),
      };
      return 'WAIT_INPUT';
    }

    case 'VAGABOND_EVENING': {
      const loc = state.board.vagabondLocation;
      if (loc && isForestId(loc)) {
        const damaged = getVagabondItems(state, { damaged: true });
        if (damaged.length > 0) {
          for (const id of damaged) {
            addItemToVagabond(state, id, 'READY');
          }
          events.push({
            seq: state.meta.seq,
            type: 'VAGABOND_ITEM_REPAIRED',
            revealsHiddenInfo: false,
            vagabondPlayerId: frame.playerId,
            itemIds: [...damaged],
          });
        }
      }

      drawCards(
        state,
        frame.playerId,
        1 + countUndamagedTrackItems(state, 'COIN'),
        'HAND',
        registry,
        events,
      );
      state.execStack.pop();
      state.execStack.push({ kind: 'VAGABOND_SATCHEL_DISCARD', playerId: frame.playerId });
      return 'CONTINUE';
    }

    case 'VAGABOND_SATCHEL_DISCARD': {
      const limit = getVagabondSatchelLimit(state);
      const satchel = getVagabondItems(state, { zone: 'SATCHEL' });
      if (satchel.length <= limit) {
        state.execStack.pop();
        return 'CONTINUE';
      }
      state.pendingDecision = {
        kind: 'CHOOSE_OPTION',
        playerId: frame.playerId,
        reason: 'VAGABOND_DISCARD_SATCHEL',
        options: satchel.map((id) => ({
          id,
          label: `Remove ${state.zones.items[id]!.type} (${id}) from Satchel`,
        })),
      };
      return 'WAIT_INPUT';
    }
  }
}

function finalizeAidCardAndItem(
  state: GameState,
  frame: Extract<Frame, { kind: 'VAGABOND_AID_FLOW' }>,
  events: DomainEvent[],
): void {
  const vbPlayer = state.players[frame.playerId]!;
  const target = state.players[frame.targetPlayerId!]!;
  const idx = vbPlayer.hand.indexOf(frame.cardId!);
  if (idx !== -1) vbPlayer.hand.splice(idx, 1);
  target.hand.push(frame.cardId!);
  state.factions.vagabond!.items[frame.exhaustItemId!]!.status = 'EXHAUSTED';

  advanceVagabondRelationshipOnAid(state, frame.playerId, target.id, events);
  frame.stage = 'TAKE_ITEM';
}

function applyStrikeCardboard(
  state: GameState,
  vbPlayerId: PlayerId,
  targetId: PlayerId,
  clearingId: ClearingId,
  choice: string,
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  const targetFaction = state.players[targetId]!.faction;
  const clearing = state.board.clearings[clearingId];
  let rec: RemovedPieceRecord;
  if (choice.startsWith('BLD:')) {
    const slotIndex = Number(choice.slice(4));
    const slot = clearing.slots[slotIndex]!;
    if (slot.kind !== 'BUILDING') throw new Error('Invalid building slot');
    rec = {
      ownerPlayerId: targetId,
      ownerFaction: targetFaction,
      clearingId,
      pieceKind: 'BUILDING',
      buildingType: slot.type,
      slotIndex,
    };
  } else {
    const tokenType = choice.slice(4) as RemovedPieceRecord['tokenType'];
    rec = {
      ownerPlayerId: targetId,
      ownerFaction: targetFaction,
      clearingId,
      pieceKind: 'TOKEN',
      tokenType,
    };
  }
  const res = removePiecesBatch(state, clearingId, 'STRIKE', [rec], vbPlayerId, registry, events);
  scoreVp(state, vbPlayerId, 1, 'VAGABOND_STRIKE', events);
  events.push({
    seq: state.meta.seq,
    type: 'VAGABOND_STRIKE',
    revealsHiddenInfo: false,
    vagabondPlayerId: vbPlayerId,
    targetPlayerId: targetId,
    clearingId,
  });
  state.execStack.pop();
  pushTriggers(state, res.triggers);
}

function executeThiefSteal(
  state: GameState,
  vbPlayerId: PlayerId,
  targetId: PlayerId,
  events: DomainEvent[],
): void {
  const target = state.players[targetId]!;
  const [idx, nextRng] = nextInt(state.rng, target.hand.length);
  state.rng = nextRng;
  const stolen = target.hand.splice(idx, 1)[0]!;
  state.players[vbPlayerId]!.hand.push(stolen);
  events.push({
    seq: state.meta.seq,
    type: 'CARD_STOLEN',
    revealsHiddenInfo: true,
    fromPlayerId: targetId,
    toPlayerId: vbPlayerId,
    cardId: stolen,
  });
}

function formCoalition(
  state: GameState,
  vbPlayerId: PlayerId,
  partnerId: PlayerId,
  cardId: CardId,
  events: DomainEvent[],
): void {
  const vbPlayer = state.players[vbPlayerId]!;
  const idx = vbPlayer.hand.indexOf(cardId);
  if (idx !== -1) vbPlayer.hand.splice(idx, 1);
  const suit = getCardDef(cardId).suit;
  vbPlayer.vp = null;
  vbPlayer.activeDominance = { cardId, suit };
  vbPlayer.coalitionPartnerId = partnerId;
  events.push({
    seq: state.meta.seq,
    type: 'VAGABOND_COALITION_FORMED',
    revealsHiddenInfo: false,
    vagabondPlayerId: vbPlayerId,
    partnerPlayerId: partnerId,
    cardId,
  });
}

export function handleVagabondInput(
  state: GameState,
  frame: Extract<
    Frame,
    | { kind: 'VAGABOND_BIRDSONG' }
    | { kind: 'VAGABOND_DAYLIGHT' }
    | { kind: 'VAGABOND_MOVE_FLOW' }
    | { kind: 'VAGABOND_BATTLE_FLOW' }
    | { kind: 'VAGABOND_AID_FLOW' }
    | { kind: 'VAGABOND_QUEST_FLOW' }
    | { kind: 'VAGABOND_STRIKE_FLOW' }
    | { kind: 'VAGABOND_REPAIR_FLOW' }
    | { kind: 'VAGABOND_SPECIAL_FLOW' }
    | { kind: 'VAGABOND_COALITION_FLOW' }
    | { kind: 'VAGABOND_SATCHEL_DISCARD' }
  >,
  input: DecisionInput,
  registry: HookRegistry,
  events: DomainEvent[],
): void {
  const vb = state.factions.vagabond!;
  const player = state.players[frame.playerId]!;

  switch (frame.kind) {
    case 'VAGABOND_BIRDSONG': {
      const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      if (frame.stage === 'REFRESH') {
        vb.items[opt]!.status = 'READY';
        frame.refreshRemaining -= 1;
        return;
      }
      if (opt !== 'PASS') {
        state.board.vagabondLocation = opt as LocationId;
      }
      state.execStack.pop();
      return;
    }

    case 'VAGABOND_DAYLIGHT': {
      const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      if (opt === 'END_DAYLIGHT') {
        state.execStack.pop();
        return;
      }
      if (opt === 'MOVE') {
        state.execStack.push({ kind: 'VAGABOND_MOVE_FLOW', playerId: frame.playerId, stage: 'DEST' });
        return;
      }
      if (opt === 'BATTLE') {
        const swordId = getVagabondItems(state, { damaged: false, status: 'READY', type: 'SWORD' })[0]!;
        vb.items[swordId]!.status = 'EXHAUSTED';
        state.execStack.push({
          kind: 'VAGABOND_BATTLE_FLOW',
          playerId: frame.playerId,
          stage: 'DEFENDER',
        });
        return;
      }
      if (opt === 'EXPLORE') {
        const loc = state.board.vagabondLocation as ClearingId;
        const torchId = getVagabondItems(state, { damaged: false, status: 'READY', type: 'TORCH' })[0]!;
        vb.items[torchId]!.status = 'EXHAUSTED';
        const clearing = state.board.clearings[loc];
        const slotIdx = clearing.slots.findIndex((s) => s.kind === 'RUIN');
        const ruinSlot = clearing.slots[slotIdx]!;
        if (ruinSlot.kind !== 'RUIN') throw new Error('No ruin slot to explore');
        const hiddenItemId = ruinSlot.hiddenItemId;
        clearing.slots[slotIdx] = { kind: 'EMPTY' };
        addItemToVagabond(state, hiddenItemId, 'READY');
        scoreVp(state, frame.playerId, 1, 'VAGABOND_EXPLORE_RUIN', events);
        events.push({
          seq: state.meta.seq,
          type: 'RUIN_EXPLORED',
          revealsHiddenInfo: true,
          vagabondPlayerId: frame.playerId,
          clearingId: loc,
          itemId: hiddenItemId,
          itemType: state.zones.items[hiddenItemId]!.type,
        });
        return;
      }
      if (opt === 'AID') {
        state.execStack.push({ kind: 'VAGABOND_AID_FLOW', playerId: frame.playerId, stage: 'TARGET' });
        return;
      }
      if (opt.startsWith('QUEST:')) {
        const questId = opt.slice(6);
        const [i1, i2] = findQuestItems(state, questId)!;
        vb.items[i1]!.status = 'EXHAUSTED';
        vb.items[i2]!.status = 'EXHAUSTED';
        state.execStack.push({
          kind: 'VAGABOND_QUEST_FLOW',
          playerId: frame.playerId,
          stage: 'REWARD',
          questId,
        });
        return;
      }
      if (opt === 'STRIKE') {
        const xbowId = getVagabondItems(state, { damaged: false, status: 'READY', type: 'CROSSBOW' })[0]!;
        vb.items[xbowId]!.status = 'EXHAUSTED';
        state.execStack.push({ kind: 'VAGABOND_STRIKE_FLOW', playerId: frame.playerId, stage: 'TARGET' });
        return;
      }
      if (opt === 'REPAIR') {
        const hammerId = getVagabondItems(state, { damaged: false, status: 'READY', type: 'HAMMER' })[0]!;
        vb.items[hammerId]!.status = 'EXHAUSTED';
        state.execStack.push({
          kind: 'VAGABOND_REPAIR_FLOW',
          playerId: frame.playerId,
          maxRepairs: 1,
        });
        return;
      }
      if (opt.startsWith('CRAFT:')) {
        executeCraftCard(state, frame.playerId, opt.slice(6), registry, events);
        return;
      }
      if (opt === 'SPECIAL') {
        const torchId = getVagabondItems(state, { damaged: false, status: 'READY', type: 'TORCH' })[0]!;
        vb.items[torchId]!.status = 'EXHAUSTED';
        if (vb.character === 'RANGER') {
          state.execStack.push({
            kind: 'VAGABOND_REPAIR_FLOW',
            playerId: frame.playerId,
            maxRepairs: 3,
            fromSpecial: true,
          });
        } else {
          state.execStack.push({
            kind: 'VAGABOND_SPECIAL_FLOW',
            playerId: frame.playerId,
            character: vb.character!,
          });
        }
        return;
      }
      if (opt.startsWith('COALITION:')) {
        state.execStack.push({
          kind: 'VAGABOND_COALITION_FLOW',
          playerId: frame.playerId,
          cardId: opt.slice(10),
        });
        return;
      }
      handleSharedDaylightChoice(state, frame.playerId, opt, registry, events);
      return;
    }

    case 'VAGABOND_MOVE_FLOW': {
      if (frame.stage === 'DEST') {
        const to = (input as Extract<DecisionInput, { kind: 'CHOOSE_LOCATION' }>)
          .locationId as ClearingId;
        const from = state.board.vagabondLocation!;
        const rules = registry.getMoveRules(state, frame.playerId, from, to);
        const bootsNeeded = 1 + rules.extraBootsCost;
        const readyBoots = getVagabondItems(state, { damaged: false, status: 'READY', type: 'BOOT' });
        for (let i = 0; i < bootsNeeded; i++) {
          vb.items[readyBoots[i]!]!.status = 'EXHAUSTED';
        }
        frame.to = to;
        frame.stage = 'ALLY';
        return;
      }

      const allyCount = Number((input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId);
      const from = state.board.vagabondLocation!;
      const to = frame.to!;
      const partner = getAlliedMovePartner(state, from, to, registry);
      state.execStack.pop();
      state.execStack.push({
        kind: 'ACTION_MOVE',
        playerId: frame.playerId,
        from,
        to,
        count: 1,
        ...(allyCount > 0 && partner
          ? { allyPlayerId: partner.allyPlayerId, allyCount }
          : {}),
      });
      return;
    }

    case 'VAGABOND_BATTLE_FLOW': {
      const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      if (frame.stage === 'DEFENDER') {
        frame.defenderId = opt;
        frame.stage = 'ALLY';
        return;
      }
      const clearingId = state.board.vagabondLocation as ClearingId;
      const ctx: BattleContext = {
        battleId: `battle_${state.meta.seq}`,
        clearingId,
        attackerPlayerId: frame.playerId,
        defenderPlayerId: frame.defenderId!,
        ...(opt !== 'NONE' ? { allyPlayerId: opt } : {}),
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

    case 'VAGABOND_AID_FLOW': {
      if (frame.stage === 'TARGET') {
        frame.targetPlayerId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
        frame.stage = 'CARD';
        return;
      }
      if (frame.stage === 'CARD') {
        frame.cardId = (input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>).cardIds[0]!;
        frame.stage = 'ITEM';
        return;
      }
      if (frame.stage === 'ITEM') {
        frame.exhaustItemId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
        finalizeAidCardAndItem(state, frame, events);
        return;
      }
      // TAKE_ITEM
      const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      const target = state.players[frame.targetPlayerId!]!;
      let takenItemId: ItemId | undefined;
      if (opt !== 'PASS') {
        takenItemId = opt.slice(5);
        const idx = target.craftedItems.indexOf(takenItemId);
        if (idx !== -1) target.craftedItems.splice(idx, 1);
        addItemToVagabond(state, takenItemId, 'READY');
      }
      events.push({
        seq: state.meta.seq,
        type: 'VAGABOND_AIDED',
        revealsHiddenInfo: false,
        vagabondPlayerId: frame.playerId,
        targetPlayerId: target.id,
        cardId: frame.cardId!,
        ...(takenItemId ? { takenItemId } : {}),
      });
      state.execStack.pop();
      return;
    }

    case 'VAGABOND_QUEST_FLOW': {
      const reward = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId as
        | 'VP'
        | 'DRAW_2';
      const questId = frame.questId!;
      const qDef = BASE_QUESTS.find((q) => q.id === questId)!;
      vb.completedQuests[qDef.suit] += 1;

      if (reward === 'VP') {
        scoreVp(state, frame.playerId, vb.completedQuests[qDef.suit], 'VAGABOND_QUEST', events);
      } else {
        drawCards(state, frame.playerId, 2, 'HAND', registry, events);
      }

      const idx = vb.activeQuests.indexOf(questId);
      if (idx !== -1) vb.activeQuests.splice(idx, 1);
      if (vb.questDeck.length > 0) {
        vb.activeQuests.push(vb.questDeck.shift()!);
      }

      events.push({
        seq: state.meta.seq,
        type: 'VAGABOND_QUEST_COMPLETED',
        revealsHiddenInfo: false,
        vagabondPlayerId: frame.playerId,
        questId,
        reward,
      });
      state.execStack.pop();
      return;
    }

    case 'VAGABOND_STRIKE_FLOW': {
      const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      if (frame.stage === 'TARGET') {
        frame.targetPlayerId = opt;
        frame.stage = 'PIECE';
        return;
      }
      const loc = state.board.vagabondLocation as ClearingId;
      applyStrikeCardboard(state, frame.playerId, frame.targetPlayerId!, loc, opt, registry, events);
      return;
    }

    case 'VAGABOND_REPAIR_FLOW': {
      const opt = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      if (opt === 'DONE') {
        state.execStack.pop();
        return;
      }
      addItemToVagabond(state, opt, 'EXHAUSTED');
      frame.maxRepairs -= 1;
      events.push({
        seq: state.meta.seq,
        type: 'VAGABOND_ITEM_REPAIRED',
        revealsHiddenInfo: false,
        vagabondPlayerId: frame.playerId,
        itemIds: [opt],
      });
      if (frame.maxRepairs <= 0) {
        state.execStack.pop();
      }
      return;
    }

    case 'VAGABOND_SPECIAL_FLOW': {
      if (frame.character === 'THIEF') {
        const targetId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
        executeThiefSteal(state, frame.playerId, targetId, events);
        state.execStack.pop();
        return;
      }
      // TINKER
      const cardId = (input as Extract<DecisionInput, { kind: 'CHOOSE_CARDS' }>).cardIds[0]!;
      const idx = state.zones.discardPile.indexOf(cardId);
      if (idx !== -1) state.zones.discardPile.splice(idx, 1);
      player.hand.push(cardId);
      state.execStack.pop();
      return;
    }

    case 'VAGABOND_COALITION_FLOW': {
      const partnerId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      formCoalition(state, frame.playerId, partnerId, frame.cardId, events);
      state.execStack.pop();
      return;
    }

    case 'VAGABOND_SATCHEL_DISCARD': {
      const itemId = (input as Extract<DecisionInput, { kind: 'CHOOSE_OPTION' }>).optionId;
      delete vb.items[itemId];
      state.zones.removedItems.push(itemId);
      events.push({
        seq: state.meta.seq,
        type: 'VAGABOND_ITEM_REMOVED',
        revealsHiddenInfo: false,
        vagabondPlayerId: frame.playerId,
        itemId,
      });
      return;
    }
  }
}
