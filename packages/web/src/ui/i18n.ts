import {
  AUTUMN_MAP,
  BASE_QUESTS,
  getCardDef,
  type BuildingType,
  type CardId,
  type ClearingId,
  type DecisionReason,
  type EyrieDecreeColumn,
  type EyrieLeaderId,
  type FactionId,
  type ForestId,
  type ItemType,
  type PlayerView,
  type RedactedEvent,
  type Suit,
  type TokenType,
  type VagabondCharacterId,
  type VagabondRelationship,
} from '@root/engine';

export function pluralEs(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

export function describeForestEs(forestId: ForestId): string {
  const def = AUTUMN_MAP.forests[forestId];
  if (!def || def.adjacentClearings.length === 0) return 'Bosque';
  const nums = def.adjacentClearings.map((c) => clearingNum(c));
  if (nums.length === 1) return `Bosque junto al claro ${nums[0]}`;
  const head = nums.slice(0, -1).join(', ');
  const tail = nums[nums.length - 1];
  return `Bosque entre ${head} y ${tail}`;
}

export function describeForestCompactEs(forestId: ForestId): string {
  const def = AUTUMN_MAP.forests[forestId];
  if (!def || def.adjacentClearings.length === 0) return 'Bosque';
  return `Bosque ${def.adjacentClearings.map((c) => clearingNum(c)).join('-')}`;
}

export const FACTION_ES: Record<
  FactionId,
  { name: string; plural: string; short: string; color: string; tint: string }
> = {
  MARQUISE: {
    name: 'Marquesado Gatuno',
    plural: 'Gatos',
    short: 'MQ',
    color: '#d96226',
    tint: '#fde7d8',
  },
  EYRIE: {
    name: 'Nido de Águilas',
    plural: 'Águilas',
    short: 'ND',
    color: '#2563eb',
    tint: '#dbeafe',
  },
  ALLIANCE: {
    name: 'Alianza del Bosque',
    plural: 'Rebeldes',
    short: 'AL',
    color: '#16a34a',
    tint: '#dcfce7',
  },
  VAGABOND: {
    name: 'Vagabundo',
    plural: 'Vagabundo',
    short: 'VB',
    color: '#374151',
    tint: '#e5e7eb',
  },
};

export const SUIT_ES: Record<Suit, { label: string; color: string; bg: string }> = {
  FOX: { label: 'Zorro', color: '#c83e2b', bg: '#f9deda' },
  RABBIT: { label: 'Conejo', color: '#c28b0c', bg: '#fbf0cc' },
  MOUSE: { label: 'Ratón', color: '#d96226', bg: '#fce4d4' },
  BIRD: { label: 'Pájaro', color: '#1d75a8', bg: '#d7edf8' },
};

export const CARD_KIND_ES: Record<string, string> = {
  AMBUSH: 'Emboscada',
  DOMINANCE: 'Dominación',
  ITEM: 'Objeto',
  IMMEDIATE: 'Efecto inmediato',
  PERSISTENT: 'Persistente',
};

export const CARD_NAMES_ES: Record<string, string> = {
  'Ambush! (Bird)': '¡Emboscada! (Pájaro)',
  'Ambush! (Fox)': '¡Emboscada! (Zorro)',
  'Ambush! (Rabbit)': '¡Emboscada! (Conejo)',
  'Ambush! (Mouse)': '¡Emboscada! (Ratón)',
  'Dominance (Bird)': 'Dominación (Pájaro)',
  'Dominance (Fox)': 'Dominación (Zorro)',
  'Dominance (Rabbit)': 'Dominación (Conejo)',
  'Dominance (Mouse)': 'Dominación (Ratón)',
  'Birdy Bindle': 'Atado de Pájaro',
  'Gently Used Knapsack': 'Mochila Poco Usada',
  'Mouse-in-a-Sack': 'Ratón en Bolsa',
  "Smuggler's Trail": 'Sendero de Contrabando',
  'Woodland Runners': 'Corredores del Bosque',
  'Travel Gear': 'Equipo de Viaje',
  'A Visit to Friends': 'Visita a Amigos',
  Crossbow: 'Ballesta',
  Anvil: 'Yunque',
  'Arms Trader': 'Traficante de Armas',
  'Foxfolk Steel': 'Acero Zorrino',
  Sword: 'Espada',
  'Root Tea': 'Té de Raíz',
  'Protection Racket': 'Cobro de Protección',
  Investments: 'Inversiones',
  'Bake Sale': 'Feria de Platos',
  'Favor of the Foxes': 'Favor de los Zorros',
  'Favor of the Mice': 'Favor de los Ratones',
  'Favor of the Rabbits': 'Favor de los Conejos',
  Armorers: 'Armeros',
  Sappers: 'Zapadores',
  'Brutal Tactics': 'Tácticas Brutales',
  'Royal Claim': 'Reclamo Real',
  'Stand and Deliver!': '¡La Bolsa o la Vida!',
  'Tax Collector': 'Recaudador',
  Codebreakers: 'Descifradores',
  'Scouting Party': 'Partida de Exploración',
  'Better Burrow Bank': 'Banco de Madriguera',
  Cobbler: 'Zapatero',
  'Command Warren': 'Madriguera de Mando',
};

export function cardNameEs(cardId: CardId): string {
  const def = getCardDef(cardId);
  return CARD_NAMES_ES[def.name] ?? def.name;
}

export const ITEM_ES: Record<ItemType, string> = {
  BOOT: 'Bota',
  BAG: 'Bolsa',
  CROSSBOW: 'Ballesta',
  HAMMER: 'Martillo',
  SWORD: 'Espada',
  TEA: 'Té',
  COIN: 'Monedas',
  TORCH: 'Antorcha',
};

export const BUILDING_ES: Record<BuildingType, string> = {
  MARQUISE_SAWMILL: 'Aserradero',
  MARQUISE_WORKSHOP: 'Taller',
  MARQUISE_RECRUITER: 'Reclutador',
  EYRIE_ROOST: 'Nido',
  ALLIANCE_BASE_FOX: 'Base (Zorro)',
  ALLIANCE_BASE_RABBIT: 'Base (Conejo)',
  ALLIANCE_BASE_MOUSE: 'Base (Ratón)',
};

export const TOKEN_ES: Record<TokenType, string> = {
  MARQUISE_WOOD: 'Madera',
  MARQUISE_KEEP: 'Fortaleza',
  ALLIANCE_SYMPATHY: 'Simpatía',
};

export const LEADER_ES: Record<EyrieLeaderId, string> = {
  BUILDER: 'Constructor',
  CHARISMATIC: 'Carismático',
  COMMANDER: 'Comandante',
  DESPOT: 'Déspota',
};

export const CHARACTER_ES: Record<VagabondCharacterId, string> = {
  THIEF: 'Ladrón',
  TINKER: 'Manitas',
  RANGER: 'Montaraz',
};

export const RELATIONSHIP_ES: Record<VagabondRelationship, string> = {
  INDIFFERENT: 'Indiferente',
  LEVEL_1: 'Amistoso I',
  LEVEL_2: 'Amistoso II',
  ALLIED: 'Aliado',
  HOSTILE: 'Hostil',
};

export const DECREE_COL_ES: Record<EyrieDecreeColumn, string> = {
  RECRUIT: 'Reclutar',
  MOVE: 'Mover',
  BATTLE: 'Combatir',
  BUILD: 'Construir',
};

export const QUEST_NAMES_ES: Record<string, string> = {
  quest_fox_1: 'Recaudación',
  quest_fox_2: 'Encargo (Zorro)',
  quest_fox_3: 'Ayuda Logística (Zorro)',
  quest_fox_4: 'Reparar un Galpón (Zorro)',
  quest_fox_5: 'Dar un Discurso',
  quest_rabbit_1: 'Guardia',
  quest_rabbit_2: 'Espantar un Oso',
  quest_rabbit_3: 'Expulsar Bandidos',
  quest_rabbit_4: 'Escolta',
  quest_rabbit_5: 'Encargo (Conejo)',
  quest_mouse_1: 'Expulsar Bandidos (Ratón)',
  quest_mouse_2: 'Guardia (Ratón)',
  quest_mouse_3: 'Espantar un Oso (Ratón)',
  quest_mouse_4: 'Ayuda Logística (Ratón)',
  quest_mouse_5: 'Reparar un Galpón (Ratón)',
};

export function questNameEs(questId: string): string {
  return QUEST_NAMES_ES[questId] ?? BASE_QUESTS.find((q) => q.id === questId)?.name ?? questId;
}

export const PHASE_ES: Record<'SETUP' | 'BIRDSONG' | 'DAYLIGHT' | 'EVENING', string> = {
  SETUP: 'Preparación',
  BIRDSONG: 'Amanecer',
  DAYLIGHT: 'Día',
  EVENING: 'Atardecer',
};

export function clearingNum(clearingId: string): string {
  return clearingId.startsWith('C') ? clearingId.slice(1) : clearingId;
}

export function localizeOptionLabel(
  optionId: string,
  fallback: string,
  view: PlayerView,
  reason?: DecisionReason,
): string {
  if (optionId === 'PASS') return 'Pasar';
  if (optionId === 'DONE') return 'Listo / Continuar';
  if (optionId === 'END_DAYLIGHT') return 'Terminar Día';
  if (optionId === 'USE') return 'Usar carta';
  if (optionId === 'NONE') return 'Sin aliado';
  if (optionId === 'VP') return 'Sumar Puntos de Victoria';
  if (optionId === 'DRAW_2') return 'Robar 2 cartas';
  if (optionId === 'SECOND_MOVE') return 'Hacer 2.º movimiento';
  if (optionId === 'BATTLE') return 'Atacar';
  if (optionId === 'MARCH') return 'Marcha (hasta 2 mov.)';
  if (optionId === 'RECRUIT') return 'Reclutar';
  if (optionId === 'BUILD') return 'Construir';
  if (optionId === 'MOVE') return 'Mover';
  if (optionId === 'OVERWORK') return 'Sobrecargar';
  if (optionId === 'MOBILIZE') return 'Movilizar';
  if (optionId === 'TRAIN') return 'Entrenar (+1 Oficial)';
  if (optionId === 'ORGANIZE') return 'Organizar Simpatía';
  if (optionId === 'EXPLORE') return 'Explorar Ruina (+1 PV)';
  if (optionId === 'AID') return 'Ayudar';
  if (optionId === 'STRIKE') return 'Disparar (Ballesta)';
  if (optionId === 'REPAIR') return 'Reparar objeto';
  if (optionId === 'SPECIAL') return 'Habilidad Especial';
  if (optionId === 'TAKE_DOMINANCE') return 'Tomar Dominación disponible';
  if (optionId === 'PERSISTENT:TAX_COLLECTOR') return 'Recaudador (-1 guerrero, +1 carta)';
  if (optionId === 'PERSISTENT:CODEBREAKERS') return 'Descifradores (ver mano rival)';

  if (optionId === 'BUILDER' || optionId === 'CHARISMATIC' || optionId === 'COMMANDER' || optionId === 'DESPOT') {
    return LEADER_ES[optionId];
  }
  if (optionId === 'THIEF' || optionId === 'TINKER' || optionId === 'RANGER') {
    return CHARACTER_ES[optionId];
  }
  if (optionId in BUILDING_ES) {
    return BUILDING_ES[optionId as BuildingType];
  }
  if (optionId in DECREE_COL_ES) {
    return DECREE_COL_ES[optionId as EyrieDecreeColumn];
  }

  if (optionId.startsWith('CRAFT:')) {
    const cId = optionId.slice(6);
    const def = getCardDef(cId);
    return `Fabricar ${cardNameEs(cId)}${def.vp ? ` (+${def.vp} PV)` : ''}`;
  }
  if (optionId.startsWith('CARD:')) {
    return `Usar ${cardNameEs(optionId.slice(5))}`;
  }
  if (optionId.startsWith('HAWKS:')) {
    return `Halcones a Sueldo (${cardNameEs(optionId.slice(6))}: +1 acción)`;
  }
  if (optionId.startsWith('ACTIVATE_DOM:')) {
    return `Activar ${cardNameEs(optionId.slice(13))}`;
  }
  if (optionId.startsWith('COALITION:')) {
    return `Formar Coalición (${cardNameEs(optionId.slice(10))})`;
  }
  if (optionId.startsWith('REVOLT:')) {
    const num = clearingNum(optionId.slice(7));
    return reason === 'WA_REVOLT_CLEARING' ? `Claro ${num}` : `Revuelta Claro ${num}`;
  }
  if (optionId.startsWith('SPREAD:')) {
    const num = clearingNum(optionId.slice(7));
    return reason === 'WA_SPREAD_CLEARING' ? `Claro ${num}` : `Simpatía Claro ${num}`;
  }
  if (optionId.startsWith('QUEST:')) {
    return `Misión: ${questNameEs(optionId.slice(6))}`;
  }
  if (optionId.startsWith('TAKE:')) {
    const iId = optionId.slice(5);
    const itemType = view.zones.items[iId]?.type;
    return `Tomar ${itemType ? ITEM_ES[itemType] : iId}`;
  }
  if (optionId.startsWith('BLD:')) {
    return fallback.replace('Remove ', 'Retirar ');
  }
  if (optionId === 'TOK:MARQUISE_WOOD') return 'Retirar Madera';
  if (optionId === 'TOK:MARQUISE_KEEP') return 'Retirar Fortaleza';
  if (optionId === 'TOK:ALLIANCE_SYMPATHY') return 'Retirar Simpatía';

  if (optionId.startsWith('USE:')) {
    const k = optionId.slice(4);
    const map: Record<string, string> = {
      BETTER_BURROW_BANK: 'Usar Banco de Madriguera',
      ROYAL_CLAIM: 'Usar Reclamo Real',
      STAND_AND_DELIVER: 'Usar ¡La Bolsa o la Vida!',
      COMMAND_WARREN: 'Usar Madriguera de Mando',
      COBBLER: 'Usar Zapatero',
    };
    return map[k] ?? fallback;
  }

  // Player ID targets (Battle defender, Codebreakers, Aid, Strike, Coalition)
  if (view.players[optionId]) {
    const fName = FACTION_ES[view.players[optionId]!.faction].name;
    if (fallback.startsWith('Attack ')) return `Atacar a ${fName}`;
    if (fallback.startsWith('Aid ')) return `Ayudar a ${fName}`;
    if (fallback.startsWith('Strike ')) return `Disparar a ${fName}`;
    if (fallback.startsWith('View ')) return `Ver mano de ${fName}`;
    if (fallback.startsWith('Both draw')) return `Ambos roban 1 carta (${fName})`;
    if (fallback.startsWith('Steal ')) return `Robar carta a ${fName} (+1 PV para ellos)`;
    if (fallback.startsWith('Form Coalition')) return `Coalición con ${fName}`;
    if (fallback.startsWith('Battle with Ally')) return `Combatir con Aliado (${fName})`;
    return fName;
  }

  // Vagabond item IDs
  if (view.zones.items[optionId]) {
    const t = view.zones.items[optionId]!.type;
    if (fallback.startsWith('Refresh ')) return `Refrescar ${ITEM_ES[t]}`;
    if (fallback.startsWith('Exhaust ')) return `Agotar ${ITEM_ES[t]}`;
    if (fallback.startsWith('Repair ')) return `Reparar ${ITEM_ES[t]}`;
    if (fallback.startsWith('Remove ')) return `Eliminar ${ITEM_ES[t]} de la Mochila`;
    return ITEM_ES[t];
  }

  // Compact destination names (clearings and forests)
  if (optionId.startsWith('C') && /^C\d+$/.test(optionId)) {
    return `Claro ${clearingNum(optionId)}`;
  }
  if (optionId.startsWith('F') && /^F\d+$/.test(optionId)) {
    return describeForestCompactEs(optionId as ForestId);
  }

  return fallback;
}

export function formatEventEs(ev: RedactedEvent, view: PlayerView): { text: string; color: string } {
  const fName = (pId: string) => FACTION_ES[view.players[pId]?.faction ?? 'MARQUISE'].name;
  const fColor = (pId: string) => FACTION_ES[view.players[pId]?.faction ?? 'MARQUISE'].color;
  const locEs = (loc: string) =>
    loc.startsWith('C') ? `Claro ${clearingNum(loc)}` : describeForestEs(loc as ForestId);

  switch (ev.type) {
    case 'GAME_CREATED':
      return {
        text: `Partida iniciada (${ev.playerOrder.map(fName).join(' → ')}).`,
        color: '#6b7280',
      };
    case 'SETUP_STEP_COMPLETED':
      return {
        text: `${fName(ev.playerId)} completó su preparación.`,
        color: fColor(ev.playerId),
      };
    case 'TURN_STARTED':
      return {
        text: `Ronda ${ev.roundNumber} — Turno de ${fName(ev.playerId)}`,
        color: fColor(ev.playerId),
      };
    case 'PHASE_CHANGED':
      return {
        text: `${PHASE_ES[ev.phase]} · ${fName(ev.playerId)}`,
        color: fColor(ev.playerId),
      };
    case 'PIECES_MOVED':
      return {
        text: `${fName(ev.playerId)} movió ${pluralEs(ev.count, 'pieza', 'piezas')} de ${locEs(ev.from)} a ${locEs(ev.to)}.`,
        color: fColor(ev.playerId),
      };
    case 'BATTLE_STARTED':
      return {
        text: `Combate en Claro ${clearingNum(ev.clearingId)}: ${fName(ev.attackerPlayerId)} vs ${fName(ev.defenderPlayerId)}.`,
        color: fColor(ev.attackerPlayerId),
      };
    case 'DICE_ROLLED':
      return {
        text: `Dados [${ev.dice[0]}, ${ev.dice[1]}] → Atacante ${pluralEs(ev.attackerRolledHits, 'golpe', 'golpes')} / Defensor ${pluralEs(ev.defenderRolledHits, 'golpe', 'golpes')}.`,
        color: '#7c2d12',
      };
    case 'AMBUSH_PLAYED':
      return {
        text: `${fName(ev.playerId)} jugó ${cardNameEs(ev.cardId)}.`,
        color: fColor(ev.playerId),
      };
    case 'AMBUSH_CANCELED':
      return {
        text: 'Emboscada cancelada con contra-emboscada.',
        color: '#92400e',
      };
    case 'BATTLE_MODIFIER_USED':
      return {
        text: `${fName(ev.playerId)} aplicó +${ev.extraHits} ${ev.extraHits === 1 ? 'golpe extra' : 'golpes extra'} (${ev.cardName === 'COMMANDER' ? 'Comandante' : ev.cardName === 'SAPPERS' ? 'Zapadores' : 'Tácticas Brutales'}).`,
        color: fColor(ev.playerId),
      };
    case 'BATTLE_MITIGATION_USED':
      return {
        text: `${fName(ev.playerId)} descartó Armeros para ignorar golpes de dado.`,
        color: fColor(ev.playerId),
      };
    case 'PIECES_REMOVED_BATCH':
      return {
        text: `Se ${ev.removed.length === 1 ? 'retiró' : 'retiraron'} ${pluralEs(ev.removed.length, 'pieza', 'piezas')} en Claro ${clearingNum(ev.clearingId)}.`,
        color: '#991b1b',
      };
    case 'VAGABOND_ITEMS_DAMAGED':
      return {
        text: `Vagabundo dañó ${pluralEs(ev.itemIds.length, 'objeto', 'objetos')}.`,
        color: FACTION_ES.VAGABOND.color,
      };
    case 'VP_SCORED':
      return {
        text: `${fName(ev.playerId)} sumó +${ev.amount} PV (total ${ev.newTotal}).`,
        color: fColor(ev.playerId),
      };
    case 'CARDS_DRAWN':
      return {
        text: ev.cardIds
          ? `${fName(ev.playerId)} robó: ${ev.cardIds.map(cardNameEs).join(', ')}.`
          : `${fName(ev.playerId)} robó ${pluralEs(ev.count, 'carta', 'cartas')}.`,
        color: fColor(ev.playerId),
      };
    case 'CARD_DISCARDED':
      return {
        text: `${fName(ev.playerId)} descartó ${cardNameEs(ev.cardId)}.`,
        color: fColor(ev.playerId),
      };
    case 'HAND_REVEALED':
      return {
        text: ev.cardIds
          ? `${fName(ev.ownerId)} mostró su mano a ${fName(ev.viewerTargetId)}: ${ev.cardIds.map(cardNameEs).join(', ') || 'vacía'}.`
          : `${fName(ev.ownerId)} mostró su mano (${pluralEs(ev.count, 'carta', 'cartas')}) a ${fName(ev.viewerTargetId)}.`,
        color: fColor(ev.ownerId),
      };
    case 'OUTRAGE_CARD_GIVEN':
      return {
        text: ev.cardId
          ? `Indignación en Claro ${clearingNum(ev.clearingId)}: ${fName(ev.fromPlayerId)} entregó ${cardNameEs(ev.cardId)}.`
          : `Indignación en Claro ${clearingNum(ev.clearingId)}: ${fName(ev.fromPlayerId)} entregó 1 carta oculta.`,
        color: FACTION_ES.ALLIANCE.color,
      };
    case 'FIELD_HOSPITALS_USED':
      return {
        text: `Hospitales de Campaña: Marquesado rescató ${pluralEs(ev.restoredCount, 'guerrero', 'guerreros')} a la Fortaleza.`,
        color: FACTION_ES.MARQUISE.color,
      };
    case 'WA_BASE_LOST':
      return {
        text: `¡Alianza perdió su Base ${SUIT_ES[ev.baseSuit].label}! Descartó ${pluralEs(ev.discardedSupportersCount, 'Partidario', 'Partidarios')} y devolvió ${pluralEs(ev.officersReturned, 'Oficial', 'Oficiales')}.`,
        color: FACTION_ES.ALLIANCE.color,
      };
    case 'WA_MOBILIZED':
      return {
        text: ev.cardId
          ? `Alianza movilizó ${cardNameEs(ev.cardId)} a Partidarios.`
          : 'Alianza movilizó 1 carta oculta a Partidarios.',
        color: FACTION_ES.ALLIANCE.color,
      };
    case 'WA_TRAINED':
      return {
        text: 'Alianza entrenó 1 nuevo Oficial.',
        color: FACTION_ES.ALLIANCE.color,
      };
    case 'WA_REVOLT':
      return {
        text: `¡Revuelta en Claro ${clearingNum(ev.clearingId)}! Base ${SUIT_ES[ev.baseSuit].label} y ${pluralEs(ev.warriorsPlaced, 'guerrero', 'guerreros')}.`,
        color: FACTION_ES.ALLIANCE.color,
      };
    case 'WA_SYMPATHY_SPREAD':
      return {
        text: `Alianza extendió Simpatía al Claro ${clearingNum(ev.clearingId)} (+${ev.vpGained} PV).`,
        color: FACTION_ES.ALLIANCE.color,
      };
    case 'WA_ORGANIZED':
      return {
        text: `Alianza organizó Simpatía en Claro ${clearingNum(ev.clearingId)} (+${ev.vpGained} PV).`,
        color: FACTION_ES.ALLIANCE.color,
      };
    case 'BUILDING_PLACED':
      return {
        text: `${fName(ev.playerId)} construyó ${BUILDING_ES[ev.buildingType]} en Claro ${clearingNum(ev.clearingId)}.`,
        color: fColor(ev.playerId),
      };
    case 'TOKEN_PLACED':
      return {
        text: `${fName(ev.playerId)} colocó ${ev.count}× ${TOKEN_ES[ev.tokenType]} en Claro ${clearingNum(ev.clearingId)}.`,
        color: fColor(ev.playerId),
      };
    case 'WARRIORS_PLACED': {
      const verb = ev.source === 'PLACE' ? 'colocó' : 'reclutó';
      return {
        text: `${fName(ev.playerId)} ${verb} ${pluralEs(ev.count, 'guerrero', 'guerreros')} en Claro ${clearingNum(ev.clearingId)}.`,
        color: fColor(ev.playerId),
      };
    }
    case 'CARD_CRAFTED':
      return {
        text: `${fName(ev.playerId)} fabricó ${cardNameEs(ev.cardId)}${ev.vpGained ? ` (+${ev.vpGained} PV)` : ''}.`,
        color: fColor(ev.playerId),
      };
    case 'EYRIE_LEADER_CHOSEN':
      return {
        text: `Nido de Águilas eligió a ${LEADER_ES[ev.leaderId]} como Líder.`,
        color: FACTION_ES.EYRIE.color,
      };
    case 'EYRIE_DECREE_ADDED':
      return {
        text: `Nido agregó ${cardNameEs(ev.cardId)} a ${DECREE_COL_ES[ev.column]}.`,
        color: FACTION_ES.EYRIE.color,
      };
    case 'EYRIE_TURMOIL':
      return {
        text: `¡Crisis del Nido! ${pluralEs(ev.birdCount, 'Pájaro', 'Pájaros')} (-${ev.vpLost} PV), ${pluralEs(ev.purgedCardIds.length, 'carta purgada', 'cartas purgadas')}.`,
        color: '#dc2626',
      };
    case 'RUIN_EXPLORED':
      return {
        text: `Vagabundo exploró la Ruina del Claro ${clearingNum(ev.clearingId)} y halló: ${ITEM_ES[ev.itemType]}.`,
        color: FACTION_ES.VAGABOND.color,
      };
    case 'VAGABOND_AIDED':
      return {
        text: ev.cardId
          ? `Vagabundo ayudó a ${fName(ev.targetPlayerId)} con ${cardNameEs(ev.cardId)}.`
          : `Vagabundo ayudó a ${fName(ev.targetPlayerId)} con 1 carta oculta.`,
        color: FACTION_ES.VAGABOND.color,
      };
    case 'VAGABOND_QUEST_COMPLETED':
      return {
        text: `Vagabundo completó la misión "${questNameEs(ev.questId)}".`,
        color: FACTION_ES.VAGABOND.color,
      };
    case 'VAGABOND_STRIKE':
      return {
        text: `Vagabundo disparó su Ballesta contra ${fName(ev.targetPlayerId)} en Claro ${clearingNum(ev.clearingId)}.`,
        color: FACTION_ES.VAGABOND.color,
      };
    case 'VAGABOND_RELATIONSHIP_CHANGED':
      return {
        text: `Relación del Vagabundo con ${fName(ev.targetPlayerId)}: ${RELATIONSHIP_ES[ev.next]}.`,
        color: FACTION_ES.VAGABOND.color,
      };
    case 'VAGABOND_COALITION_FORMED':
      return {
        text: `¡Vagabundo formó Coalición con ${fName(ev.partnerPlayerId)}!`,
        color: FACTION_ES.VAGABOND.color,
      };
    case 'DOMINANCE_ACTIVATED':
      return {
        text: `¡${fName(ev.playerId)} activó Dominación (${SUIT_ES[ev.suit].label})!`,
        color: fColor(ev.playerId),
      };
    case 'DOMINANCE_TAKEN':
      return {
        text: `${fName(ev.playerId)} tomó ${cardNameEs(ev.dominanceCardId)}.`,
        color: fColor(ev.playerId),
      };
    case 'CARD_STOLEN':
      return {
        text: ev.cardId
          ? `${fName(ev.toPlayerId)} robó ${cardNameEs(ev.cardId)} a ${fName(ev.fromPlayerId)}.`
          : `${fName(ev.toPlayerId)} robó 1 carta al azar a ${fName(ev.fromPlayerId)}.`,
        color: fColor(ev.toPlayerId),
      };
    case 'GAME_WON':
      return {
        text: `¡Victoria para ${ev.result.winnerIds.map(fName).join(' y ')}!`,
        color: '#b45309',
      };
    default:
      return { text: `${ev.type}`, color: '#6b7280' };
  }
}

export interface GroupedLogEntry {
  id: string;
  kind: 'DIVIDER' | 'EVENT';
  text: string;
  color: string;
  clearingId?: ClearingId;
}

function extractEventClearing(ev: RedactedEvent): ClearingId | undefined {
  switch (ev.type) {
    case 'BATTLE_STARTED':
    case 'PIECES_REMOVED_BATCH':
    case 'OUTRAGE_CARD_GIVEN':
    case 'WA_REVOLT':
    case 'WA_SYMPATHY_SPREAD':
    case 'WA_ORGANIZED':
    case 'BUILDING_PLACED':
    case 'TOKEN_PLACED':
    case 'WARRIORS_PLACED':
    case 'RUIN_EXPLORED':
    case 'VAGABOND_STRIKE':
      return ev.clearingId;
    case 'FIELD_HOSPITALS_USED':
      return ev.keepClearingId;
    case 'PIECES_MOVED':
      return ev.to.startsWith('C') ? (ev.to as ClearingId) : ev.from.startsWith('C') ? (ev.from as ClearingId) : undefined;
    default:
      return undefined;
  }
}

export function groupLogEntries(events: RedactedEvent[], view: PlayerView): GroupedLogEntry[] {
  const out: GroupedLogEntry[] = [];
  let i = 0;

  while (i < events.length) {
    const ev = events[i]!;

    // Coalesce consecutive WARRIORS_PLACED bursts by same player/seq/count (e.g. Marquise setup across 11 clearings)
    if (ev.type === 'WARRIORS_PLACED') {
      let j = i + 1;
      while (
        j < events.length &&
        events[j]!.type === 'WARRIORS_PLACED' &&
        events[j]!.seq === ev.seq &&
        (events[j] as Extract<RedactedEvent, { type: 'WARRIORS_PLACED' }>).playerId === ev.playerId &&
        (events[j] as Extract<RedactedEvent, { type: 'WARRIORS_PLACED' }>).count === ev.count
      ) {
        j += 1;
      }
      const runLen = j - i;
      if (runLen > 1) {
        const fMeta = FACTION_ES[view.players[ev.playerId]?.faction ?? 'MARQUISE'];
        const verb = ev.source === 'PLACE' ? 'colocó' : 'reclutó';
        out.push({
          id: `grp-${ev.seq}-${i}`,
          kind: 'EVENT',
          text: `${fMeta.name} ${verb} ${pluralEs(ev.count, 'guerrero', 'guerreros')} en ${runLen} claros.`,
          color: fMeta.color,
        });
        i = j;
        continue;
      }
    }

    const formatted = formatEventEs(ev, view);
    if (ev.type === 'TURN_STARTED' || ev.type === 'PHASE_CHANGED') {
      out.push({
        id: `div-${ev.seq}-${ev.type}-${i}`,
        kind: 'DIVIDER',
        text: formatted.text,
        color: formatted.color,
      });
    } else {
      out.push({
        id: `ev-${ev.seq}-${ev.type}-${i}`,
        kind: 'EVENT',
        text: formatted.text,
        color: formatted.color,
        clearingId: extractEventClearing(ev),
      });
    }
    i += 1;
  }

  return out;
}
