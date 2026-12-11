import type { EyrieLeaderId, QuestId, VagabondCharacterId } from '@root/engine';

export const EYRIE_LEADER_ART: Record<EyrieLeaderId, string> = {
  COMMANDER: '/assets/cards/eyrie-leader-commander.webp',
  DESPOT: '/assets/cards/eyrie-leader-despot.webp',
  BUILDER: '/assets/cards/eyrie-leader-builder.webp',
  CHARISMATIC: '/assets/cards/eyrie-leader-charismatic.webp',
};

export const EYRIE_VIZIER_ART = '/assets/cards/eyrie-vizier.webp';

export const VAGABOND_CHAR_ART: Record<VagabondCharacterId, string> = {
  THIEF: '/assets/cards/vagabond-thief.webp',
  TINKER: '/assets/cards/vagabond-tinker.webp',
  RANGER: '/assets/cards/vagabond-ranger.webp',
};

const QUEST_ART_BY_ID: Record<QuestId, string> = {
  quest_fox_1: '/assets/cards/quest-fundraising.webp',
  quest_fox_2: '/assets/cards/quest-errand.webp',
  quest_fox_3: '/assets/cards/quest-logistic.webp',
  quest_fox_4: '/assets/cards/quest-repair.webp',
  quest_fox_5: '/assets/cards/quest-speech.webp',
  quest_rabbit_1: '/assets/cards/quest-guard.webp',
  quest_rabbit_2: '/assets/cards/quest-bear.webp',
  quest_rabbit_3: '/assets/cards/quest-bandits.webp',
  quest_rabbit_4: '/assets/cards/quest-escort.webp',
  quest_rabbit_5: '/assets/cards/quest-errand.webp',
  quest_mouse_1: '/assets/cards/quest-bandits.webp',
  quest_mouse_2: '/assets/cards/quest-guard.webp',
  quest_mouse_3: '/assets/cards/quest-bear.webp',
  quest_mouse_4: '/assets/cards/quest-logistic.webp',
  quest_mouse_5: '/assets/cards/quest-repair.webp',
};

export function getQuestArtUrl(questId: QuestId): string {
  return QUEST_ART_BY_ID[questId] ?? '/assets/cards/quest-errand.webp';
}

export const EYRIE_LEADER_CARD_COPY: Record<
  EyrieLeaderId,
  { viziers: string; rule: string }
> = {
  BUILDER: {
    viziers: 'Reclutar · Mover',
    rule: 'Al fabricar cartas con Nidos, ignorás Desdén por el Comercio y sumás los PV completos.',
  },
  CHARISMATIC: {
    viziers: 'Reclutar · Combatir',
    rule: 'Cada vez que resolvés Reclutar en un claro, colocás 2 guerreros en vez de 1.',
  },
  COMMANDER: {
    viziers: 'Mover · Combatir',
    rule: 'Como atacante en batalla, infligís +1 golpe adicional.',
  },
  DESPOT: {
    viziers: 'Mover · Construir',
    rule: 'Al retirar al menos un edificio o ficha enemiga en combate, ganás +1 PV adicional.',
  },
};

export const EYRIE_VIZIER_COPY = {
  title: 'Visir Leal',
  category: 'Carta Permanente del Decreto',
  rule: 'Se asigna en una columna fija del Decreto según tu Líder actual y cuenta como carta de Pájaro (comodín). Si caés en Crisis, no se descarta: se reasigna al elegir un nuevo Líder.',
};

export const VAGABOND_CHAR_CARD_COPY: Record<
  VagabondCharacterId,
  { specialName: string; rule: string }
> = {
  THIEF: {
    specialName: 'Hurto',
    rule: 'Agotá Antorcha para robar 1 carta al azar a un jugador en tu claro.',
  },
  TINKER: {
    specialName: 'Jornal',
    rule: 'Agotá Antorcha para tomar del descarte 1 carta del palo de tu claro.',
  },
  RANGER: {
    specialName: 'Esconderse',
    rule: 'Agotá Antorcha para reparar hasta 3 objetos dañados y terminar Día.',
  },
};
