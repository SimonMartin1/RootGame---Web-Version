import { getCardDef, type CardId, type HookId, type Suit } from '@root/engine';
import { ITEM_ES, SUIT_ES } from './i18n.js';

export const CARD_BACK_URL = '/assets/cards/card-back.webp';

export const CARD_HEADER_COLORS: Record<Suit, { bg: string; text: string; border: string }> = {
  FOX: { bg: '#d95d24', text: '#ffffff', border: '#9a3412' },
  RABBIT: { bg: '#eab308', text: '#2c2013', border: '#a16207' },
  MOUSE: { bg: '#9a6b4c', text: '#ffffff', border: '#6b462e' },
  BIRD: { bg: '#2563eb', text: '#ffffff', border: '#1d4ed8' },
};

const HOOK_ART_ID: Partial<Record<HookId, string>> = {
  CARD_ARMORERS: 'armorers',
  CARD_SAPPERS: 'sappers',
  CARD_BRUTAL_TACTICS: 'brutal-tactics',
  CARD_ROYAL_CLAIM: 'royal-claim',
  CARD_STAND_AND_DELIVER: 'stand-and-deliver',
  CARD_TAX_COLLECTOR: 'tax-collector',
  CARD_CODEBREAKERS: 'codebreakers',
  CARD_SCOUTING_PARTY: 'scouting-party',
  CARD_BETTER_BURROW_BANK: 'better-burrow-bank',
  CARD_COBBLER: 'cobbler',
  CARD_COMMAND_WARREN: 'command-warren',
};

const PERSISTENT_RULES_ES: Partial<Record<HookId, string>> = {
  CARD_ARMORERS:
    'En batalla, podés descartar esta carta para ignorar todos los golpes de dado recibidos.',
  CARD_SAPPERS:
    'Como defensor en batalla, podés descartar esta carta para infligir +1 golpe adicional.',
  CARD_BRUTAL_TACTICS:
    'Como atacante en batalla, podés infligir +1 golpe adicional, pero el defensor suma +1 PV.',
  CARD_ROYAL_CLAIM:
    'Al comienzo de tu Amanecer, podés descartar esta carta para ganar +1 PV por cada claro que gobiernes.',
  CARD_STAND_AND_DELIVER:
    'Al comienzo de tu Amanecer, podés robar 1 carta al azar a otro jugador; ese jugador suma +1 PV.',
  CARD_TAX_COLLECTOR:
    'Una vez en tu Día, podés retirar 1 guerrero tuyo del mapa para robar 1 carta.',
  CARD_CODEBREAKERS:
    'Una vez en tu Día, podés mirar la mano de otro jugador.',
  CARD_SCOUTING_PARTY:
    'Como atacante en batalla, no te afectan las cartas de Emboscada.',
  CARD_BETTER_BURROW_BANK:
    'Al comienzo de tu Amanecer, elegís otro jugador y ambos roban 1 carta.',
  CARD_COBBLER:
    'Al comienzo de tu Atardecer, podés realizar 1 movimiento adicional.',
  CARD_COMMAND_WARREN:
    'Al comienzo de tu Día, podés iniciar 1 batalla adicional.',
};

const ITEM_ART_PREFIX: Record<string, string> = {
  BAG: 'craft-bag',
  BOOT: 'craft-boots',
  COIN: 'craft-coins',
  CROSSBOW: 'craft-crossbow',
  HAMMER: 'craft-hammer',
  SWORD: 'craft-sword',
  TEA: 'craft-tea',
};

export function getCardArtId(cardId: CardId): string {
  const def = getCardDef(cardId);
  const suitSlug = def.suit.toLowerCase();

  if (def.kind === 'AMBUSH') {
    return `ambush-${suitSlug}`;
  }
  if (def.kind === 'DOMINANCE') {
    return `dominance-${suitSlug}`;
  }
  if (def.kind === 'IMMEDIATE') {
    return `favor-${suitSlug}`;
  }
  if (def.kind === 'ITEM' && def.itemType) {
    const prefix = ITEM_ART_PREFIX[def.itemType];
    if (prefix) {
      return `${prefix}-${suitSlug}`;
    }
  }
  for (const hook of def.hookIds) {
    const hookArt = HOOK_ART_ID[hook];
    if (hookArt) return hookArt;
  }
  return 'card-back';
}

export function getCardArtUrl(cardId: CardId): string {
  return `/assets/cards/${getCardArtId(cardId)}.webp`;
}

export function getDominanceShortConditionEs(suit: Suit): string {
  if (suit === 'BIRD') return '2 esquinas opuestas';
  if (suit === 'FOX') return '3 claros de Zorro';
  if (suit === 'RABBIT') return '3 claros de Conejo';
  return '3 claros de Ratón';
}

export function getCardRuleTextEs(cardId: CardId): string {
  const def = getCardDef(cardId);

  if (def.kind === 'ITEM') {
    const itemName = def.itemType ? ITEM_ES[def.itemType] : 'Objeto';
    const vpPart = def.vp ? ` y ganás +${def.vp} PV` : '';
    return `Al fabricar, tomás ${itemName} del suministro${vpPart}. Luego se descarta.`;
  }

  if (def.kind === 'AMBUSH') {
    const scope =
      def.suit === 'BIRD'
        ? 'en cualquier claro'
        : `en un claro de ${SUIT_ES[def.suit].label}`;
    return `Solo en combate (defensor): al inicio de una batalla ${scope}, jugala para infligir 2 golpes inmediatos. Se cancela si el atacante juega una Emboscada válida.`;
  }

  if (def.kind === 'IMMEDIATE') {
    return `Al fabricar, retirá todas las piezas enemigas de todos los claros de ${SUIT_ES[def.suit].label} y luego descartala.`;
  }

  if (def.kind === 'DOMINANCE') {
    const cond = getDominanceShortConditionEs(def.suit).toLowerCase();
    return `Desde 10 PV, jugala en tu Día para reemplazar tu marcador de puntuación: ganás si al comienzo de tu Amanecer gobernás ${cond}. En 4 jugadores, el Vagabundo puede formar Coalición.`;
  }

  for (const hook of def.hookIds) {
    const rule = PERSISTENT_RULES_ES[hook];
    if (rule) return rule;
  }

  return 'Efecto persistente mientras permanezca fabricada en tu zona de juego.';
}
