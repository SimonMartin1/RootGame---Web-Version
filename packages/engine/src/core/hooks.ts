import { AUTUMN_MAP, isClearingId } from '../data/autumnMap.js';
import { getCardDef } from '../data/cards.js';
import type {
  BattleParamsResult,
  CanPlacePieceContext,
  HookEntry,
  MoveRulesResult,
} from '../types/hooks.js';
import type {
  ClearingId,
  FactionId,
  HookId,
  LocationId,
  PlayerId,
  Suit,
} from '../types/ids.js';
import type { BattleContext, PendingTrigger, RemovalCause, RemovedPieceRecord } from '../types/frames.js';
import type { GameState } from '../types/state.js';

export function findPlayerByFaction(
  state: GameState,
  faction: FactionId,
): PlayerId | null {
  for (const p of Object.values(state.players)) {
    if (p.faction === faction) return p.id;
  }
  return null;
}

export function cardMatchesSuit(cardSuit: Suit, targetSuit: Suit): boolean {
  if (targetSuit === 'BIRD') return cardSuit === 'BIRD';
  return cardSuit === targetSuit || cardSuit === 'BIRD';
}

export function countVagabondUndamagedItems(
  state: GameState,
  itemType: 'SWORD' | 'HAMMER' | 'BAG' | 'TEA' | 'COIN',
): number {
  const vb = state.factions.vagabond;
  if (!vb) return 0;
  let count = 0;
  for (const [itemId, itemState] of Object.entries(vb.items)) {
    if (itemState.zone === 'DAMAGED') continue;
    const def = state.zones.items[itemId];
    if (def && def.type === itemType) {
      count += 1;
    }
  }
  return count;
}

const HOOK_DEFINITIONS: Record<HookId, HookEntry> = {
  MARQUISE_KEEP_PROTECTION: {
    id: 'MARQUISE_KEEP_PROTECTION',
    source: 'FACTION',
    priority: 100,
    canPlacePiece(ctx: CanPlacePieceContext) {
      if (ctx.state.factions.marquise?.keepDestroyed) return 'ALLOW';
      const clearing = ctx.state.board.clearings[ctx.clearingId];
      if ((clearing.tokens.MARQUISE_KEEP ?? 0) > 0 && ctx.actorFaction !== 'MARQUISE') {
        return 'FORBIDDEN';
      }
      return 'ALLOW';
    },
  },

  MARQUISE_FIELD_HOSPITALS: {
    id: 'MARQUISE_FIELD_HOSPITALS',
    source: 'FACTION',
    priority: 100,
    onPiecesRemovedBatch(state, clearingId, _cause, removed) {
      const marquise = state.factions.marquise;
      if (!marquise || marquise.keepDestroyed) return { triggers: [] };
      const marquiseId = findPlayerByFaction(state, 'MARQUISE');
      if (!marquiseId) return { triggers: [] };

      const warriorCount = removed.filter(
        (r) => r.ownerFaction === 'MARQUISE' && r.pieceKind === 'WARRIOR',
      ).length;
      if (warriorCount === 0) return { triggers: [] };

      const clearingSuit = AUTUMN_MAP.clearings[clearingId].suit;
      const marquisePlayer = state.players[marquiseId];
      const hasValidCard =
        marquisePlayer?.hand.some((cId) => cardMatchesSuit(getCardDef(cId).suit, clearingSuit)) ??
        false;
      if (!hasValidCard) return { triggers: [] };

      return {
        triggers: [
          {
            triggerId: `fh_${state.meta.seq}_${clearingId}`,
            kind: 'FIELD_HOSPITALS',
            marquisePlayerId: marquiseId,
            clearingId,
            warriorCount,
          },
        ],
      };
    },
  },

  EYRIE_LORDS_OF_THE_FOREST: {
    id: 'EYRIE_LORDS_OF_THE_FOREST',
    source: 'FACTION',
    priority: 100,
    calculateRule(state, _clearingId, counts, currentRuler) {
      if (currentRuler !== null) return undefined;
      const eyrieId = findPlayerByFaction(state, 'EYRIE');
      if (!eyrieId) return undefined;
      const maxCount = Math.max(0, ...Object.values(counts));
      if (maxCount > 0 && (counts[eyrieId] ?? 0) === maxCount) {
        return eyrieId;
      }
      return undefined;
    },
  },

  EYRIE_DISDAIN_FOR_TRADE: {
    id: 'EYRIE_DISDAIN_FOR_TRADE',
    source: 'FACTION',
    priority: 100,
    modifyCraftScore(state, crafterId, isItem, currentVp) {
      const player = state.players[crafterId];
      if (!player || player.faction !== 'EYRIE' || !isItem) return currentVp;
      if (state.factions.eyrie?.currentLeader === 'BUILDER') return currentVp;
      return Math.min(currentVp, 1);
    },
  },

  EYRIE_COMMANDER_ATTACK_HIT: {
    id: 'EYRIE_COMMANDER_ATTACK_HIT',
    source: 'FACTION',
    priority: 100,
    modifyBattleParams(state, ctx, acc) {
      const attacker = state.players[ctx.attackerPlayerId];
      if (
        attacker?.faction === 'EYRIE' &&
        state.factions.eyrie?.currentLeader === 'COMMANDER'
      ) {
        return { ...acc, attackerAutoExtraHits: acc.attackerAutoExtraHits + 1 };
      }
      return acc;
    },
  },

  EYRIE_DESPOT_INFAMY_VP: {
    id: 'EYRIE_DESPOT_INFAMY_VP',
    source: 'FACTION',
    priority: 100,
  },

  ALLIANCE_GUERRILLA_WAR: {
    id: 'ALLIANCE_GUERRILLA_WAR',
    source: 'FACTION',
    priority: 100,
    modifyBattleParams(state, ctx, acc) {
      const defender = state.players[ctx.defenderPlayerId];
      if (defender?.faction === 'ALLIANCE') {
        return { ...acc, swapDiceToDefender: true };
      }
      return acc;
    },
  },

  ALLIANCE_OUTRAGE: {
    id: 'ALLIANCE_OUTRAGE',
    source: 'FACTION',
    priority: 100,
    onAfterMove(state, moverPlayerId, _from, to) {
      if (!isClearingId(to)) return [];
      const allianceId = findPlayerByFaction(state, 'ALLIANCE');
      if (!allianceId || moverPlayerId === allianceId) return [];
      const clearing = state.board.clearings[to];
      if ((clearing.tokens.ALLIANCE_SYMPATHY ?? 0) === 0) return [];
      const mover = state.players[moverPlayerId];
      if (!mover || mover.faction === 'VAGABOND') return [];

      return [
        {
          triggerId: `outrage_move_${state.meta.seq}_${to}_${moverPlayerId}`,
          kind: 'OUTRAGE',
          infractorPlayerId: moverPlayerId,
          alliancePlayerId: allianceId,
          clearingId: to,
          cause: 'MOVE',
        },
      ];
    },
    onPiecesRemovedBatch(state, clearingId, _cause, removed, removerPlayerId) {
      const allianceId = findPlayerByFaction(state, 'ALLIANCE');
      if (!allianceId || !removerPlayerId || removerPlayerId === allianceId) {
        return { triggers: [] };
      }
      const sympathyRemoved = removed.some(
        (r) => r.ownerFaction === 'ALLIANCE' && r.tokenType === 'ALLIANCE_SYMPATHY',
      );
      if (!sympathyRemoved) return { triggers: [] };

      return {
        triggers: [
          {
            triggerId: `outrage_rem_${state.meta.seq}_${clearingId}_${removerPlayerId}`,
            kind: 'OUTRAGE',
            infractorPlayerId: removerPlayerId,
            alliancePlayerId: allianceId,
            clearingId,
            cause: 'SYMPATHY_REMOVED',
          },
        ],
      };
    },
  },

  ALLIANCE_MARTIAL_LAW: {
    id: 'ALLIANCE_MARTIAL_LAW',
    source: 'FACTION',
    priority: 100,
    modifySpreadCost(state, clearingId, currentCost) {
      const clearing = state.board.clearings[clearingId];
      for (const [faction, count] of Object.entries(clearing.warriors)) {
        if (faction !== 'ALLIANCE' && (count ?? 0) >= 3) {
          return currentCost + 1;
        }
      }
      return currentCost;
    },
  },

  ALLIANCE_BASE_LOSS: {
    id: 'ALLIANCE_BASE_LOSS',
    source: 'FACTION',
    priority: 100,
    onPiecesRemovedBatch(state, clearingId, _cause, removed) {
      const allianceId = findPlayerByFaction(state, 'ALLIANCE');
      if (!allianceId) return { triggers: [] };
      const triggers: PendingTrigger[] = [];
      for (const rec of removed) {
        if (rec.ownerFaction === 'ALLIANCE' && rec.pieceKind === 'BUILDING' && rec.buildingType) {
          const baseSuit =
            rec.buildingType === 'ALLIANCE_BASE_FOX'
              ? 'FOX'
              : rec.buildingType === 'ALLIANCE_BASE_RABBIT'
                ? 'RABBIT'
                : 'MOUSE';
          triggers.push({
            triggerId: `wa_base_${state.meta.seq}_${clearingId}_${baseSuit}`,
            kind: 'WA_BASE_LOSS',
            alliancePlayerId: allianceId,
            baseSuit,
          });
        }
      }
      return { triggers };
    },
  },

  VAGABOND_NIMBLE: {
    id: 'VAGABOND_NIMBLE',
    source: 'FACTION',
    priority: 100,
    modifyMoveRules(state, playerId, _from, _to, acc) {
      if (state.players[playerId]?.faction === 'VAGABOND') {
        return { ...acc, ignoresRule: true, canEnterForest: true };
      }
      return acc;
    },
  },

  VAGABOND_HOSTILE_MOVE: {
    id: 'VAGABOND_HOSTILE_MOVE',
    source: 'FACTION',
    priority: 100,
    modifyMoveRules(state, playerId, _from, to, acc) {
      if (state.players[playerId]?.faction !== 'VAGABOND' || !isClearingId(to)) {
        return acc;
      }
      const vb = state.factions.vagabond;
      if (!vb) return acc;
      const clearing = state.board.clearings[to];
      for (const [targetPlayerId, rel] of Object.entries(vb.relationships)) {
        if (rel === 'HOSTILE') {
          const targetFaction = state.players[targetPlayerId]?.faction;
          if (targetFaction && (clearing.warriors[targetFaction] ?? 0) > 0) {
            return { ...acc, extraBootsCost: acc.extraBootsCost + 1 };
          }
        }
      }
      return acc;
    },
  },

  VAGABOND_BATTLE_SWORDS: {
    id: 'VAGABOND_BATTLE_SWORDS',
    source: 'FACTION',
    priority: 100,
    modifyBattleParams(state, ctx, acc) {
      const attacker = state.players[ctx.attackerPlayerId];
      const defender = state.players[ctx.defenderPlayerId];
      const swords = countVagabondUndamagedItems(state, 'SWORD');
      const clearing = state.board.clearings[ctx.clearingId];

      let next = { ...acc };
      if (attacker?.faction === 'VAGABOND') {
        let allyWarriors = 0;
        if (ctx.allyPlayerId) {
          const allyFaction = state.players[ctx.allyPlayerId]?.faction;
          if (allyFaction) allyWarriors = clearing.warriors[allyFaction] ?? 0;
        }
        next.attackerDieCap = swords + allyWarriors;
      }
      if (defender?.faction === 'VAGABOND') {
        next.defenderDieCap = swords;
      }
      return next;
    },
  },

  VAGABOND_HOSTILE_AND_INFAMY: {
    id: 'VAGABOND_HOSTILE_AND_INFAMY',
    source: 'FACTION',
    priority: 100,
  },

  CARD_ARMORERS: {
    id: 'CARD_ARMORERS',
    source: 'CARD',
    priority: 200,
    onBattleMitigation(state, ctx) {
      const res: Array<{ side: 'ATTACKER' | 'DEFENDER'; hookId: HookId }> = [];
      const hasArmorers = (playerId: PlayerId) =>
        state.players[playerId]?.craftedCards.some((c) => c.startsWith('armorers_')) ?? false;
      if (hasArmorers(ctx.attackerPlayerId)) {
        res.push({ side: 'ATTACKER', hookId: 'CARD_ARMORERS' });
      }
      if (hasArmorers(ctx.defenderPlayerId)) {
        res.push({ side: 'DEFENDER', hookId: 'CARD_ARMORERS' });
      }
      return res;
    },
  },

  CARD_SAPPERS: {
    id: 'CARD_SAPPERS',
    source: 'CARD',
    priority: 200,
    onBattleModifiers(state, ctx) {
      const defHas =
        state.players[ctx.defenderPlayerId]?.craftedCards.some((c) => c.startsWith('sappers_')) ??
        false;
      return defHas ? [{ side: 'DEFENDER', hookId: 'CARD_SAPPERS' }] : [];
    },
  },

  CARD_BRUTAL_TACTICS: {
    id: 'CARD_BRUTAL_TACTICS',
    source: 'CARD',
    priority: 200,
    onBattleModifiers(state, ctx) {
      const atkHas =
        state.players[ctx.attackerPlayerId]?.craftedCards.some((c) =>
          c.startsWith('brutal_tactics_'),
        ) ?? false;
      return atkHas ? [{ side: 'ATTACKER', hookId: 'CARD_BRUTAL_TACTICS' }] : [];
    },
  },

  CARD_SCOUTING_PARTY: {
    id: 'CARD_SCOUTING_PARTY',
    source: 'CARD',
    priority: 200,
    modifyBattleParams(state, ctx, acc) {
      const atkHas =
        state.players[ctx.attackerPlayerId]?.craftedCards.some((c) =>
          c.startsWith('scouting_party_'),
        ) ?? false;
      if (atkHas) {
        return { ...acc, skipAmbush: true };
      }
      return acc;
    },
  },

  CARD_ROYAL_CLAIM: { id: 'CARD_ROYAL_CLAIM', source: 'CARD', priority: 200 },
  CARD_STAND_AND_DELIVER: { id: 'CARD_STAND_AND_DELIVER', source: 'CARD', priority: 200 },
  CARD_TAX_COLLECTOR: { id: 'CARD_TAX_COLLECTOR', source: 'CARD', priority: 200 },
  CARD_CODEBREAKERS: { id: 'CARD_CODEBREAKERS', source: 'CARD', priority: 200 },
  CARD_BETTER_BURROW_BANK: { id: 'CARD_BETTER_BURROW_BANK', source: 'CARD', priority: 200 },
  CARD_COBBLER: { id: 'CARD_COBBLER', source: 'CARD', priority: 200 },
  CARD_COMMAND_WARREN: { id: 'CARD_COMMAND_WARREN', source: 'CARD', priority: 200 },

  BASE_DOMINANCE_RECYCLE: {
    id: 'BASE_DOMINANCE_RECYCLE',
    source: 'BASE_RULE',
    priority: 10,
    onCardDiscarded(_state, _cardId, _suit, kind) {
      return kind === 'DOMINANCE' ? 'AVAILABLE_DOMINANCE' : 'DISCARD_PILE';
    },
  },

  BASE_VICTORY_CHECK: {
    id: 'BASE_VICTORY_CHECK',
    source: 'BASE_RULE',
    priority: 10,
  },
};

export class HookRegistry {
  private readonly hooks: HookEntry[];

  constructor(hooks: HookEntry[]) {
    this.hooks = [...hooks].sort((a, b) => b.priority - a.priority);
  }

  getHooks(): readonly HookEntry[] {
    return this.hooks;
  }

  canPlacePiece(ctx: CanPlacePieceContext): boolean {
    for (const hook of this.hooks) {
      if (hook.canPlacePiece && hook.canPlacePiece(ctx) === 'FORBIDDEN') {
        return false;
      }
    }
    return true;
  }

  getMoveRules(
    state: GameState,
    playerId: PlayerId,
    from: LocationId,
    to: LocationId,
  ): MoveRulesResult {
    let acc: MoveRulesResult = {
      ignoresRule: false,
      canEnterForest: false,
      extraBootsCost: 0,
    };
    for (const hook of this.hooks) {
      if (hook.modifyMoveRules) {
        acc = hook.modifyMoveRules(state, playerId, from, to, acc);
      }
    }
    return acc;
  }

  getBattleParams(state: GameState, ctx: BattleContext): BattleParamsResult {
    const clearing = state.board.clearings[ctx.clearingId];
    const atkFaction = state.players[ctx.attackerPlayerId]?.faction;
    const defFaction = state.players[ctx.defenderPlayerId]?.faction;

    let acc: BattleParamsResult = {
      skipAmbush: false,
      swapDiceToDefender: false,
      attackerDieCap: atkFaction ? (clearing.warriors[atkFaction] ?? 0) : 0,
      defenderDieCap: defFaction ? (clearing.warriors[defFaction] ?? 0) : 0,
      attackerAutoExtraHits: 0,
      defenderAutoExtraHits: 0,
    };

    for (const hook of this.hooks) {
      if (hook.modifyBattleParams) {
        acc = hook.modifyBattleParams(state, ctx, acc);
      }
    }
    return acc;
  }

  collectAfterMoveTriggers(
    state: GameState,
    moverPlayerId: PlayerId,
    from: LocationId,
    to: LocationId,
  ): PendingTrigger[] {
    const triggers: PendingTrigger[] = [];
    for (const hook of this.hooks) {
      if (hook.onAfterMove) {
        triggers.push(...hook.onAfterMove(state, moverPlayerId, from, to));
      }
    }
    return triggers;
  }

  collectPieceRemovalTriggers(
    state: GameState,
    clearingId: ClearingId,
    cause: RemovalCause,
    removed: RemovedPieceRecord[],
    removerPlayerId: PlayerId | null,
  ): PendingTrigger[] {
    const triggers: PendingTrigger[] = [];
    for (const hook of this.hooks) {
      if (hook.onPiecesRemovedBatch) {
        const res = hook.onPiecesRemovedBatch(state, clearingId, cause, removed, removerPlayerId);
        triggers.push(...res.triggers);
      }
    }
    return triggers;
  }

  hasBattleModifier(
    state: GameState,
    ctx: BattleContext,
    side: 'ATTACKER' | 'DEFENDER',
    hookId: HookId,
  ): boolean {
    for (const hook of this.hooks) {
      if (hook.onBattleModifiers) {
        const list = hook.onBattleModifiers(state, ctx);
        if (list.some((m) => m.side === side && m.hookId === hookId)) return true;
      }
    }
    return false;
  }

  hasBattleMitigation(
    state: GameState,
    ctx: BattleContext,
    side: 'ATTACKER' | 'DEFENDER',
    hookId: HookId,
  ): boolean {
    for (const hook of this.hooks) {
      if (hook.onBattleMitigation) {
        const list = hook.onBattleMitigation(state, ctx);
        if (list.some((m) => m.side === side && m.hookId === hookId)) return true;
      }
    }
    return false;
  }

  getDiscardDestination(
    state: GameState,
    cardId: string,
    suit: Suit,
    kind: string,
  ): 'AVAILABLE_DOMINANCE' | 'DISCARD_PILE' {
    for (const hook of this.hooks) {
      if (hook.onCardDiscarded) {
        const dest = hook.onCardDiscarded(state, cardId, suit, kind);
        if (dest === 'AVAILABLE_DOMINANCE') return 'AVAILABLE_DOMINANCE';
      }
    }
    return 'DISCARD_PILE';
  }

  modifyCraftScore(
    state: GameState,
    crafterId: PlayerId,
    isItem: boolean,
    baseVp: number,
  ): number {
    let vp = baseVp;
    for (const hook of this.hooks) {
      if (hook.modifyCraftScore) {
        vp = hook.modifyCraftScore(state, crafterId, isItem, vp);
      }
    }
    return vp;
  }

  modifySpreadCost(
    state: GameState,
    clearingId: ClearingId,
    baseCost: number,
  ): number {
    let cost = baseCost;
    for (const hook of this.hooks) {
      if (hook.modifySpreadCost) {
        cost = hook.modifySpreadCost(state, clearingId, cost);
      }
    }
    return cost;
  }
}

export function buildHookRegistry(state: GameState): HookRegistry {
  const hookIds = new Set<HookId>(['BASE_DOMINANCE_RECYCLE', 'BASE_VICTORY_CHECK']);

  if (state.factions.marquise) {
    hookIds.add('MARQUISE_KEEP_PROTECTION');
    hookIds.add('MARQUISE_FIELD_HOSPITALS');
  }
  if (state.factions.eyrie) {
    hookIds.add('EYRIE_LORDS_OF_THE_FOREST');
    hookIds.add('EYRIE_DISDAIN_FOR_TRADE');
    hookIds.add('EYRIE_COMMANDER_ATTACK_HIT');
    hookIds.add('EYRIE_DESPOT_INFAMY_VP');
  }
  if (state.factions.alliance) {
    hookIds.add('ALLIANCE_GUERRILLA_WAR');
    hookIds.add('ALLIANCE_OUTRAGE');
    hookIds.add('ALLIANCE_MARTIAL_LAW');
    hookIds.add('ALLIANCE_BASE_LOSS');
  }
  if (state.factions.vagabond) {
    hookIds.add('VAGABOND_NIMBLE');
    hookIds.add('VAGABOND_HOSTILE_MOVE');
    hookIds.add('VAGABOND_BATTLE_SWORDS');
    hookIds.add('VAGABOND_HOSTILE_AND_INFAMY');
  }

  for (const player of Object.values(state.players)) {
    for (const cardId of player.craftedCards) {
      const def = getCardDef(cardId);
      for (const h of def.hookIds) {
        hookIds.add(h);
      }
    }
  }

  const entries: HookEntry[] = [];
  for (const id of hookIds) {
    entries.push(HOOK_DEFINITIONS[id]);
  }
  return new HookRegistry(entries);
}
