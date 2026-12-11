import React, { useEffect, useRef } from 'react';
import {
  ALL_CLEARING_IDS,
  AUTUMN_MAP,
  EYRIE_ROOST_TRACK,
  getCardDef,
  type CardId,
  type EyrieDecreeColumn,
  type EyrieLeaderId,
  type PlayerView,
  type Suit,
} from '@root/engine';
import { useGameStore } from '../../store.js';
import { audioManager } from '../../ui/audio.js';
import { CARD_HEADER_COLORS, getCardArtUrl } from '../../ui/cardMeta.js';
import {
  EYRIE_LEADER_ART,
  EYRIE_LEADER_CARD_COPY,
  EYRIE_VIZIER_ART,
} from '../../ui/factionCards.js';
import { cardNameEs, DECREE_COL_ES, LEADER_ES, SUIT_ES } from '../../ui/i18n.js';
import { DeckIconSvg, FactionCrestImg, FactionMeepleSvg, SuitBadgeSvg } from '../../ui/icons.js';
import { BUILDING_SPRITE, TOKEN_SPRITES } from '../../ui/sprites.js';
import { MatCraftedTray } from './MatCraftedTray.js';
import { rectFromEl, type MatCardPreview } from './matTypes.js';

interface EyrieMatBoardProps {
  view: PlayerView;
  mode: 'expanded' | 'peek';
  isOwnerTurn: boolean;
  isPlaybackBlocking: boolean;
  onHoverCard: (preview: MatCardPreview | null) => void;
  onInspectLeaders: () => void;
}

const DECREE_COLUMNS: Array<{ col: EyrieDecreeColumn; sub: string }> = [
  { col: 'RECRUIT', sub: 'claro con nido' },
  { col: 'MOVE', sub: 'desde claro' },
  { col: 'BATTLE', sub: 'en claro' },
  { col: 'BUILD', sub: 'sin nido' },
];

function getActiveDecreeCol(view: PlayerView, isOwnerTurn: boolean): EyrieDecreeColumn | null {
  if (view.turn.phase !== 'DAYLIGHT') return null;
  const activeId = view.turn.order[view.turn.activePlayerIndex];
  const activeFac = activeId ? view.players[activeId]?.faction : null;
  if (activeFac !== 'EYRIE' && !isOwnerTurn) return null;

  const reason = view.pendingDecision?.reason;
  if (reason === 'EYRIE_DECREE_RECRUIT') return 'RECRUIT';
  if (reason === 'EYRIE_DECREE_MOVE') return 'MOVE';
  if (reason === 'EYRIE_DECREE_BATTLE_CLEARING' || reason === 'EYRIE_DECREE_BATTLE_DEFENDER') {
    return 'BATTLE';
  }
  if (reason === 'EYRIE_DECREE_BUILD') return 'BUILD';
  if (reason === 'EYRIE_DECREE_SELECT_ENTRY' && view.pendingDecision?.kind === 'CHOOSE_OPTION') {
    const firstOpt = view.pendingDecision.options[0]?.id ?? '';
    if (firstOpt.includes('RECRUIT')) return 'RECRUIT';
    if (firstOpt.includes('MOVE')) return 'MOVE';
    if (firstOpt.includes('BATTLE')) return 'BATTLE';
    if (firstOpt.includes('BUILD')) return 'BUILD';
  }
  return null;
}

function getEyrieTurmoilWarning(view: PlayerView, candidateCardId: CardId | null): string | null {
  if (!candidateCardId || !view.factions.eyrie) return null;
  const eyrie = view.factions.eyrie;
  const cardSuit = getCardDef(candidateCardId).suit;

  const totalBirds = (['RECRUIT', 'MOVE', 'BATTLE', 'BUILD'] as const).reduce(
    (sum, col) =>
      sum +
      eyrie.decree[col].filter((e) => e.kind === 'VIZIER' || getCardDef(e.cardId).suit === 'BIRD')
        .length,
    0,
  );
  if (cardSuit === 'BIRD' && totalBirds >= 2) {
    return `Riesgo: ya hay ${totalBirds} Pájaros en el Decreto (-${totalBirds + 1} PV).`;
  }

  if (cardSuit !== 'BIRD') {
    const eyriePlayer = Object.values(view.players).find((p) => p.faction === 'EYRIE');
    let hasRoostInSuit = false;
    let hasWarriorInSuit = false;
    for (const cId of ALL_CLEARING_IDS) {
      if (AUTUMN_MAP.clearings[cId].suit !== cardSuit) continue;
      const cl = view.board.clearings[cId];
      if ((cl.warriors.EYRIE ?? 0) > 0) hasWarriorInSuit = true;
      if (
        eyriePlayer &&
        cl.slots.some(
          (s) => s.kind === 'BUILDING' && s.owner === eyriePlayer.id && s.type === 'EYRIE_ROOST',
        )
      ) {
        hasRoostInSuit = true;
      }
    }
    if (!hasRoostInSuit && !hasWarriorInSuit) {
      return `Precaución (${SUIT_ES[cardSuit].label}): sin Nido ni guerreros en ese palo.`;
    }
    if (!hasRoostInSuit) {
      return `Atención (${SUIT_ES[cardSuit].label}): sin Nido en ese palo para Reclutar.`;
    }
  }
  return null;
}

export const EyrieMatBoard: React.FC<EyrieMatBoardProps> = ({
  view,
  mode,
  isOwnerTurn,
  isPlaybackBlocking,
  onHoverCard,
  onInspectLeaders,
}) => {
  const selectedCardIds = useGameStore((s) => s.selectedCardIds);
  const hoveredSetupOptionId = useGameStore((s) => s.hoveredSetupOptionId);
  const submitDecision = useGameStore((s) => s.submitDecision);

  const pendingAutoColRef = useRef<{ cardId: CardId; col: EyrieDecreeColumn } | null>(null);
  const eyrie = view.factions.eyrie;
  const pd = view.pendingDecision;
  const isLeaderPick =
    pd?.reason === 'SETUP_EYRIE_LEADER' || pd?.reason === 'EYRIE_TURMOIL_CHOOSE_LEADER';
  const previewLeaderId: EyrieLeaderId | null =
    isLeaderPick && hoveredSetupOptionId && hoveredSetupOptionId in EYRIE_LEADER_ART
      ? (hoveredSetupOptionId as EyrieLeaderId)
      : null;

  useEffect(() => {
    const pending = pendingAutoColRef.current;
    if (!pending) return;
    if (
      pd?.kind === 'CHOOSE_OPTION' &&
      pd.reason === 'EYRIE_DECREE_COLUMN' &&
      pd.context &&
      pd.context.cardId === pending.cardId
    ) {
      pendingAutoColRef.current = null;
      submitDecision({ kind: 'CHOOSE_OPTION', optionId: pending.col });
      return;
    }
    if (pd?.reason !== 'EYRIE_DECREE_CARD' && pd?.reason !== 'EYRIE_DECREE_COLUMN') {
      pendingAutoColRef.current = null;
    }
  }, [pd, submitDecision]);

  if (!eyrie) return null;

  const eyriePlayer = Object.values(view.players).find((p) => p.faction === 'EYRIE');
  const builtCount = 7 - eyrie.roostsRemaining;
  const activeCol = getActiveDecreeCol(view, isOwnerTurn);
  const isChooseColStep = !isPlaybackBlocking && isOwnerTurn && pd?.reason === 'EYRIE_DECREE_COLUMN';
  const isChooseCardWithSelection =
    !isPlaybackBlocking &&
    isOwnerTurn &&
    pd?.reason === 'EYRIE_DECREE_CARD' &&
    selectedCardIds.length === 1;
  const canClickColumn = isChooseColStep || isChooseCardWithSelection;

  const candidateCardId: CardId | null =
    pd?.kind === 'CHOOSE_OPTION' &&
    pd.reason === 'EYRIE_DECREE_COLUMN' &&
    pd.context &&
    typeof pd.context.cardId === 'string'
      ? pd.context.cardId
      : pd?.kind === 'CHOOSE_CARDS' &&
          pd.reason === 'EYRIE_DECREE_CARD' &&
          selectedCardIds.length === 1
        ? selectedCardIds[0]!
        : null;
  const turmoilWarning = getEyrieTurmoilWarning(view, candidateCardId);
  const currentEveningVp = builtCount > 0 ? EYRIE_ROOST_TRACK[builtCount - 1]!.vp : 0;

  const handleColClick = (col: EyrieDecreeColumn) => {
    if (!canClickColumn) return;
    audioManager.playSfx('uiClickPrimary');
    onHoverCard(null);
    if (isChooseColStep) {
      submitDecision({ kind: 'CHOOSE_OPTION', optionId: col });
      return;
    }
    if (isChooseCardWithSelection) {
      const cardId = selectedCardIds[0]!;
      pendingAutoColRef.current = { cardId, col };
      submitDecision({ kind: 'CHOOSE_CARDS', cardIds: [cardId] });
    }
  };

  if (mode === 'peek') {
    return (
      <div className="mat-peek-panoramic">
        <div className="mat-peek-brand">
          <FactionCrestImg faction="EYRIE" height={34} />
          <div className="mpb-text">
            <strong className="mat-gilt-title">EL NIDO DE ÁGUILAS</strong>
            <span>
              {eyriePlayer?.vp !== null && eyriePlayer ? `${eyriePlayer.vp} PV · ` : ''}
              Nidos {builtCount}/7 (+{currentEveningVp}/turno)
            </span>
          </div>
        </div>

        <div className="eyrie-peek-decree">
          {DECREE_COLUMNS.map(({ col }) => {
            const entries = eyrie.decree[col];
            const isActive = activeCol === col;
            return (
              <div
                key={col}
                className={`eyrie-peek-col ${isActive ? 'is-resolving' : ''}`}
                title={`${DECREE_COL_ES[col]} (${entries.length})`}
              >
                <span className="epc-title">{DECREE_COL_ES[col]}</span>
                <div className="epc-tabs">
                  {entries.length === 0 ? (
                    <span className="epc-empty">—</span>
                  ) : (
                    entries.map((entry) => {
                      const suit: Suit = entry.kind === 'VIZIER' ? 'BIRD' : getCardDef(entry.cardId).suit;
                      return (
                        <span
                          key={entry.entryId}
                          className="epc-tab"
                          style={{
                            background: SUIT_ES[suit].bg,
                            borderColor: SUIT_ES[suit].color,
                          }}
                        >
                          <SuitBadgeSvg suit={suit} size={11} />
                        </span>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {eyrie.currentLeader && (
          <button
            type="button"
            className="mat-peek-leader-pill"
            onClick={() => {
              audioManager.playSfx('uiClickSecondary');
              onInspectLeaders();
            }}
            title="Clic para ver todos los Líderes del Nido"
          >
            <img src={EYRIE_LEADER_ART[eyrie.currentLeader]} alt="" className="mpl-thumb" />
            <span>{LEADER_ES[eyrie.currentLeader]}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="panoramic-eyrie-grid">
      {/* Left: Faction Crest Banner + Warm Parchment Leader & Passives Plaque */}
      <div className="mat-left-column">
        <div className="mat-crest-banner">
          <FactionCrestImg faction="EYRIE" height={34} />
          <strong className="mat-gilt-title">EL NIDO DE ÁGUILAS</strong>
          {eyriePlayer && (
            <span className="mat-gilt-vp">
              {eyriePlayer.vp !== null ? `${eyriePlayer.vp} PV` : 'Coal.'}
            </span>
          )}
        </div>

        <div className="mat-parchment-plaque eyrie-leader-passives-plaque">
          <div className="elpp-leader-col">
            <span className="plaque-subhead">Carta de Líder</span>
            {eyrie.currentLeader || previewLeaderId ? (
              <button
                type="button"
                className={`eyrie-framed-leader-btn ${previewLeaderId ? 'is-preview' : ''}`}
                onClick={() => {
                  audioManager.playSfx('uiClickSecondary');
                  onInspectLeaders();
                }}
                onMouseEnter={(e) => {
                  const lid = previewLeaderId ?? eyrie.currentLeader;
                  if (!lid) return;
                  onHoverCard({
                    kind: 'LEADER',
                    leaderId: lid,
                    status: eyrie.currentLeader === lid ? 'ACTIVE' : 'AVAILABLE',
                    rect: rectFromEl(e.currentTarget),
                  });
                }}
                onMouseLeave={() => onHoverCard(null)}
                title="Clic para inspeccionar todos los Líderes del Nido"
              >
                {(() => {
                  const lid = previewLeaderId ?? eyrie.currentLeader!;
                  return (
                    <>
                      <img
                        src={EYRIE_LEADER_ART[lid]}
                        alt={LEADER_ES[lid]}
                        className="eflb-img"
                      />
                      {previewLeaderId && <span className="eflb-preview-tag">Vista previa</span>}
                      <div className="eflb-foot">
                        <strong>{LEADER_ES[lid]}</strong>
                        <span>{EYRIE_LEADER_CARD_COPY[lid].viziers}</span>
                      </div>
                    </>
                  );
                })()}
              </button>
            ) : (
              <div
                className="vb-char-empty-slot"
                title="Elegí un Líder inicial en la mesa o barra superior"
              >
                <FactionMeepleSvg faction="EYRIE" size={26} />
                <span>Elegí un líder arriba</span>
              </div>
            )}
          </div>

          <div className="elpp-passives-col">
            <span className="plaque-subhead">Habilidades Pasivas</span>
            <div
              className="passive-plaque-item"
              title="Señores del Bosque: En empates por gobernar un claro, gobernás vos automáticamente."
            >
              <img src={TOKEN_SPRITES.crown} width={22} height={22} className="sprite-img" alt="" />
              <div>
                <strong>Señores del Bosque</strong>
                <span>Gobernar en empates</span>
              </div>
            </div>
            <div
              className="passive-plaque-item"
              title="Desdén por el Comercio: Al fabricar objetos ganás máximo +1 PV (salvo con el Constructor)."
            >
              <img src={TOKEN_SPRITES.decree} width={22} height={22} className="sprite-img" alt="" />
              <div>
                <strong>Desdén Comercio</strong>
                <span>Máx. +1 PV al fabricar</span>
              </div>
            </div>
            <div className="passive-warrior-line">
              Guerreros en reserva: <strong>{eyrie.warriorSupply}/20</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Center: Ornate EL DECRETO + Parchment Roosts Track + Caos & Crafted Tray */}
      <div className="mat-center-column">
        {/* Ornate Title + 4 Decree Columns with Illustrated Mini Cards */}
        <div className="mat-ornate-title">
          <span className="mot-line" />
          <strong>EL DECRETO</strong>
          <span className="mot-line" />
        </div>

        <div className={`eyrie-decree-strip ${canClickColumn ? 'is-accepting' : ''}`}>
          {DECREE_COLUMNS.map(({ col, sub }) => {
            const entries = eyrie.decree[col];
            const isResolving = activeCol === col;
            const Tag = canClickColumn ? 'button' : 'div';
            return (
              <Tag
                key={col}
                {...(canClickColumn ? { type: 'button' as const, onClick: () => handleColClick(col) } : {})}
                className={`eyrie-luxury-col ${canClickColumn ? 'is-clickable' : ''} ${
                  isResolving ? 'is-resolving' : ''
                }`}
                title={
                  canClickColumn
                    ? `Asignar carta a ${DECREE_COL_ES[col]} (${sub})`
                    : `${DECREE_COL_ES[col]}: ${sub}`
                }
              >
                <div className="elc-head">
                  <span className="elc-title">
                    {canClickColumn ? `+ ${DECREE_COL_ES[col]}` : DECREE_COL_ES[col]}
                  </span>
                  <span className="elc-count">{entries.length}</span>
                </div>
                <div className="elc-cards-well">
                  {entries.length === 0 ? (
                    <span className="elc-empty">{sub}</span>
                  ) : (
                    entries.map((entry, idx) => {
                      const isVizier = entry.kind === 'VIZIER';
                      const suit: Suit = isVizier ? 'BIRD' : getCardDef(entry.cardId).suit;
                      const palette = CARD_HEADER_COLORS[suit];
                      const art = isVizier ? EYRIE_VIZIER_ART : getCardArtUrl(entry.cardId);
                      const label = isVizier ? 'Visir Leal' : cardNameEs(entry.cardId);
                      const isFront = idx === entries.length - 1;
                      return (
                        <div
                          key={entry.entryId}
                          className={`edc-mini-card ${isFront ? 'is-front' : 'is-tucked'} ${
                            isVizier ? 'is-vizier' : ''
                          }`}
                          style={{ borderColor: isVizier ? '#1d4ed8' : palette.border }}
                          onMouseEnter={(e) => {
                            const rect = rectFromEl(e.currentTarget);
                            onHoverCard(
                              isVizier
                                ? { kind: 'VIZIER', rect }
                                : { kind: 'DECK', cardId: entry.cardId, rect },
                            );
                          }}
                          onMouseLeave={() => onHoverCard(null)}
                        >
                          <div
                            className="emc-head"
                            style={{
                              background: isVizier ? '#1d4ed8' : palette.bg,
                              color: isVizier ? '#ffffff' : palette.text,
                            }}
                          >
                            <SuitBadgeSvg suit={suit} size={11} />
                            <span className="emc-title">{label}</span>
                          </div>
                          {isFront && (
                            <div className="emc-art">
                              <img src={art} alt="" draggable={false} />
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </Tag>
            );
          })}
        </div>

        {/* Middle: Parchment Plaque for 7-Slot Roosts Track */}
        <div className="mat-parchment-plaque eyrie-roosts-plaque">
          <div className="erp-title-row">
            <span className="mct-line" />
            <span className="erp-title">Nidos ({builtCount}/7)</span>
            <span className="mct-line" />
          </div>
          <div className="ert-slots">
            {EYRIE_ROOST_TRACK.map((slot, idx) => {
              const isBuilt = idx < builtCount;
              const isBest = isBuilt && idx === builtCount - 1;
              return (
                <div
                  key={slot.roostsOnMap}
                  className={`ert-slot ${isBuilt ? 'is-revealed' : 'has-piece'} ${
                    isBest ? 'is-evening-best' : ''
                  }`}
                  title={
                    isBuilt
                      ? `Nido #${slot.roostsOnMap} construido: +${slot.vp} PV al Atardecer${
                          slot.drawBonus > 0 ? ', +1 carta extra' : ''
                        }`
                      : `Nido #${slot.roostsOnMap} en reserva (tapa +${slot.vp} PV)`
                  }
                >
                  <div className="ert-piece-zone">
                    {!isBuilt ? (
                      <img
                        src={BUILDING_SPRITE.EYRIE_ROOST}
                        alt="Nido en reserva"
                        className="sprite-img ert-piece-overlay"
                        draggable={false}
                      />
                    ) : (
                      <span className="mq-built-check">★</span>
                    )}
                  </div>
                  <div className="ert-values-bar">
                    <strong>+{slot.vp}</strong>
                    {slot.drawBonus > 0 && (
                      <span className="ert-draw">
                        +1
                        <DeckIconSvg size={8} />
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Split Row: Dark Caos (Turmoil) Card + Parchment Crafted Tray */}
        <div className="eyrie-bottom-pair">
          <div
            className={`eyrie-chaos-card ${turmoilWarning ? 'is-turmoil-warning' : ''}`}
            title={
              turmoilWarning ??
              'Si no podés cumplir el Decreto: 1º Humilla (-1 PV/Pájaro) · 2º Purga · 3º Depón Líder · 4º Descansa.'
            }
          >
            <div className="ecc-head">
              <strong>Caos (Turmoil)</strong>
              {turmoilWarning && <span className="etb-alert-dot">¡Riesgo!</span>}
            </div>
            <div className="ecc-body">
              {turmoilWarning ? (
                <span className="ecc-warn-text">{turmoilWarning}</span>
              ) : (
                <div className="ecc-steps">
                  <span>1º Humilla</span>
                  <span>2º Purga</span>
                  <span>3º Depón</span>
                  <span>4º Descansa</span>
                </div>
              )}
            </div>
          </div>

          <MatCraftedTray view={view} faction="EYRIE" onHoverCard={onHoverCard} />
        </div>
      </div>
    </div>
  );
};
