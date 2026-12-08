import {
  type CardId,
  type ClearingId,
  type DecisionReason,
  type FactionId,
  type LocationId,
  type PlayerId,
  type PlayerView,
  type RedactedEvent,
} from '@root/engine';
import {
  BUILDING_ES,
  cardNameEs,
  clearingNum,
  DECREE_COL_ES,
  FACTION_ES,
  ITEM_ES,
  LEADER_ES,
  PHASE_ES,
  pluralEs,
  questNameEs,
  SUIT_ES,
  TOKEN_ES,
} from './i18n.js';

export type AnimationSpeed = '1x' | '2x' | 'SKIP';
export type AnimationTier = 'T1' | 'T2' | 'T3' | 'T4';

export interface FloatingDelta {
  id: string;
  clearingId: ClearingId;
  label: string;
  color: string;
  isVp?: boolean;
  staggerIndex: number;
}

export interface BattleOverlayState {
  battleId: string;
  clearingId: ClearingId;
  attackerPlayerId: PlayerId;
  defenderPlayerId: PlayerId;
  attackerFaction: FactionId;
  defenderFaction: FactionId;
  stage: 'AMBUSH' | 'ROLLING' | 'RESULT';
  ambushNote: string | null;
  dice: [number, number] | null;
  attackerRolledHits: number;
  defenderRolledHits: number;
  guerrillaWar: boolean;
  defenseless: boolean;
  modifiers: string[];
  removedSummary: string[];
  vpGained: number;
  finished: boolean;
}

export type PlaybackBeat =
  | {
      id: string;
      tier: 'T1';
      faction: FactionId;
      title: string;
      subtitle: string;
      durationMs: number;
    }
  | {
      id: string;
      tier: 'T2';
      faction: FactionId;
      cardId: CardId | null;
      hiddenCard?: boolean;
      tag?: string;
      isInterrupt?: boolean;
      subtitle: string;
      durationMs: number;
    }
  | {
      id: string;
      tier: 'T3';
      kind: 'MOVE';
      faction: FactionId;
      from: LocationId;
      to: LocationId;
      count: number;
      durationMs: number;
    }
  | {
      id: string;
      tier: 'T4';
      deltas: FloatingDelta[];
      durationMs: number;
    };

export interface LastActionFocus {
  clearingId: ClearingId;
  color: string;
  byPlayerId: PlayerId | null;
}

const BATTLE_REASONS = new Set<DecisionReason>([
  'AMBUSH_DEFENDER',
  'AMBUSH_COUNTER',
  'BRUTAL_TACTICS',
  'SAPPERS',
  'ARMORERS_ATTACKER',
  'ARMORERS_DEFENDER',
  'ASSIGN_BATTLE_LOSSES',
  'ASSIGN_AMBUSH_LOSSES',
]);

export function isBattleDecisionReason(reason: DecisionReason | undefined): boolean {
  return reason !== undefined && BATTLE_REASONS.has(reason);
}

let beatCounter = 0;
function nextBeatId(prefix: string): string {
  beatCounter += 1;
  return `${prefix}-${beatCounter}`;
}

export function extractPlaybackUpdates(
  view: PlayerView,
  newEvents: RedactedEvent[],
  prevBattle: BattleOverlayState | null,
  omitCinematic: boolean,
): {
  beats: PlaybackBeat[];
  nextBattle: BattleOverlayState | null;
  lastActionFocus: LastActionFocus | null;
} {
  const beats: PlaybackBeat[] = [];
  const deltas: FloatingDelta[] = [];
  let battle = prevBattle
    ? {
        ...prevBattle,
        modifiers: [...prevBattle.modifiers],
        removedSummary: [...prevBattle.removedSummary],
      }
    : null;
  let lastActionFocus: LastActionFocus | null = null;
  const activeTurnId = view.turn.order[view.turn.activePlayerIndex];
  const pendingNonBattleVps: Array<{ playerId: PlayerId; amount: number }> = [];
  const hasInlineVpDelta = newEvents.some(
    (e) => e.type === 'WA_SYMPATHY_SPREAD' || e.type === 'WA_ORGANIZED' || e.type === 'RUIN_EXPLORED',
  );

  // 1. T1 Cinematic turn announcement (derived strictly from TURN_STARTED event)
  if (!omitCinematic) {
    const turnEv = newEvents.find((e) => e.type === 'TURN_STARTED');
    if (turnEv && turnEv.type === 'TURN_STARTED') {
      const p = view.players[turnEv.playerId];
      if (p) {
        const fMeta = FACTION_ES[p.faction];
        beats.push({
          id: nextBeatId('t1-turn'),
          tier: 'T1',
          faction: p.faction,
          title: `Turno de ${fMeta.name}`,
          subtitle: `Ronda ${turnEv.roundNumber} · ${PHASE_ES[view.turn.phase]}`,
          durationMs: 1300,
        });
      }
    }
  }

  for (const ev of newEvents) {
    // T3: Local Board Movement
    if (ev.type === 'PIECES_MOVED') {
      beats.push({
        id: nextBeatId('t3-move'),
        tier: 'T3',
        kind: 'MOVE',
        faction: ev.faction,
        from: ev.from,
        to: ev.to,
        count: ev.count,
        durationMs: 560,
      });
      if (ev.to.startsWith('C')) {
        lastActionFocus = {
          clearingId: ev.to as ClearingId,
          color: FACTION_ES[ev.faction].color,
          byPlayerId: ev.playerId,
        };
      }
      continue;
    }

    // T3: Step-by-Step Battle Tracking
    if (ev.type === 'BATTLE_STARTED') {
      const attP = view.players[ev.attackerPlayerId];
      const defP = view.players[ev.defenderPlayerId];
      const attFaction = attP?.faction ?? 'MARQUISE';
      const defFaction = defP?.faction ?? 'EYRIE';
      const defWarriorsNow =
        defFaction === 'VAGABOND'
          ? 1
          : (view.board.clearings[ev.clearingId].warriors[defFaction] ?? 0);

      const modifiers: string[] = [];
      if (attFaction === 'EYRIE' && view.factions.eyrie?.currentLeader === 'COMMANDER') {
        modifiers.push('Comandante (+1 golpe)');
      }
      if (defWarriorsNow === 0 && defFaction !== 'VAGABOND') {
        modifiers.push('Indefenso (+1 golpe)');
      }
      if (defFaction === 'ALLIANCE') {
        modifiers.push('Guerra de Guerrillas');
      }
      battle = {
        battleId: ev.battleId,
        clearingId: ev.clearingId,
        attackerPlayerId: ev.attackerPlayerId,
        defenderPlayerId: ev.defenderPlayerId,
        attackerFaction: attFaction,
        defenderFaction: defFaction,
        stage: 'AMBUSH',
        ambushNote: null,
        dice: null,
        attackerRolledHits: 0,
        defenderRolledHits: 0,
        guerrillaWar: defFaction === 'ALLIANCE',
        defenseless: defWarriorsNow === 0 && defFaction !== 'VAGABOND',
        modifiers,
        removedSummary: [],
        vpGained: 0,
        finished: false,
      };
      lastActionFocus = {
        clearingId: ev.clearingId,
        color: '#dc2626',
        byPlayerId: ev.attackerPlayerId,
      };
      continue;
    }

    if (ev.type === 'AMBUSH_PLAYED') {
      const f = view.players[ev.playerId]?.faction ?? 'MARQUISE';
      if (battle && battle.battleId === ev.battleId) {
        battle.stage = 'AMBUSH';
        battle.ambushNote = `${FACTION_ES[f].name} jugó ${cardNameEs(ev.cardId)} (+2 golpes)`;
      }
      beats.push({
        id: nextBeatId('t2-ambush'),
        tier: 'T2',
        faction: f,
        cardId: ev.cardId,
        tag: '¡EMBOSCADA!',
        isInterrupt: true,
        subtitle: `${FACTION_ES[f].name} tendió una Emboscada`,
        durationMs: 1650,
      });
      continue;
    }

    if (ev.type === 'AMBUSH_CANCELED') {
      if (battle && battle.battleId === ev.battleId) {
        battle.ambushNote = `¡Emboscada cancelada con ${cardNameEs(ev.attackerCardId)}!`;
      }
      continue;
    }

    if (ev.type === 'DICE_ROLLED') {
      if (battle && battle.battleId === ev.battleId) {
        battle.stage = 'ROLLING';
        battle.dice = ev.dice;
        battle.attackerRolledHits = ev.attackerRolledHits;
        battle.defenderRolledHits = ev.defenderRolledHits;
      }
      continue;
    }

    if (ev.type === 'BATTLE_MODIFIER_USED') {
      if (battle && battle.battleId === ev.battleId) {
        const label =
          ev.cardName === 'BRUTAL_TACTICS'
            ? `Tácticas Brutales (+${ev.extraHits})`
            : ev.cardName === 'SAPPERS'
              ? `Zapadores (+${ev.extraHits})`
              : `Comandante (+${ev.extraHits})`;
        if (!battle.modifiers.includes(label)) battle.modifiers.push(label);
      }
      continue;
    }

    if (ev.type === 'BATTLE_MITIGATION_USED') {
      const f = view.players[ev.playerId]?.faction ?? 'MARQUISE';
      if (battle && battle.battleId === ev.battleId) {
        battle.modifiers.push(`Armeros (${FACTION_ES[f].short})`);
      }
      beats.push({
        id: nextBeatId('t2-mitig'),
        tier: 'T2',
        faction: f,
        cardId: ev.cardId,
        tag: 'ARMEROS',
        isInterrupt: true,
        subtitle: `${FACTION_ES[f].name} usó ${cardNameEs(ev.cardId)}`,
        durationMs: 1600,
      });
      continue;
    }

    // T1: Major Game Events (Omitted if omitCinematic)
    if (ev.type === 'EYRIE_LEADER_CHOSEN' && !omitCinematic) {
      beats.push({
        id: nextBeatId('t1-leader'),
        tier: 'T1',
        faction: 'EYRIE',
        title: `Nuevo Líder: ${LEADER_ES[ev.leaderId]}`,
        subtitle: 'Nido de Águilas proclamó a su nuevo líder',
        durationMs: 1450,
      });
      continue;
    }

    if (ev.type === 'EYRIE_TURMOIL' && !omitCinematic) {
      beats.push({
        id: nextBeatId('t1-turmoil'),
        tier: 'T1',
        faction: 'EYRIE',
        title: '¡Crisis del Nido!',
        subtitle: `Purgó ${pluralEs(ev.purgedCardIds.length, 'carta', 'cartas')} del Decreto (-${ev.vpLost} PV)`,
        durationMs: 1500,
      });
      continue;
    }

    if (ev.type === 'WA_REVOLT') {
      if (!omitCinematic) {
        beats.push({
          id: nextBeatId('t1-revolt'),
          tier: 'T1',
          faction: 'ALLIANCE',
          title: `¡Revuelta en Claro ${clearingNum(ev.clearingId)}!`,
          subtitle: `Base ${SUIT_ES[ev.baseSuit].label} levantada (+${pluralEs(ev.warriorsPlaced, 'guerrero', 'guerreros')})`,
          durationMs: 1500,
        });
      }
      lastActionFocus = {
        clearingId: ev.clearingId,
        color: FACTION_ES.ALLIANCE.color,
        byPlayerId: ev.alliancePlayerId,
      };
      continue;
    }

    if (ev.type === 'VAGABOND_QUEST_COMPLETED' && !omitCinematic) {
      beats.push({
        id: nextBeatId('t1-quest'),
        tier: 'T1',
        faction: 'VAGABOND',
        title: '¡Misión Completada!',
        subtitle: `${questNameEs(ev.questId)} (${ev.reward === 'VP' ? 'PV extra' : '+2 cartas'})`,
        durationMs: 1450,
      });
      continue;
    }

    if (ev.type === 'VAGABOND_COALITION_FORMED' && !omitCinematic) {
      const partner = view.players[ev.partnerPlayerId];
      beats.push({
        id: nextBeatId('t1-coalition'),
        tier: 'T1',
        faction: 'VAGABOND',
        title: '¡Coalición Formada!',
        subtitle: `El Vagabundo se alió con ${partner ? FACTION_ES[partner.faction].name : 'un jugador'}`,
        durationMs: 1500,
      });
      continue;
    }

    if (ev.type === 'DOMINANCE_ACTIVATED') {
      const f = view.players[ev.playerId]?.faction ?? 'MARQUISE';
      if (!omitCinematic) {
        beats.push({
          id: nextBeatId('t1-dom'),
          tier: 'T1',
          faction: f,
          title: `¡Dominación (${SUIT_ES[ev.suit].label})!`,
          subtitle: `${FACTION_ES[f].name} activó una condición alternativa de victoria`,
          durationMs: 1500,
        });
      }
      beats.push({
        id: nextBeatId('t2-dom'),
        tier: 'T2',
        faction: f,
        cardId: ev.cardId,
        tag: 'DOMINACIÓN',
        subtitle: `${FACTION_ES[f].name} activó ${cardNameEs(ev.cardId)}`,
        durationMs: 1650,
      });
      continue;
    }

    if (ev.type === 'GAME_WON' && !omitCinematic) {
      const firstWinner = ev.result.winnerIds[0];
      const f = firstWinner ? view.players[firstWinner]?.faction ?? 'MARQUISE' : 'MARQUISE';
      beats.push({
        id: nextBeatId('t1-won'),
        tier: 'T1',
        faction: f,
        title: '¡Victoria en el Bosque!',
        subtitle: `${ev.result.winnerIds.map((id) => FACTION_ES[view.players[id]!.faction].name).join(' y ')}`,
        durationMs: 1500,
      });
      continue;
    }

    // T2: Cards & Public/Redacted Interrupts
    if (ev.type === 'CARD_CRAFTED') {
      const f = view.players[ev.playerId]?.faction ?? 'MARQUISE';
      beats.push({
        id: nextBeatId('t2-craft'),
        tier: 'T2',
        faction: f,
        cardId: ev.cardId,
        tag: 'FABRICADA',
        subtitle: `${FACTION_ES[f].name} fabricó ${cardNameEs(ev.cardId)}${
          ev.vpGained > 0 ? ` (+${ev.vpGained} PV)` : ''
        }`,
        durationMs: 1650,
      });
      continue;
    }

    if (ev.type === 'EYRIE_DECREE_ADDED') {
      beats.push({
        id: nextBeatId('t2-decree'),
        tier: 'T2',
        faction: 'EYRIE',
        cardId: ev.cardId,
        tag: 'DECRETO',
        subtitle: `Decreto: agregó carta a ${DECREE_COL_ES[ev.column]}`,
        durationMs: 1500,
      });
      continue;
    }

    if (ev.type === 'FIELD_HOSPITALS_USED') {
      beats.push({
        id: nextBeatId('t2-fh'),
        tier: 'T2',
        faction: 'MARQUISE',
        cardId: ev.cardId,
        tag: 'HOSPITALES',
        isInterrupt: true,
        subtitle: `Hospitales de Campaña rescató ${pluralEs(ev.restoredCount, 'guerrero', 'guerreros')} desde Claro ${clearingNum(
          ev.fromClearingId,
        )}`,
        durationMs: 1650,
      });
      deltas.push({
        id: nextBeatId('dfh'),
        clearingId: ev.keepClearingId,
        label: `+${ev.restoredCount} ${FACTION_ES.MARQUISE.short}`,
        color: FACTION_ES.MARQUISE.color,
        staggerIndex: deltas.length,
      });
      continue;
    }

    if (ev.type === 'OUTRAGE_CARD_GIVEN') {
      const f = view.players[ev.fromPlayerId]?.faction ?? 'MARQUISE';
      beats.push({
        id: nextBeatId('t2-outrage'),
        tier: 'T2',
        faction: 'ALLIANCE',
        cardId: ev.cardId ?? null,
        hiddenCard: !ev.cardId,
        tag: '¡INDIGNACIÓN!',
        isInterrupt: true,
        subtitle: ev.cardId
          ? `Indignación en Claro ${clearingNum(ev.clearingId)}: ${FACTION_ES[f].name} entregó ${cardNameEs(ev.cardId)}`
          : `Indignación en Claro ${clearingNum(ev.clearingId)}: ${FACTION_ES[f].name} entregó 1 carta oculta`,
        durationMs: 1600,
      });
      continue;
    }

    if (ev.type === 'DOMINANCE_TAKEN') {
      const f = view.players[ev.playerId]?.faction ?? 'MARQUISE';
      beats.push({
        id: nextBeatId('t2-domtake'),
        tier: 'T2',
        faction: f,
        cardId: ev.dominanceCardId,
        tag: 'DOMINACIÓN',
        subtitle: `${FACTION_ES[f].name} reclamó carta de Dominación`,
        durationMs: 1550,
      });
      continue;
    }

    // T4: Board Deltas (Coalesced with 45ms stagger)
    if (ev.type === 'WARRIORS_PLACED') {
      const f = view.players[ev.playerId]?.faction ?? 'MARQUISE';
      deltas.push({
        id: nextBeatId('dw'),
        clearingId: ev.clearingId,
        label: `+${ev.count} ${FACTION_ES[f].short}`,
        color: FACTION_ES[f].color,
        staggerIndex: deltas.length,
      });
      lastActionFocus = {
        clearingId: ev.clearingId,
        color: FACTION_ES[f].color,
        byPlayerId: ev.playerId,
      };
      continue;
    }

    if (ev.type === 'BUILDING_PLACED') {
      const f = view.players[ev.playerId]?.faction ?? 'MARQUISE';
      deltas.push({
        id: nextBeatId('db'),
        clearingId: ev.clearingId,
        label: `+1 ${BUILDING_ES[ev.buildingType]}`,
        color: FACTION_ES[f].color,
        staggerIndex: deltas.length,
      });
      lastActionFocus = {
        clearingId: ev.clearingId,
        color: FACTION_ES[f].color,
        byPlayerId: ev.playerId,
      };
      continue;
    }

    if (ev.type === 'TOKEN_PLACED') {
      const f = view.players[ev.playerId]?.faction ?? 'MARQUISE';
      deltas.push({
        id: nextBeatId('dt'),
        clearingId: ev.clearingId,
        label: `+${ev.count} ${TOKEN_ES[ev.tokenType]}`,
        color: FACTION_ES[f].color,
        staggerIndex: deltas.length,
      });
      lastActionFocus = {
        clearingId: ev.clearingId,
        color: FACTION_ES[f].color,
        byPlayerId: ev.playerId,
      };
      continue;
    }

    if (ev.type === 'WA_SYMPATHY_SPREAD') {
      deltas.push({
        id: nextBeatId('dsym'),
        clearingId: ev.clearingId,
        label: `+1 Simpatía${ev.vpGained > 0 ? ` · +${ev.vpGained} PV` : ''}`,
        color: FACTION_ES.ALLIANCE.color,
        isVp: ev.vpGained > 0,
        staggerIndex: deltas.length,
      });
      lastActionFocus = {
        clearingId: ev.clearingId,
        color: FACTION_ES.ALLIANCE.color,
        byPlayerId: ev.alliancePlayerId,
      };
      continue;
    }

    if (ev.type === 'WA_ORGANIZED') {
      deltas.push({
        id: nextBeatId('dorg'),
        clearingId: ev.clearingId,
        label: `+1 Simpatía · +${ev.vpGained} PV`,
        color: FACTION_ES.ALLIANCE.color,
        isVp: true,
        staggerIndex: deltas.length,
      });
      lastActionFocus = {
        clearingId: ev.clearingId,
        color: FACTION_ES.ALLIANCE.color,
        byPlayerId: ev.alliancePlayerId,
      };
      continue;
    }

    if (ev.type === 'RUIN_EXPLORED') {
      deltas.push({
        id: nextBeatId('druin'),
        clearingId: ev.clearingId,
        label: `+${ITEM_ES[ev.itemType]} · +1 PV`,
        color: FACTION_ES.VAGABOND.color,
        isVp: true,
        staggerIndex: deltas.length,
      });
      lastActionFocus = {
        clearingId: ev.clearingId,
        color: FACTION_ES.VAGABOND.color,
        byPlayerId: ev.vagabondPlayerId,
      };
      continue;
    }

    if (ev.type === 'PIECES_REMOVED_BATCH') {
      const grouped = new Map<string, { label: string; count: number; faction: FactionId }>();
      for (const rec of ev.removed) {
        const key = `${rec.ownerFaction}:${rec.pieceKind}:${rec.buildingType ?? rec.tokenType ?? ''}`;
        const name =
          rec.pieceKind === 'BUILDING' && rec.buildingType
            ? BUILDING_ES[rec.buildingType]
            : rec.pieceKind === 'TOKEN' && rec.tokenType
              ? TOKEN_ES[rec.tokenType]
              : FACTION_ES[rec.ownerFaction].short;
        const cur = grouped.get(key);
        if (cur) cur.count += 1;
        else grouped.set(key, { label: name, count: 1, faction: rec.ownerFaction });
      }
      for (const g of grouped.values()) {
        deltas.push({
          id: nextBeatId('drem'),
          clearingId: ev.clearingId,
          label: `-${g.count} ${g.label}`,
          color: '#dc2626',
          staggerIndex: deltas.length,
        });
        if (battle && battle.clearingId === ev.clearingId && (ev.cause === 'BATTLE' || ev.cause === 'AMBUSH')) {
          battle.removedSummary.push(`${FACTION_ES[g.faction].short}: -${g.count} ${g.label}`);
        }
      }
      lastActionFocus = {
        clearingId: ev.clearingId,
        color: '#dc2626',
        byPlayerId: activeTurnId ?? null,
      };
      continue;
    }

    if (ev.type === 'VP_SCORED' && ev.amount !== 0) {
      if (battle && ev.playerId === battle.attackerPlayerId) {
        battle.vpGained += ev.amount;
        deltas.push({
          id: nextBeatId('dvp'),
          clearingId: battle.clearingId,
          label: `${ev.amount > 0 ? `+${ev.amount}` : ev.amount} PV`,
          color: '#b45309',
          isVp: true,
          staggerIndex: deltas.length,
        });
      } else if (!hasInlineVpDelta) {
        pendingNonBattleVps.push({ playerId: ev.playerId, amount: ev.amount });
      }
    }
  }

  for (const vp of pendingNonBattleVps) {
    const vpPlayer = view.players[vp.playerId];
    const targetClearing: ClearingId | null =
      lastActionFocus?.clearingId ??
      (vpPlayer?.faction === 'VAGABOND' && view.board.vagabondLocation?.startsWith('C')
        ? (view.board.vagabondLocation as ClearingId)
        : null);
    if (targetClearing) {
      deltas.push({
        id: nextBeatId('dvp'),
        clearingId: targetClearing,
        label: `${vp.amount > 0 ? `+${vp.amount}` : vp.amount} PV`,
        color: '#b45309',
        isVp: true,
        staggerIndex: deltas.length,
      });
    }
  }

  if (battle) {
    const stillInBattleDecision = isBattleDecisionReason(view.pendingDecision?.reason);
    if (!stillInBattleDecision && (battle.dice !== null || battle.removedSummary.length > 0)) {
      battle.stage = 'RESULT';
      battle.finished = true;
    } else if (battle.dice !== null && stillInBattleDecision) {
      battle.stage = 'ROLLING';
    }
  }

  if (deltas.length > 0) {
    // Re-index stagger safely and cap simultaneous delta badges
    const capped = deltas.slice(0, 14).map((d, idx) => ({ ...d, staggerIndex: idx }));
    beats.push({
      id: nextBeatId('t4-deltas'),
      tier: 'T4',
      deltas: capped,
      durationMs: 800,
    });
  }

  return { beats, nextBattle: battle, lastActionFocus };
}
