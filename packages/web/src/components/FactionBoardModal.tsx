import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ALLIANCE_SYMPATHY_TRACK,
  EYRIE_ROOST_TRACK,
  getCardDef,
  MARQUISE_BUILDING_TRACK,
  VAGABOND_CHARACTERS,
  type CardId,
  type EyrieDecreeColumn,
  type EyrieLeaderId,
  type FactionId,
  type QuestId,
  type Suit,
  type VagabondCharacterId,
  type VagabondRelationship,
} from '@root/engine';
import { useGameStore } from '../store.js';
import {
  cardNameEs,
  CHARACTER_ES,
  DECREE_COL_ES,
  FACTION_ES,
  ITEM_ES,
  LEADER_ES,
  RELATIONSHIP_ES,
  SUIT_ES,
} from '../ui/i18n.js';
import {
  BuildingGlyphSvg,
  DeckIconSvg,
  FactionCrestImg,
  FactionMeepleSvg,
  ItemIconSvg,
  SuitBadgeSvg,
} from '../ui/icons.js';
import { TOKEN_SPRITES } from '../ui/sprites.js';
import { audioManager } from '../ui/audio.js';
import { FactionCard } from './FactionCard.js';
import { RootCard } from './RootCard.js';

const ALL_EYRIE_LEADERS: readonly EyrieLeaderId[] = [
  'BUILDER',
  'CHARISMATIC',
  'COMMANDER',
  'DESPOT',
];

type InspectedBoardCard =
  | { kind: 'DECK'; cardId: CardId }
  | { kind: 'LEADER'; leaderId: EyrieLeaderId; status?: 'ACTIVE' | 'AVAILABLE' | 'USED' }
  | { kind: 'VIZIER' }
  | { kind: 'CHARACTER'; characterId: VagabondCharacterId }
  | { kind: 'QUEST'; questId: QuestId };

const LEADER_ABILITY_ES: Record<EyrieLeaderId, { viziers: string; rule: string }> = {
  BUILDER: {
    viziers: 'Reclutar · Mover',
    rule: 'Al fabricar cartas con Nidos, no aplicás Desdén por el Comercio (sumás el VP completo).',
  },
  CHARISMATIC: {
    viziers: 'Reclutar · Combatir',
    rule: 'Cada vez que reclutás en un claro, colocás 2 guerreros en vez de 1.',
  },
  COMMANDER: {
    viziers: 'Mover · Combatir',
    rule: 'En combate como atacante, infligís +1 golpe adicional.',
  },
  DESPOT: {
    viziers: 'Mover · Construir',
    rule: 'Al retirar al menos un edificio o ficha enemiga en combate, ganás +1 PV extra.',
  },
};

const CHARACTER_ABILITY_ES: Record<VagabondCharacterId, string> = {
  THIEF: 'Hurto: Agotá la Antorcha para robar 1 carta al azar de un jugador en tu claro.',
  TINKER: 'Trabajo del Día: Agotá la Antorcha para tomar del descarte 1 carta del palo de tu claro.',
  RANGER: 'Escondite: Agotá la Antorcha para reparar hasta 3 objetos sin pasar a un bosque.',
};

interface BackStatBar {
  label: string;
  value: 'BAJA' | 'MODERADA' | 'ALTA';
  pct: number;
}

interface FactionBackData {
  setupLetter: 'A' | 'B' | 'C' | 'D' | 'E';
  warriors: string;
  buildings: string;
  tokens: string;
  other: string;
  stats: BackStatBar[];
  setupSteps: string[];
  playTitle: string;
  playParagraphs: string[];
}

const BACK_DATA: Record<FactionId, FactionBackData> = {
  MARQUISE: {
    setupLetter: 'A',
    warriors: '×25 Guerreros',
    buildings: '×6 Aserraderos · ×6 Talleres · ×6 Reclutadores',
    tokens: '×8 Madera · ×1 Fortaleza',
    other: '(ninguna)',
    stats: [
      { label: 'Complejidad', value: 'BAJA', pct: 35 },
      { label: 'Agresividad', value: 'MODERADA', pct: 64 },
      { label: 'Abundancia de Cartas', value: 'MODERADA', pct: 60 },
      { label: 'Capacidad de Fabricación', value: 'MODERADA', pct: 58 },
    ],
    setupSteps: [
      'Colocá tu ficha de Fortaleza en un claro de esquina a elección (las fichas no ocupan espacio de construcción).',
      'Colocá 1 guerrero en cada claro del mapa, excepto en el claro diagonalmente opuesto a tu Fortaleza (11 guerreros en total).',
      'Colocá 1 Aserradero, 1 Taller y 1 Reclutador repartidos entre el claro de la Fortaleza y sus claros adyacentes.',
      'Rellená tus tracks de edificios (excepto la columna más a la izquierda de cada fila).',
    ],
    playTitle: 'Jugar como el Marquesado',
    playParagraphs: [
      'Querés convertir el bosque en tu sede industrial y militar. Cada vez que levantás un edificio en el mapa sumás puntos de victoria, y cuantos más edificios de ese tipo haya en juego, más puntos ganás.',
      'Para sostener la expansión necesitás proteger tu economía de Madera y mantener rutas de claros que gobiernes para poder gastar la madera acumulada al construir.',
      'Tu sede de poder es la Fortaleza: ninguna otra facción puede colocar piezas en ese claro. Además, con Hospitales de Campaña podés descartar una carta del palo correspondiente cuando retiren tus guerreros para rescatarlos de vuelta a la Fortaleza.',
    ],
  },
  EYRIE: {
    setupLetter: 'B',
    warriors: '×20 Guerreros',
    buildings: '×7 Nidos',
    tokens: '(ninguna)',
    other: '×4 Cartas de Líder · ×2 Visires Leales',
    stats: [
      { label: 'Complejidad', value: 'BAJA', pct: 38 },
      { label: 'Agresividad', value: 'ALTA', pct: 92 },
      { label: 'Abundancia de Cartas', value: 'BAJA', pct: 36 },
      { label: 'Capacidad de Fabricación', value: 'MODERADA', pct: 56 },
    ],
    setupSteps: [
      'Colocá 6 guerreros y 1 Nido en el claro de esquina diagonalmente opuesto a la Fortaleza (o en cualquier esquina si no juega el Marquesado).',
      'Elegí 1 de tus 4 Líderes iniciales (Constructor, Carismático, Comandante o Déspota).',
      'Colocá el Líder en su espacio y asigná tus 2 Visires Leales en las columnas del Decreto indicadas.',
    ],
    playTitle: 'Jugar como el Nido de Águilas',
    playParagraphs: [
      'Tu objetivo es restaurar la antigua gloria de la dinastía retomando el control territorial del bosque. Al Atardecer de cada turno sumás PV según la cantidad de Nidos construidos en el mapa.',
      'Estás atado al Decreto: cada turno debés agregar 1 o 2 cartas al Decreto (como máximo una de Pájaro) y luego resolver TODAS sus entradas de izquierda a derecha. Si fallás una sola acción, caés en Crisis, perdés puntos por cada carta de Pájaro, purgás el Decreto y cambiás de Líder.',
      'Recordá Señores del Bosque: gobernás cualquier claro en el que empates en presencia (guerreros + edificios). En cambio, Desdén por el Comercio limita a +1 PV tus objetos fabricados salvo con el Líder Constructor.',
    ],
  },
  ALLIANCE: {
    setupLetter: 'C',
    warriors: '×10 Guerreros',
    buildings: '×3 Bases (Zorro, Conejo, Ratón)',
    tokens: '×10 Simpatía',
    other: '(ninguna)',
    stats: [
      { label: 'Complejidad', value: 'ALTA', pct: 88 },
      { label: 'Agresividad', value: 'MODERADA', pct: 62 },
      { label: 'Abundancia de Cartas', value: 'MODERADA', pct: 62 },
      { label: 'Capacidad de Fabricación', value: 'ALTA', pct: 86 },
    ],
    setupSteps: [
      'Robá 3 cartas del mazo y agregalas directamente a tu pila de Partidarios.',
      'Colocá tus 3 Bases en sus espacios del tablero y rellená el track con tus 10 fichas de Simpatía.',
    ],
    playTitle: 'Jugar como la Alianza del Bosque',
    playParagraphs: [
      'Trabajás en las sombras para ganar la Simpatía de los habitantes oprimidos del bosque. Cuantas más fichas de Simpatía coloques en el mapa, más puntos de victoria sumás exponencialmente.',
      'Necesitás Partidarios para extender Simpatía o provocar Revueltas. Podés movilizar cartas de tu mano o aprovechar Indignación: cada vez que un rival retire Simpatía o mueva guerreros a un claro con Simpatía tuya, debe entregarte una carta del palo (o mostrarte su mano).',
      'Con Guerra de Guerrillas, al defender siempre te quedás con el dado más alto y el atacante con el más bajo. Protegé tus Bases: perder una descarta tus Partidarios de ese palo y reduce a la mitad tus Oficiales.',
    ],
  },
  VAGABOND: {
    setupLetter: 'E',
    warriors: '(ninguno)',
    buildings: '(ninguno)',
    tokens: '(ninguna)',
    other: '×1 Peón · ×7 Objetos iniciales · ×4 Objetos de Ruina · Fichas de Relación · Cartas de Personaje',
    stats: [
      { label: 'Complejidad', value: 'MODERADA', pct: 66 },
      { label: 'Agresividad', value: 'MODERADA', pct: 62 },
      { label: 'Abundancia de Cartas', value: 'MODERADA', pct: 64 },
      { label: 'Capacidad de Fabricación', value: 'BAJA', pct: 35 },
    ],
    setupSteps: [
      'Elegí 1 Carta de Personaje (Ladrón, Manitas o Montaraz) y tomá sus objetos iniciales.',
      'Colocá tu Peón en cualquier bosque del mapa.',
      'Dejá las 4 Ruinas con objetos mezclados en sus claros marcados y colocá los marcadores de relación de cada facción rival en Indiferente.',
    ],
    playTitle: 'Jugar como el Vagabundo',
    playParagraphs: [
      'No respondés a ningún ejército: explorás los claros y bosques en solitario acumulando objetos en tu Mochila y en tus contadores de Té, Bolsas y Monedas.',
      'Sumás puntos mejorando Relaciones al ayudar facciones amigas (+1 o +2 PV), completando Misiones y combatiendo contra facciones Hostiles (+1 PV extra por cada pieza hostil retirada en tu turno).',
      'Como sos Errante y Solitario, tu peón no es un guerrero ni puede retirarse del mapa, pero tus objetos sufren daño al recibir golpes. Si descansás una noche en el bosque, reparás todos tus objetos al instante.',
    ],
  },
};

export const FactionBoardModal: React.FC = () => {
  const view = useGameStore((s) => s.view);
  const factionBoardModal = useGameStore((s) => s.factionBoardModal);
  const openFactionBoardModal = useGameStore((s) => s.openFactionBoardModal);
  const closeFactionBoardModal = useGameStore((s) => s.closeFactionBoardModal);

  const [isFlipped, setIsFlipped] = useState(false);
  const [inspectedBoardCard, setInspectedBoardCard] = useState<InspectedBoardCard | null>(null);

  useEffect(() => {
    setIsFlipped(false);
    setInspectedBoardCard(null);
  }, [factionBoardModal]);

  useEffect(() => {
    if (!factionBoardModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (inspectedBoardCard) setInspectedBoardCard(null);
        else closeFactionBoardModal();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        audioManager.playSfx('cardFlip');
        setIsFlipped((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [factionBoardModal, inspectedBoardCard, closeFactionBoardModal]);

  if (!view || !factionBoardModal) return null;

  const faction = factionBoardModal;
  const themeClass = `is-${faction.toLowerCase()}`;
  const player = Object.values(view.players).find((p) => p.faction === faction) ?? null;
  const back = BACK_DATA[faction];

  const openBoardCard = (card: InspectedBoardCard) => {
    audioManager.playSfx('cardFlip');
    setInspectedBoardCard(card);
  };

  const renderCraftedBox = () => (
    <div className="fbm-crafted-box">
      <div className="fbm-mini-title">Objetos y Cartas en Juego</div>
      <div className="fbm-crafted-row">
        {player && (player.craftedItems.length > 0 || player.craftedCards.length > 0) ? (
          <>
            {player.craftedItems.map((iId) => {
              const t = view.zones.items[iId]?.type;
              return (
                <span key={iId} className="fbm-item-token" title={t ? ITEM_ES[t] : iId}>
                  {t && <ItemIconSvg type={t} size={18} />}
                </span>
              );
            })}
            {player.craftedCards.map((cId) => {
              const suit = getCardDef(cId).suit;
              return (
                <button
                  key={cId}
                  type="button"
                  className="fbm-crafted-card-chip"
                  style={{ borderColor: SUIT_ES[suit].color, background: SUIT_ES[suit].bg }}
                  onClick={() => openBoardCard({ kind: 'DECK', cardId: cId })}
                  title={`${cardNameEs(cId)} — Clic para ampliar carta`}
                >
                  <SuitBadgeSvg suit={suit} size={12} />
                  <span>{cardNameEs(cId)}</span>
                </button>
              );
            })}
          </>
        ) : (
          <span className="fbm-muted-tiny">Sin objetos ni cartas persistentes fabricadas todavía.</span>
        )}
      </div>
    </div>
  );

  return (
    <AnimatePresence>
      <motion.div
        className="fbm-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        onClick={() => {
          audioManager.playSfx('uiClickSecondary');
          closeFactionBoardModal();
        }}
      >
        <motion.div
          className="fbm-shell"
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.22 }}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label={`Tablero físico de ${FACTION_ES[faction].name}`}
        >
          {/* Top Modal Toolbar: Faction Tabs + Flip + Close */}
          <div className="fbm-toolbar">
            <div className="fbm-faction-tabs">
              {view.turn.order.map((pId) => {
                const fac = view.players[pId]!.faction;
                const isActive = fac === faction;
                return (
                  <button
                    key={pId}
                    type="button"
                    className={`fbm-tab-btn ${isActive ? 'is-active' : ''}`}
                    style={{
                      borderColor: isActive ? FACTION_ES[fac].color : undefined,
                      background: isActive ? FACTION_ES[fac].tint : undefined,
                    }}
                    onClick={() => {
                      audioManager.playSfx('uiClickPrimary');
                      openFactionBoardModal(fac);
                    }}
                  >
                    <FactionMeepleSvg faction={fac} size={18} />
                    <span>{FACTION_ES[fac].short}</span>
                  </button>
                );
              })}
            </div>

            <div className="fbm-toolbar-actions">
              <span className="fbm-side-pill">
                {isFlipped ? 'Reverso · Preparación y Guía' : 'Anverso · Tablero en vivo'}
              </span>
              <button
                type="button"
                className="parchment-primary-btn fbm-flip-btn"
                onClick={() => {
                  audioManager.playSfx('cardFlip');
                  setIsFlipped((v) => !v);
                }}
                title="Dar vuelta el tablero (atajo F)"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 7h13l-3-3" />
                  <path d="M16 7l-3 3" />
                  <path d="M21 17H8l3 3" />
                  <path d="M8 17l3-3" />
                </svg>
                <span>Dar vuelta</span>
              </button>
              <button
                type="button"
                className="parchment-btn"
                onClick={() => {
                  audioManager.playSfx('uiClickSecondary');
                  closeFactionBoardModal();
                }}
                title="Cerrar (Esc)"
              >
                Cerrar
              </button>
            </div>
          </div>

          {/* 3D Flip Scene */}
          <div className="fbm-scene">
            <motion.div
              className="fbm-card-3d"
              initial={false}
              animate={{ rotateY: isFlipped ? 180 : 0 }}
              transition={{ duration: 0.68, ease: [0.22, 1, 0.36, 1] }}
              style={{ transformStyle: 'preserve-3d' }}
            >
              {/* ================= FRONT FACE (LIVE-SYNCED PHYSICAL BOARD) ================= */}
              <div
                className={`fbm-face is-front ${themeClass}`}
                style={{ pointerEvents: isFlipped ? 'none' : 'auto' }}
              >
                {/* MARQUISE FRONT */}
                {faction === 'MARQUISE' && (() => {
                  const mq = view.factions.marquise;
                  const builtSaw = mq ? 6 - mq.buildingsRemaining.sawmill : 0;
                  const builtWork = mq ? 6 - mq.buildingsRemaining.workshop : 0;
                  const builtRec = mq ? 6 - mq.buildingsRemaining.recruiter : 0;

                  return (
                    <div className="fbm-board-grid fbm-marquise">
                      <div className="fbm-header-card">
                        <div className="fbm-title-banner">
                          <FactionCrestImg faction="MARQUISE" height={64} />
                          <div>
                            <h2 className="fbm-board-title">El Marquesado Gatuno</h2>
                            <p className="fbm-lore">
                              Conquistaste el bosque. Ahora debés construir un reino digno de tu nombre.
                            </p>
                          </div>
                        </div>
                        <div className="fbm-traits-row">
                          <div className="fbm-trait-box">
                            <strong>La Fortaleza</strong>
                            <span>Solo vos podés colocar piezas en el claro de la Fortaleza.</span>
                          </div>
                          <div className="fbm-trait-box">
                            <strong>Hospitales de Campaña</strong>
                            <span>Cuando retiran guerreros tuyos, descartá 1 carta del palo para devolverlos a la Fortaleza.</span>
                          </div>
                          {renderCraftedBox()}
                        </div>
                      </div>

                      <div className="fbm-body-2col">
                        <div className="fbm-phases-col">
                          <div className="fbm-phase-band is-dawn">
                            <h4>Amanecer</h4>
                            <p>Colocá <strong>1 Madera</strong> en cada Aserradero del mapa.</p>
                          </div>
                          <div className="fbm-phase-band is-day">
                            <h4>Día</h4>
                            <p><strong>1.º Fabricar</strong> activando Talleres.</p>
                            <p><strong>2.º</strong> Hasta <strong>3 acciones</strong> (+1 por cada carta de Pájaro descartada):</p>
                            <ul>
                              <li><strong>Combatir</strong> en 1 claro.</li>
                              <li><strong>Marchar</strong> (hasta 2 movimientos).</li>
                              <li><strong>Reclutar</strong> 1 guerrero en cada Reclutador (1 vez/turno).</li>
                              <li><strong>Construir</strong> gastando Madera conectada por claros gobernados.</li>
                              <li><strong>Forzar producción</strong> descartando carta del claro con Aserradero.</li>
                            </ul>
                          </div>
                          <div className="fbm-phase-band is-eve">
                            <h4>Atardecer</h4>
                            <p>Robá <strong>1 carta</strong> + 1 por cada ícono de robo revelado. Descartá hasta quedar con 5.</p>
                          </div>
                        </div>

                        <div className="fbm-tracks-col">
                          <div className="fbm-parchment-panel">
                            <div className="fbm-panel-head">
                              <strong>Edificios (Costo en Madera y PV al construir)</strong>
                              {mq && (
                                <span className="fbm-live-pills">
                                  <span>Guerreros: <strong>{mq.warriorSupply}</strong>/25</span>
                                  <span>Madera: <strong>{mq.woodSupply}</strong>/8</span>
                                  <span>Fortaleza: <strong>{mq.keepDestroyed ? 'Caída' : 'Activa'}</strong></span>
                                </span>
                              )}
                            </div>

                            <div className="fbm-mq-grid">
                              <div className="fbm-mq-cost-row">
                                <span className="fbm-mq-row-label">Costo</span>
                                {MARQUISE_BUILDING_TRACK.map((col) => (
                                  <span key={col.column} className="fbm-mq-cost-cell">
                                    <img src={TOKEN_SPRITES.wood} width={15} height={15} className="sprite-img" alt="" />
                                    <strong>{col.woodCost}</strong>
                                  </span>
                                ))}
                              </div>

                              {(
                                [
                                  { label: 'Aserraderos', type: 'MARQUISE_SAWMILL', built: builtSaw, key: 'sawmillVp' },
                                  { label: 'Talleres', type: 'MARQUISE_WORKSHOP', built: builtWork, key: 'workshopVp' },
                                  { label: 'Reclutadores', type: 'MARQUISE_RECRUITER', built: builtRec, key: 'recruiterVp' },
                                ] as const
                              ).map((row) => (
                                <div key={row.label} className="fbm-mq-track-row">
                                  <span className="fbm-mq-row-label">{row.label}</span>
                                  {MARQUISE_BUILDING_TRACK.map((col, idx) => {
                                    const isBuilt = idx < row.built;
                                    const isNext = idx === row.built;
                                    return (
                                      <div
                                        key={col.column}
                                        className={`fbm-track-slot ${isBuilt ? 'is-revealed' : 'is-covered'} ${
                                          isNext ? 'is-next' : ''
                                        }`}
                                      >
                                        {isBuilt ? (
                                          <div className="fbm-slot-reward">
                                            <span className="fbm-laurel">+{col[row.key]}</span>
                                            {row.label === 'Reclutadores' && col.recruiterDrawBonus > 0 && (
                                              <span className="fbm-draw-pip">
                                                +1 <DeckIconSvg size={12} />
                                              </span>
                                            )}
                                          </div>
                                        ) : (
                                          <div className="fbm-slot-piece" title={`${row.label} disponible en tablero`}>
                                            <BuildingGlyphSvg type={row.type} size={32} />
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* EYRIE FRONT */}
                {faction === 'EYRIE' && (() => {
                  const ey = view.factions.eyrie;
                  const builtCount = ey ? 7 - ey.roostsRemaining : 0;
                  const activeLeader = ey?.currentLeader ?? null;
                  return (
                    <div className="fbm-board-grid fbm-eyrie">
                      {/* Top El Decreto Strip */}
                      <div className="fbm-decree-board">
                        <div className="fbm-decree-banner">El Decreto (Resolver de izquierda a derecha)</div>
                        <div className="fbm-decree-4cols">
                          {(
                            [
                              { col: 'RECRUIT', sub: '...en claro con Nido' },
                              { col: 'MOVE', sub: '...desde claro correspondiente' },
                              { col: 'BATTLE', sub: '...en claro correspondiente' },
                              { col: 'BUILD', sub: '...en claro gobernado sin Nido' },
                            ] as const
                          ).map(({ col, sub }) => {
                            const entries = ey?.decree[col] ?? [];
                            return (
                              <div key={col} className="fbm-decree-col">
                                <div className="fbm-decree-head">
                                  <strong>{DECREE_COL_ES[col]}</strong>
                                  <span>{sub}</span>
                                </div>
                                <div className="fbm-decree-cards">
                                  {entries.length === 0 ? (
                                    <span className="fbm-muted-tiny">Vacío</span>
                                  ) : (
                                    entries.map((entry) => {
                                      const suit: Suit =
                                        entry.kind === 'VIZIER' ? 'BIRD' : getCardDef(entry.cardId).suit;
                                      return (
                                        <button
                                          key={entry.entryId}
                                          type="button"
                                          className={`fbm-decree-pip is-clickable ${
                                            entry.kind === 'VIZIER' ? 'is-vizier' : ''
                                          }`}
                                          onClick={() =>
                                            openBoardCard(
                                              entry.kind === 'VIZIER'
                                                ? { kind: 'VIZIER' }
                                                : { kind: 'DECK', cardId: entry.cardId },
                                            )
                                          }
                                          title={
                                            entry.kind === 'VIZIER'
                                              ? 'Visir Leal (Pájaro) — Clic para ver carta'
                                              : `${cardNameEs(entry.cardId)} — Clic para ver carta`
                                          }
                                        >
                                          <SuitBadgeSvg suit={suit} size={15} />
                                          <span>
                                            {entry.kind === 'VIZIER' ? 'Visir' : cardNameEs(entry.cardId)}
                                          </span>
                                        </button>
                                      );
                                    })
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="fbm-header-card">
                        <div className="fbm-title-banner">
                          <FactionCrestImg faction="EYRIE" height={60} />
                          <div>
                            <h2 className="fbm-board-title">El Nido de Águilas</h2>
                            <p className="fbm-lore">Tras caer en desgracia, reclamás el bosque que es tuyo por derecho.</p>
                          </div>
                        </div>
                        <div className="fbm-traits-row">
                          <div className="fbm-trait-box">
                            <strong>Señores del Bosque</strong>
                            <span>Gobernás cualquier claro en el que empates en presencia.</span>
                          </div>
                          <div className="fbm-trait-box">
                            <strong>Desdén por el Comercio</strong>
                            <span>Al fabricar objetos ganás como máximo +1 PV.</span>
                          </div>
                          {renderCraftedBox()}
                        </div>
                      </div>

                      <div className="fbm-body-2col">
                        <div className="fbm-phases-col">
                          <div className="fbm-phase-band is-dawn">
                            <h4>Amanecer</h4>
                            <p><strong>1.º</strong> Si no tenés cartas, robá 1.</p>
                            <p><strong>2.º</strong> Agregá 1 o 2 cartas al Decreto (máx. 1 de Pájaro).</p>
                            <p><strong>3.º</strong> Sin Nidos: colocá 1 Nido y 3 guerreros en el claro con menos guerreros.</p>
                          </div>
                          <div className="fbm-phase-band is-day">
                            <h4>Día</h4>
                            <p><strong>1.º Fabricar</strong> activando Nidos.</p>
                            <p><strong>2.º Resolver el Decreto</strong> de izquierda a derecha, cumpliendo cada entrada.</p>
                          </div>
                          <div className="fbm-phase-band is-eve">
                            <h4>Atardecer</h4>
                            <p>Sumás PV del espacio más a la derecha revelado en Nidos. Robá 1 + íconos revelados y descartá hasta 5.</p>
                          </div>
                        </div>

                        <div className="fbm-tracks-col">
                          <div className="fbm-parchment-panel">
                            <div className="fbm-panel-head">
                              <strong>Nidos ({builtCount}/7 construidos)</strong>
                              {ey && <span>Reserva: <strong>{ey.warriorSupply}</strong>/20 guerreros</span>}
                            </div>
                            <div className="fbm-ey-roosts">
                              {EYRIE_ROOST_TRACK.map((slot, idx) => {
                                const isBuilt = idx < builtCount;
                                return (
                                  <div
                                    key={slot.roostsOnMap}
                                    className={`fbm-track-slot ${isBuilt ? 'is-revealed' : 'is-covered'}`}
                                  >
                                    {isBuilt ? (
                                      <div className="fbm-slot-reward">
                                        <span className="fbm-laurel">+{slot.vp}</span>
                                        {slot.drawBonus > 0 && (
                                          <span className="fbm-draw-pip">
                                            +1 <DeckIconSvg size={12} />
                                          </span>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="fbm-slot-piece">
                                        <BuildingGlyphSvg type="EYRIE_ROOST" size={32} />
                                        <span className="fbm-slot-sub">+{slot.vp}</span>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="fbm-ey-bottom-row">
                            <div className="fbm-parchment-panel fbm-chaos-box">
                              <strong>Caos (Si fallás el Decreto)</strong>
                              <ol>
                                <li><strong>Humillación:</strong> −1 PV por cada Pájaro/Visir en el Decreto.</li>
                                <li><strong>Purga:</strong> Descartás el Decreto (no los Visires).</li>
                                <li><strong>Deposición:</strong> Elegís un nuevo Líder y reasignás Visires.</li>
                                <li><strong>Descanso:</strong> Termina el Día y pasás a Atardecer.</li>
                              </ol>
                            </div>
                            <div className="fbm-parchment-panel fbm-leader-card">
                              <div className="fbm-mini-title">Líder Activo y Líderes del Nido</div>
                              {activeLeader ? (
                                <button
                                  type="button"
                                  className="fbm-inline-card-btn"
                                  onClick={() =>
                                    openBoardCard({
                                      kind: 'LEADER',
                                      leaderId: activeLeader,
                                      status: 'ACTIVE',
                                    })
                                  }
                                  title="Clic para ampliar la carta del Líder"
                                >
                                  <FactionCard
                                    kind="LEADER"
                                    leaderId={activeLeader}
                                    variant="compact"
                                    status="ACTIVE"
                                  />
                                </button>
                              ) : (
                                <span className="fbm-muted-tiny">Pendiente de elegir en Preparación.</span>
                              )}

                              <div className="fbm-leader-roster">
                                {ALL_EYRIE_LEADERS.map((lid) => {
                                  const status: 'ACTIVE' | 'AVAILABLE' | 'USED' =
                                    activeLeader === lid
                                      ? 'ACTIVE'
                                      : ey?.availableLeaders.includes(lid)
                                        ? 'AVAILABLE'
                                        : 'USED';
                                  return (
                                    <button
                                      key={lid}
                                      type="button"
                                      className={`fbm-roster-pill is-${status.toLowerCase()}`}
                                      onClick={() => openBoardCard({ kind: 'LEADER', leaderId: lid, status })}
                                      title={`${LEADER_ES[lid]} (${
                                        status === 'ACTIVE'
                                          ? 'Activo'
                                          : status === 'AVAILABLE'
                                            ? 'Disponible'
                                            : 'Depuesto'
                                      }) — Clic para ver carta`}
                                    >
                                      <strong>{LEADER_ES[lid]}</strong>
                                      <span>
                                        {status === 'ACTIVE'
                                          ? 'Activo'
                                          : status === 'AVAILABLE'
                                            ? 'Disp.'
                                            : 'Usado'}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* ALLIANCE FRONT */}
                {faction === 'ALLIANCE' && (() => {
                  const al = view.factions.alliance;
                  const placedSym = al ? 10 - al.sympathyRemaining : 0;
                  return (
                    <div className="fbm-board-grid fbm-alliance">
                      <div className="fbm-header-card">
                        <div className="fbm-title-banner">
                          <FactionCrestImg faction="ALLIANCE" height={62} />
                          <div>
                            <h2 className="fbm-board-title">La Alianza del Bosque</h2>
                            <p className="fbm-lore">Ganás el apoyo popular con Simpatía y levantás Revueltas contra el poder.</p>
                          </div>
                        </div>
                        <div className="fbm-traits-row">
                          <div className="fbm-trait-box">
                            <strong>Indignación</strong>
                            <span>Quien retire Simpatía o mueva guerreros allí debe darte 1 carta del palo (o mostrar su mano).</span>
                          </div>
                          <div className="fbm-trait-box">
                            <strong>Guerra de Guerrillas</strong>
                            <span>Como defensor en batalla, siempre usás el dado mayor y el atacante el menor.</span>
                          </div>
                          {renderCraftedBox()}
                        </div>
                      </div>

                      <div className="fbm-phases-3col">
                        <div className="fbm-phase-band is-dawn">
                          <h4>Amanecer</h4>
                          <p><strong>1.º Revuelta:</strong> Gastá 2 Partidarios para retirar piezas enemigas y colocar Base + guerreros.</p>
                          <p><strong>2.º Extender Simpatía:</strong> Gastá Partidarios según el track.</p>
                        </div>
                        <div className="fbm-phase-band is-day">
                          <h4>Día</h4>
                          <p><strong>Fabricar</strong> activando Simpatía.</p>
                          <p><strong>Movilizar:</strong> Mano → Partidarios.</p>
                          <p><strong>Entrenar:</strong> Carta del palo de Base → +1 Oficial.</p>
                        </div>
                        <div className="fbm-phase-band is-eve">
                          <h4>Atardecer</h4>
                          <p><strong>1.º Operaciones Militares</strong> (tantas como Oficiales): Mover, Combatir, Reclutar u Organizar.</p>
                          <p><strong>2.º</strong> Robá 1 + íconos revelados y descartá hasta 5.</p>
                        </div>
                      </div>

                      <div className="fbm-al-bottom">
                        <div className="fbm-parchment-panel fbm-supporters-box">
                          <strong>Partidarios ({al?.supportersCount ?? 0})</strong>
                          <span className="fbm-muted-tiny">Sin Bases en el mapa, máximo 5 cartas.</span>
                          <div className="fbm-sup-list">
                            {al?.supporters ? (
                              al.supporters.map((cId, i) => (
                                <button
                                  key={`${cId}-${i}`}
                                  type="button"
                                  className="supporter-chip is-clickable"
                                  onClick={() => openBoardCard({ kind: 'DECK', cardId: cId })}
                                  title={`${cardNameEs(cId)} — Clic para ampliar carta`}
                                >
                                  <SuitBadgeSvg suit={getCardDef(cId).suit} size={12} />
                                  <span>{cardNameEs(cId)}</span>
                                </button>
                              ))
                            ) : (
                              <span className="fbm-hidden-deck">
                                <DeckIconSvg size={20} /> {al?.supportersCount ?? 0} ocultos
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="fbm-al-right">
                          <div className="fbm-al-top-boxes">
                            <div className="fbm-parchment-panel">
                              <strong>Bases</strong>
                              <div className="fbm-al-bases">
                                {(['FOX', 'RABBIT', 'MOUSE'] as const).map((suit) => {
                                  const built = al ? !al.basesRemaining[suit] : false;
                                  const bType =
                                    suit === 'FOX'
                                      ? 'ALLIANCE_BASE_FOX'
                                      : suit === 'RABBIT'
                                        ? 'ALLIANCE_BASE_RABBIT'
                                        : 'ALLIANCE_BASE_MOUSE';
                                  return (
                                    <div
                                      key={suit}
                                      className={`fbm-track-slot ${built ? 'is-revealed' : 'is-covered'}`}
                                    >
                                      {built ? (
                                        <span className="fbm-draw-pip">
                                          +1 <DeckIconSvg size={12} />
                                        </span>
                                      ) : (
                                        <BuildingGlyphSvg type={bType} size={30} />
                                      )}
                                      <SuitBadgeSvg suit={suit} size={12} />
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="fbm-parchment-panel">
                              <strong>Oficiales ({al?.officers ?? 0})</strong>
                              <div className="fbm-officers-row">
                                {al && al.officers > 0 ? (
                                  Array.from({ length: al.officers }, (_, idx) => (
                                    <FactionMeepleSvg key={idx} faction="ALLIANCE" size={22} />
                                  ))
                                ) : (
                                  <span className="fbm-muted-tiny">0 oficiales entrenados</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="fbm-parchment-panel">
                            <div className="fbm-panel-head">
                              <strong>Simpatía ({placedSym}/10 en mapa)</strong>
                              <span className="fbm-muted-tiny">Ley Marcial: +1 Partidario si hay ≥3 guerreros enemigos.</span>
                            </div>
                            <div className="fbm-al-sympathy">
                              {ALLIANCE_SYMPATHY_TRACK.map((slot, idx) => {
                                const isPlaced = idx < placedSym;
                                return (
                                  <div
                                    key={slot.index}
                                    className={`fbm-track-slot ${isPlaced ? 'is-revealed' : 'is-covered'}`}
                                    title={`Simpatía #${slot.index}: costo ${slot.supporterCost}, +${slot.vp} PV`}
                                  >
                                    {isPlaced ? (
                                      <span className="fbm-laurel">+{slot.vp}</span>
                                    ) : (
                                      <>
                                        <img
                                          src={TOKEN_SPRITES.sympathy}
                                          width={26}
                                          height={26}
                                          className="sprite-img"
                                          alt=""
                                        />
                                        <span className="fbm-slot-sub">
                                          <span>{slot.supporterCost}</span>
                                          <DeckIconSvg size={12} />
                                        </span>
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* VAGABOND FRONT */}
                {faction === 'VAGABOND' && (() => {
                  const vb = view.factions.vagabond;
                  const itemEntries = vb ? Object.entries(vb.items) : [];
                  const trackItems = itemEntries.filter(([, s]) => s.zone === 'TRACK');
                  const teas = trackItems.filter(([id]) => view.zones.items[id]?.type === 'TEA');
                  const coins = trackItems.filter(([id]) => view.zones.items[id]?.type === 'COIN');
                  const bags = trackItems.filter(([id]) => view.zones.items[id]?.type === 'BAG');
                  const satchel = itemEntries.filter(([, s]) => s.zone === 'SATCHEL');
                  const damaged = itemEntries.filter(([, s]) => s.zone === 'DAMAGED');
                  const charId = vb?.character ?? null;

                  const relCols: Array<{ key: VagabondRelationship; title: string }> = [
                    { key: 'INDIFFERENT', title: 'Indiferente' },
                    { key: 'LEVEL_1', title: 'Amistoso 1 (+1 PV)' },
                    { key: 'LEVEL_2', title: 'Amistoso 2 (+2 PV)' },
                    { key: 'ALLIED', title: 'Aliado (+2 PV)' },
                  ];

                  return (
                    <div className="fbm-board-grid fbm-vagabond">
                      <div className="fbm-header-card">
                        <div className="fbm-title-banner">
                          <FactionCrestImg faction="VAGABOND" height={62} />
                          <div>
                            <h2 className="fbm-board-title">El Vagabundo</h2>
                            <p className="fbm-lore">Vagás por los bosques buscando un lugar en la nueva sociedad.</p>
                          </div>
                        </div>
                        <div className="fbm-traits-row">
                          <div className="fbm-trait-box">
                            <strong>Grácil</strong>
                            <span>Podés moverte sin importar quién gobierne el claro.</span>
                          </div>
                          <div className="fbm-trait-box">
                            <strong>Errante y Solitario</strong>
                            <span>Tu peón no es un guerrero ni puede ser retirado del mapa.</span>
                          </div>
                        </div>
                      </div>

                      <div className="fbm-body-2col">
                        <div className="fbm-phases-col">
                          <div className="fbm-phase-band is-dawn">
                            <h4>Amanecer</h4>
                            <div className="fbm-vb-slot-row">
                              <span><strong>1.º Refrescar 3</strong> +2 por cada Té:</span>
                              <div className="fbm-vb-mini-slots">
                                {[0, 1, 2].map((i) => (
                                  <span key={i} className={`fbm-vb-slot ${teas[i] ? 'is-filled' : ''}`}>
                                    {teas[i] ? <ItemIconSvg type="TEA" size={16} /> : 'Té'}
                                  </span>
                                ))}
                              </div>
                            </div>
                            <p><strong>2.º Deslizarse</strong> gratis a cualquier claro o bosque adyacente.</p>
                          </div>

                          <div className="fbm-phase-band is-day">
                            <h4>Día (Agotá 1 objeto por acción)</h4>
                            <div className="fbm-vb-actions-grid">
                              <span><ItemIconSvg type="BOOT" size={14} /> <strong>Mover</strong></span>
                              <span><ItemIconSvg type="SWORD" size={14} /> <strong>Batallar</strong></span>
                              <span><ItemIconSvg type="TORCH" size={14} /> <strong>Explorar Ruina</strong> (+1 PV)</span>
                              <span><ItemIconSvg type="CROSSBOW" size={14} /> <strong>Golpear</strong></span>
                              <span><ItemIconSvg type="HAMMER" size={14} /> <strong>Reparar / Fabricar</strong></span>
                              <span><DeckIconSvg size={13} /> <strong>Ayudar / Misión</strong></span>
                            </div>
                          </div>

                          <div className="fbm-phase-band is-eve">
                            <h4>Atardecer</h4>
                            <p><strong>1.º Noche de descanso:</strong> En un bosque, repará todos tus objetos.</p>
                            <div className="fbm-vb-slot-row">
                              <span><strong>2.º Robar 1</strong> +1 por Moneda:</span>
                              <div className="fbm-vb-mini-slots">
                                {[0, 1, 2].map((i) => (
                                  <span key={i} className={`fbm-vb-slot ${coins[i] ? 'is-filled' : ''}`}>
                                    {coins[i] ? (
                                      <ItemIconSvg type="COIN" size={16} />
                                    ) : (
                                      <span style={{ opacity: 0.35, display: 'inline-flex' }}>
                                        <ItemIconSvg type="COIN" size={14} />
                                      </span>
                                    )}
                                  </span>
                                ))}
                              </div>
                            </div>
                            <p><strong>3.º</strong> Descartá hasta 5 cartas.</p>
                            <div className="fbm-vb-slot-row">
                              <span><strong>4.º Mochila máx. 6</strong> +2 por Bolsa:</span>
                              <div className="fbm-vb-mini-slots">
                                {[0, 1, 2].map((i) => (
                                  <span key={i} className={`fbm-vb-slot ${bags[i] ? 'is-filled' : ''}`}>
                                    {bags[i] ? (
                                      <ItemIconSvg type="BAG" size={16} />
                                    ) : (
                                      <span style={{ opacity: 0.35, display: 'inline-flex' }}>
                                        <ItemIconSvg type="BAG" size={14} />
                                      </span>
                                    )}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="fbm-tracks-col fbm-vb-right-col">
                          <div className="fbm-ey-bottom-row fbm-vb-split-row">
                            <div className="fbm-parchment-panel fbm-vb-center-stack">
                              <div>
                                <div className="fbm-mini-title">Mochila ({satchel.length})</div>
                                <div className="vb-satchel-grid" style={{ marginTop: 4 }}>
                                  {satchel.length === 0 ? (
                                    <span className="fbm-muted-tiny">Vacía</span>
                                  ) : (
                                    satchel.map(([id, st]) => {
                                      const t = view.zones.items[id]?.type;
                                      const isReady = st.status === 'READY';
                                      return (
                                        <div
                                          key={id}
                                          className={`vb-satchel-token ${
                                            isReady ? 'is-ready' : 'is-exhausted'
                                          }`}
                                          title={`${t ? ITEM_ES[t] : id}: ${
                                            isReady ? 'Listo' : 'Agotado'
                                          }`}
                                        >
                                          {t && <ItemIconSvg type={t} size={17} />}
                                        </div>
                                      );
                                    })
                                  )}
                                </div>
                              </div>

                              <div>
                                <div className="fbm-mini-title">Dañados ({damaged.length})</div>
                                <div className="vb-satchel-grid" style={{ marginTop: 4 }}>
                                  {damaged.length === 0 ? (
                                    <span className="fbm-muted-tiny">Ninguno</span>
                                  ) : (
                                    damaged.map(([id]) => {
                                      const t = view.zones.items[id]?.type;
                                      return (
                                        <div
                                          key={id}
                                          className="vb-satchel-token is-damaged"
                                          title={`${t ? ITEM_ES[t] : id}: Dañado`}
                                        >
                                          {t && <ItemIconSvg type={t} size={17} />}
                                        </div>
                                      );
                                    })
                                  )}
                                </div>
                              </div>

                              <div>
                                <div className="fbm-mini-title">Tracks (Té · Bolsas · Monedas)</div>
                                <div className="vb-tracks-rows" style={{ marginTop: 4 }}>
                                  {(
                                    [
                                      { type: 'TEA', list: teas },
                                      { type: 'BAG', list: bags },
                                      { type: 'COIN', list: coins },
                                    ] as const
                                  ).map((row) => (
                                    <div key={row.type} className="vb-track-line">
                                      <span className="vst-label">{ITEM_ES[row.type]}</span>
                                      <div className="vst-slots-3">
                                        {[0, 1, 2].map((idx) => {
                                          const entry = row.list[idx];
                                          const st = entry?.[1];
                                          return (
                                            <div
                                              key={idx}
                                              className={`vb-track-slot ${
                                                st
                                                  ? st.status === 'READY'
                                                    ? 'is-filled'
                                                    : 'is-filled is-exhausted'
                                                  : 'is-empty'
                                              }`}
                                              title={
                                                st
                                                  ? `${ITEM_ES[row.type]} (${
                                                      st.status === 'READY' ? 'Listo' : 'Agotado'
                                                    })`
                                                  : `Espacio de ${ITEM_ES[row.type]} vacío`
                                              }
                                            >
                                              {st ? (
                                                <ItemIconSvg type={row.type} size={14} />
                                              ) : (
                                                <span className="vb-slot-ghost">
                                                  <ItemIconSvg type={row.type} size={11} />
                                                </span>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>

                              <div>
                                <div className="fbm-panel-head" style={{ marginBottom: 4 }}>
                                  <span className="fbm-mini-title">Relaciones</span>
                                  <span className="fbm-muted-tiny">Hostil: +1 Bota</span>
                                </div>
                                <div className="fbm-vb-rel-grid">
                                  <div className="fbm-vb-rel-box is-hostile">
                                    <span>Hostil</span>
                                    <div className="fbm-vb-rel-tokens">
                                      {vb &&
                                        Object.entries(vb.relationships)
                                          .filter(([, rel]) => rel === 'HOSTILE')
                                          .map(([pId]) => (
                                            <span
                                              key={pId}
                                              className="vbr-fac-chip"
                                              style={{
                                                background: FACTION_ES[view.players[pId]!.faction].color,
                                              }}
                                              title={`${FACTION_ES[view.players[pId]!.faction].name}: ${RELATIONSHIP_ES.HOSTILE}`}
                                            >
                                              {FACTION_ES[view.players[pId]!.faction].short}
                                            </span>
                                          ))}
                                    </div>
                                  </div>
                                  {relCols.map((col) => (
                                    <div key={col.key} className="fbm-vb-rel-box">
                                      <span>{col.title}</span>
                                      <div className="fbm-vb-rel-tokens">
                                        {vb &&
                                          Object.entries(vb.relationships)
                                            .filter(([, rel]) => rel === col.key)
                                            .map(([pId]) => (
                                              <span
                                                key={pId}
                                                className="vbr-fac-chip"
                                                style={{
                                                  background:
                                                    FACTION_ES[view.players[pId]!.faction].color,
                                                }}
                                                title={`${FACTION_ES[view.players[pId]!.faction].name}: ${RELATIONSHIP_ES[col.key]}`}
                                              >
                                                {FACTION_ES[view.players[pId]!.faction].short}
                                              </span>
                                            ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="fbm-parchment-panel fbm-leader-card">
                              <div className="fbm-mini-title">Personaje y Misiones</div>
                              {charId ? (
                                <button
                                  type="button"
                                  className="fbm-inline-card-btn"
                                  onClick={() =>
                                    openBoardCard({ kind: 'CHARACTER', characterId: charId })
                                  }
                                  title="Clic para ampliar carta de Personaje"
                                >
                                  <FactionCard
                                    kind="CHARACTER"
                                    characterId={charId}
                                    variant="compact"
                                  />
                                </button>
                              ) : (
                                <span className="fbm-muted-tiny">Pendiente de elegir en Preparación.</span>
                              )}

                              {vb && (
                                <div className="fbm-vb-quests-box">
                                  <div className="fbm-panel-head" style={{ marginBottom: 4 }}>
                                    <strong>Misiones Activas ({vb.activeQuests.length})</strong>
                                    <span className="fbm-muted-tiny">
                                      Completadas: Z {vb.completedQuests.FOX} · C{' '}
                                      {vb.completedQuests.RABBIT} · R {vb.completedQuests.MOUSE}
                                    </span>
                                  </div>
                                  <div className="fbm-vb-quests-row">
                                    {vb.activeQuests.map((qId) => (
                                      <button
                                        key={qId}
                                        type="button"
                                        className="fbm-inline-card-btn"
                                        onClick={() =>
                                          openBoardCard({ kind: 'QUEST', questId: qId })
                                        }
                                        title="Clic para ampliar carta de Misión"
                                      >
                                        <FactionCard kind="QUEST" questId={qId} variant="compact" />
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* ================= BACK FACE (COMPONENTS, STATS, SETUP & STRATEGY) ================= */}
              <div
                className={`fbm-face is-back ${themeClass}`}
                style={{ pointerEvents: isFlipped ? 'auto' : 'none' }}
              >
                <div className="fbm-back-wrap">
                  <div className="fbm-parchment-panel fbm-comp-panel">
                    <div className="fbm-comp-heading">Componentes de Facción</div>
                    <div className="fbm-comp-4cols">
                      <div className="fbm-comp-col">
                        <strong>Guerreros</strong>
                        <div className="fbm-comp-val">
                          {faction !== 'VAGABOND' && <FactionMeepleSvg faction={faction} size={26} />}
                          <span>{back.warriors}</span>
                        </div>
                      </div>
                      <div className="fbm-comp-col">
                        <strong>Edificios</strong>
                        <div className="fbm-comp-val">
                          {faction === 'MARQUISE' && <BuildingGlyphSvg type="MARQUISE_SAWMILL" size={24} />}
                          {faction === 'EYRIE' && <BuildingGlyphSvg type="EYRIE_ROOST" size={24} />}
                          {faction === 'ALLIANCE' && <BuildingGlyphSvg type="ALLIANCE_BASE_FOX" size={24} />}
                          <span>{back.buildings}</span>
                        </div>
                      </div>
                      <div className="fbm-comp-col">
                        <strong>Fichas</strong>
                        <div className="fbm-comp-val">
                          {faction === 'MARQUISE' && (
                            <img src={TOKEN_SPRITES.keep} width={22} height={22} className="sprite-img" alt="" />
                          )}
                          {faction === 'ALLIANCE' && (
                            <img src={TOKEN_SPRITES.sympathy} width={22} height={22} className="sprite-img" alt="" />
                          )}
                          <span>{back.tokens}</span>
                        </div>
                      </div>
                      <div className="fbm-comp-col">
                        <strong>Otras Piezas</strong>
                        <div className="fbm-comp-val">
                          {faction === 'VAGABOND' && <FactionMeepleSvg faction="VAGABOND" size={24} />}
                          <span>{back.other}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="fbm-back-2col">
                    <div className="fbm-back-left">
                      <div className="fbm-parchment-panel">
                        <div className="fbm-stat-bars">
                          {back.stats.map((st) => (
                            <div key={st.label} className="fbm-stat-row">
                              <div className="fbm-stat-head">
                                <span>{st.label}</span>
                                <strong>{st.value}</strong>
                              </div>
                              <div className="fbm-stat-track">
                                <div
                                  className="fbm-stat-fill"
                                  style={{
                                    width: `${st.pct}%`,
                                    background: FACTION_ES[faction].color,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="fbm-parchment-panel">
                        <h3 className="fbm-back-sub">Preparación Inicial ({back.setupLetter})</h3>
                        <ol className="fbm-setup-list">
                          {back.setupSteps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    </div>

                    <div className="fbm-parchment-panel fbm-back-right">
                      <div className="fbm-play-head">
                        <h3 className="fbm-back-sub">{back.playTitle}</h3>
                        <FactionCrestImg faction={faction} height={68} />
                      </div>
                      <div className="fbm-play-copy">
                        {back.playParagraphs.map((p, i) => (
                          <p key={i}>{p}</p>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {inspectedBoardCard && (
            <div
              className="fbm-card-inspect-overlay"
              onClick={() => {
                audioManager.playSfx('uiClickSecondary');
                setInspectedBoardCard(null);
              }}
            >
              <motion.div
                className="fbm-card-inspect-box"
                initial={{ opacity: 0, scale: 0.9, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18 }}
                onClick={(e) => e.stopPropagation()}
              >
                {inspectedBoardCard.kind === 'DECK' ? (
                  <RootCard
                    cardId={inspectedBoardCard.cardId}
                    variant="expanded"
                    className="rc-inspect-shadow"
                  />
                ) : inspectedBoardCard.kind === 'LEADER' ? (
                  <FactionCard
                    kind="LEADER"
                    leaderId={inspectedBoardCard.leaderId}
                    status={inspectedBoardCard.status}
                    variant="expanded"
                    className="rc-inspect-shadow"
                  />
                ) : inspectedBoardCard.kind === 'VIZIER' ? (
                  <FactionCard
                    kind="VIZIER"
                    variant="expanded"
                    className="rc-inspect-shadow"
                  />
                ) : inspectedBoardCard.kind === 'CHARACTER' ? (
                  <FactionCard
                    kind="CHARACTER"
                    characterId={inspectedBoardCard.characterId}
                    variant="expanded"
                    className="rc-inspect-shadow"
                  />
                ) : (
                  <FactionCard
                    kind="QUEST"
                    questId={inspectedBoardCard.questId}
                    variant="expanded"
                    className="rc-inspect-shadow"
                  />
                )}
                <button
                  type="button"
                  className="mini-parchment-btn"
                  onClick={() => {
                    audioManager.playSfx('uiClickSecondary');
                    setInspectedBoardCard(null);
                  }}
                >
                  Cerrar
                </button>
              </motion.div>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
