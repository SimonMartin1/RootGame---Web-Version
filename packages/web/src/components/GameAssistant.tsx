import React from 'react';
import type { DecisionReason } from '@root/engine';
import { useGameStore } from '../store.js';
import { FACTION_ES } from '../ui/i18n.js';

const DECISION_TIPS: Partial<Record<DecisionReason, string>> = {
  SETUP_MARQUISE_CORNER: 'Elegí un claro de esquina para colocar la Fortaleza. Va a ser tu punto de partida; después no vas a poder moverla.',
  SETUP_MARQUISE_BUILDING: 'Ubicá tus aserraderos iniciales. La madera que produzcan te permite construir más edificios.',
  SETUP_EYRIE_CORNER: 'Elegí dónde colocar tu primer Nido. Los Nidos te dan presencia y puntos al final de cada turno.',
  SETUP_EYRIE_LEADER: 'Cada líder cambia las órdenes y la forma de jugar del Nido. Mirá su habilidad antes de elegir.',
  SETUP_VAGABOND_CHARACTER: 'Cada personaje empieza con objetos y habilidades diferentes. Elegí el que mejor encaje con tu estilo.',
  SETUP_VAGABOND_FOREST: 'Elegí un bosque conectado con claros. Allí el Vagabundo puede recuperarse y queda protegido.',
  DISCARD_TO_HAND_LIMIT: 'Elegí cartas para descartar hasta cumplir el límite de mano. Las cartas con más copias de un palo pueden ser útiles para fabricar.',
  CRAFT_SELECT_CARD: 'Elegí una carta que puedas fabricar. Revisá los requisitos de sus claros y el efecto antes de confirmar.',
  AMBUSH_DEFENDER: 'Si tenés una emboscada del palo del claro, podés jugarla antes de que se resuelva la batalla.',
  AMBUSH_COUNTER: 'Respondé a la emboscada del rival si tenés otra del mismo palo. Si no, aceptá las bajas indicadas.',
  ASSIGN_BATTLE_LOSSES: 'Asigná las bajas entre tus piezas en ese claro. Las piezas importantes para tus planes pueden valer más que conservar guerreros.',
  ASSIGN_AMBUSH_LOSSES: 'La emboscada causa bajas antes de tirar los dados. Elegí qué piezas retirar del claro.',
  ORDER_TRIGGERS: 'Ordená los efectos que se activaron. El primero se resuelve antes que los demás.',
  OUTRAGE_PAY_CARD: 'Al mover o retirar piezas de un claro con simpatía, la Alianza pide una carta de ese palo. Si no tenés, mostrale tu mano.',
  FIELD_HOSPITALS: 'Podés gastar una carta del palo del claro para devolver los guerreros perdidos a la Fortaleza.',
  MARQUISE_WOOD_PLACEMENT: 'La madera viaja por caminos desde tus aserraderos. Elegí un claro conectado donde quieras gastar o acumularla.',
  MARQUISE_MARCH_MOVE: 'Para moverte necesitás gobernar el claro de origen o el de destino. Una marcha puede incluir dos movimientos.',
  MARQUISE_RECRUIT_PLACEMENT: 'Reclutá en claros con reclutadores. Repartir guerreros te ayuda a sostener el control del mapa.',
  MARQUISE_BUILD_CLEARING: 'Construí en un claro que controles y que tenga un espacio disponible. Los edificios dan puntos al colocarse.',
  MARQUISE_BUILD_TYPE: 'Cada edificio tiene un costo y una función: los aserraderos producen madera, los talleres fabrican y los reclutadores reúnen guerreros.',
  MARQUISE_SPEND_WOOD: 'Elegí un claro conectado a tu red de madera. Si no hay una ruta válida, podés terminar la acción.',
  EYRIE_DECREE_CARD: 'Agregá una carta al decreto. Su palo determina en qué claros tendrás que cumplir esa orden.',
  EYRIE_DECREE_COLUMN: 'Elegí qué orden recibirá la carta. Las órdenes se ejecutan de izquierda a derecha durante tu turno.',
  EYRIE_NEW_ROOST: 'Colocá el nuevo Nido donde tengas presencia. Construir Nidos aumenta los puntos que recibís cada turno.',
  EYRIE_DECREE_SELECT_ENTRY: 'Elegí una orden del decreto para resolver. Recordá que el Nido debe cumplir todas las órdenes que acumuló.',
  EYRIE_DECREE_RECRUIT: 'Reclutá en un claro que coincida con el palo de la orden y donde tengas un Nido.',
  EYRIE_DECREE_MOVE: 'Mové guerreros siguiendo el palo de la orden. Si no podés cumplirla, el Nido entra en Turmoil.',
  EYRIE_DECREE_BUILD: 'Construí un Nido en un claro que cumpla el palo de la orden y que controles.',
  EYRIE_TURMOIL_CHOOSE_LEADER: 'Tras el Turmoil perdés puntos y descartás cartas del decreto. Elegí un nuevo líder para continuar.',
  WA_REVOLT_CLEARING: 'La revuelta retira piezas enemigas y coloca una base. El costo se paga con partidarios del palo del claro.',
  WA_SPREAD_CLEARING: 'Colocá simpatía en un claro conectado. La simpatía genera puntos y aumenta tus partidarios.',
  WA_MOBILIZE_CARD: 'Movilizá una carta de tu mano para convertirla en partidario. Los partidarios pagan tus acciones.',
  WA_TRAIN_CARD: 'Entrená con una carta para sumar un oficial. Los oficiales habilitan operaciones militares.',
  WA_MILITARY_OPS_HUB: 'Elegí una operación militar disponible. Cada una consume oficiales y puede requerir una carta partidaria.',
  WA_OP_MOVE: 'Mové guerreros de la Alianza desde un claro que controles. Luego podés seguir con otra operación.',
  WA_OP_RECRUIT: 'Reclutá guerreros en claros con bases. Más guerreros ayudan a proteger tus bases y simpatía.',
  WA_OP_ORGANIZE: 'Convertí guerreros en simpatía para puntuar. El claro debe coincidir con el palo de la carta partidaria.',
  VAGABOND_REFRESH_ITEM: 'Prepará objetos agotados para volver a usarlos. Las botas ayudan a moverte; las espadas, a combatir.',
  VAGABOND_SLIP: 'El Vagabundo puede moverse gratis a un claro adyacente. No necesita gobernar ni gastar una bota.',
  VAGABOND_MOVE_DEST: 'Elegí a qué claro moverte. Las botas preparadas permiten hacer movimientos adicionales.',
  VAGABOND_BATTLE_DEFENDER: 'Elegí si entrar en batalla. Las espadas preparadas aumentan tus golpes, pero las bajas pueden dañar objetos.',
  VAGABOND_QUEST_REWARD: 'Elegí una recompensa. Completar misiones del mismo palo da más puntos y objetos.',
  VAGABOND_DISCARD_SATCHEL: 'Descartá objetos del morral hasta cumplir su límite. Los objetos dañados no cuentan como preparados.',
  ACTIVATE_DOMINANCE: 'La dominación cambia tu condición de victoria: ganás controlando claros del palo indicado al comienzo de tu turno.',
};

function getTip(reason: DecisionReason, kind: string): string {
  return DECISION_TIPS[reason] ?? (kind === 'CHOOSE_LOCATION'
    ? 'Elegí uno de los claros o bosques habilitados. El mapa resalta los lugares válidos para esta acción.'
    : kind === 'CHOOSE_MOVE'
      ? 'Seleccioná uno de los movimientos permitidos y ajustá cuántos guerreros querés mover.'
      : kind === 'CHOOSE_CARDS'
        ? 'Elegí la cantidad de cartas indicada. Revisá su palo y efecto antes de confirmar.'
        : kind === 'ASSIGN_LOSSES'
          ? 'Seleccioná las piezas que vas a perder. El juego indica cuántas bajas faltan asignar.'
          : kind === 'ORDER_TRIGGERS'
            ? 'Acomodá los efectos en el orden en que querés resolverlos.'
            : 'Elegí una de las opciones disponibles. Podés pasar el cursor sobre ellas para ver más información.');
}

export const GameAssistant: React.FC = () => {
  const enabled = useGameStore((s) => s.beginnerAssistantEnabled);
  const mode = useGameStore((s) => s.mode);
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);
  const view = useGameStore((s) => s.view);
  if (!enabled || !view || view.winner) return null;

  const decision = view.pendingDecision;
  if (!decision || decision.kind === 'REDACTED') return null;
  if (mode === 'ONLINE' && decision.playerId !== onlinePlayerId) return null;

  const faction = view.players[decision.playerId]?.faction;
  if (!faction) return null;

  return (
    <aside className="game-assistant" aria-live="polite" aria-label="Asistente para primeras partidas">
      <div className="game-assistant-heading">
        <span className="game-assistant-icon" aria-hidden="true">?</span>
        <div>
          <strong>Ayuda de turno</strong>
          <span>{FACTION_ES[faction].name}</span>
        </div>
      </div>
      <p>{getTip(decision.reason, decision.kind)}</p>
      <span className="game-assistant-footnote">La ayuda es opcional; las opciones válidas están marcadas en el juego.</span>
    </aside>
  );
};
