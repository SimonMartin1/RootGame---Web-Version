import React, { useState } from 'react';
import { motion } from 'motion/react';
import { getCardDef } from '@root/engine';
import { useGameStore } from '../store.js';
import {
  CARD_KIND_ES,
  cardNameEs,
  FACTION_ES,
  ITEM_ES,
  SUIT_ES,
} from '../ui/i18n.js';
import {
  CardArtSvg,
  DeckIconSvg,
  EyeIconSvg,
  ItemIconSvg,
  SuitBadgeSvg,
} from '../ui/icons.js';
import { audioManager } from '../ui/audio.js';

export const CraftedItemsPill: React.FC = () => {
  const view = useGameStore((s) => s.view);
  if (!view) return null;

  const viewerPlayer = view.viewerId ? view.players[view.viewerId] : null;
  const craftedCards = viewerPlayer?.craftedCards ?? [];
  const craftedItems = viewerPlayer?.craftedItems ?? [];
  if (craftedCards.length === 0 && craftedItems.length === 0) return null;

  return (
    <div className="floating-crafted-pill" title="Tus cartas persistentes y objetos fabricados">
      <div className="dock-sublabel">
        {viewerPlayer ? `En juego (${FACTION_ES[viewerPlayer.faction].short})` : 'Mesa'}
      </div>
      <div className="dock-crafted-slots">
        {craftedCards.map((cId) => {
          const def = getCardDef(cId);
          const sm = SUIT_ES[def.suit];
          return (
            <div
              key={cId}
              className="crafted-mini-card"
              style={{ borderColor: sm.color, background: sm.bg }}
              title={`${cardNameEs(cId)} (Efecto persistente)`}
            >
              <SuitBadgeSvg suit={def.suit} size={13} />
              <span>{cardNameEs(cId)}</span>
            </div>
          );
        })}
        {craftedItems.map((iId) => {
          const t = view.zones.items[iId]?.type;
          return (
            <div key={iId} className="crafted-mini-item" title={t ? ITEM_ES[t] : iId}>
              {t && <ItemIconSvg type={t} size={16} />}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const BottomHandDock: React.FC = () => {
  const view = useGameStore((s) => s.view);
  const selectedCardIds = useGameStore((s) => s.selectedCardIds);
  const handPinnedOpen = useGameStore((s) => s.handPinnedOpen);
  const toggleHandPinned = useGameStore((s) => s.toggleHandPinned);
  const toggleSelectedCard = useGameStore((s) => s.toggleSelectedCard);
  const submitDecision = useGameStore((s) => s.submitDecision);

  const [hoveredHand, setHoveredHand] = useState(false);

  if (!view) return null;

  const pd = view.pendingDecision;
  const viewerPlayer = view.viewerId ? view.players[view.viewerId] : null;
  const hand = viewerPlayer?.hand ?? [];

  const craftableIds = new Set<string>();
  if (pd?.kind === 'CHOOSE_OPTION') {
    for (const opt of pd.options) {
      if (opt.id.startsWith('CRAFT:')) craftableIds.add(opt.id.slice(6));
    }
  }

  const selectablePoolSet = new Set<string>();
  const extraPoolCards: string[] = [];
  if (pd?.kind === 'CHOOSE_CARDS') {
    for (const cId of pd.pool) {
      selectablePoolSet.add(cId);
      if (!hand.includes(cId) && !extraPoolCards.includes(cId)) {
        extraPoolCards.push(cId);
      }
    }
  }

  const displayedCards = [...hand, ...extraPoolCards];
  const needsCardInteraction =
    pd?.kind === 'CHOOSE_CARDS' || craftableIds.size > 0 || selectedCardIds.length > 0;
  const isRaised = handPinnedOpen || hoveredHand || needsCardInteraction;

  // Dynamic overlap so even 8+ cards fan cleanly without clipping or horizontal scrollbar
  const overlapPx =
    displayedCards.length <= 4
      ? 6
      : displayedCards.length <= 6
        ? -14
        : displayedCards.length <= 8
          ? -24
          : -34;

  return (
    <div
      className="peek-hand-anchor"
      onMouseEnter={() => setHoveredHand(true)}
      onMouseLeave={() => setHoveredHand(false)}
    >
      <button
        type="button"
        className={`hand-peek-tab ${isRaised ? 'is-open' : ''}`}
        onClick={toggleHandPinned}
        title="Alternar mano de cartas (atajo M)"
      >
        <DeckIconSvg size={13} />
        <span>
          {viewerPlayer ? `Mano (${displayedCards.length})` : 'Espectador'}
        </span>
        <span className="muted-note" style={{ fontSize: '0.68rem' }}>
          {handPinnedOpen ? '▾' : '▴'}
        </span>
      </button>

      {!viewerPlayer && extraPoolCards.length === 0 ? (
        <div className="spectator-peek-pill">
          <EyeIconSvg size={14} />
          <span>Modo Espectador — Manos ocultas</span>
        </div>
      ) : displayedCards.length === 0 ? (
        <div className="spectator-peek-pill">Sin cartas en mano</div>
      ) : (
        <motion.div
          className="peek-hand-fan"
          initial={false}
          animate={{ marginBottom: isRaised ? 0 : -52 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        >
          {displayedCards.map((cId, idx) => {
            const def = getCardDef(cId);
            const sm = SUIT_ES[def.suit];
            const isExtraPool = extraPoolCards.includes(cId);
            const isCraftable = craftableIds.has(cId);
            const isSelectable = selectablePoolSet.has(cId);
            const isSelected = selectedCardIds.includes(cId);
            const mid = (displayedCards.length - 1) / 2;
            const angle = (idx - mid) * 2.5;
            const archLift = Math.abs(idx - mid) * 2.4;

            return (
              <motion.button
                key={`${cId}-${idx}`}
                type="button"
                className={`hand-card ${isCraftable ? 'is-craftable' : ''} ${
                  isSelectable ? 'is-selectable' : ''
                } ${isSelected ? 'is-selected' : ''} ${isExtraPool ? 'is-pool-extra' : ''}`}
                style={{
                  marginLeft: idx === 0 ? 0 : `${overlapPx}px`,
                  zIndex: isSelected ? 40 : idx + 2,
                }}
                initial={{ opacity: 0, y: 24, rotate: angle }}
                animate={
                  isSelected
                    ? { opacity: 1, y: -20, rotate: 0, scale: 1.08 }
                    : { opacity: 1, y: archLift, rotate: angle, scale: 1 }
                }
                whileHover={{
                  y: -16,
                  rotate: 0,
                  scale: 1.1,
                  zIndex: 55,
                  transition: { duration: 0.14 },
                }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                onClick={() => {
                  if (isCraftable) {
                    submitDecision({ kind: 'CHOOSE_OPTION', optionId: `CRAFT:${cId}` });
                    return;
                  }
                  if (isSelectable && pd?.kind === 'CHOOSE_CARDS') {
                    audioManager.playSfx('cardFlip');
                    toggleSelectedCard(cId, pd.max);
                  }
                }}
                title={`${cardNameEs(cId)} — ${sm.label} (${CARD_KIND_ES[def.kind] ?? def.kind})${
                  isCraftable
                    ? ' — Clic para fabricar'
                    : isSelectable
                      ? ' — Clic para seleccionar'
                      : ''
                }`}
              >
                <div className="hc-top" style={{ background: sm.color }}>
                  <SuitBadgeSvg suit={def.suit} size={14} />
                  <span>{sm.label}</span>
                </div>
                <div className="hc-body">
                  <CardArtSvg kind={def.kind} suit={def.suit} itemType={def.itemType} />
                  <strong className="hc-title">{cardNameEs(cId)}</strong>
                  <span className="hc-kind">
                    {isExtraPool ? 'Disponible' : CARD_KIND_ES[def.kind] ?? def.kind}
                  </span>
                </div>
                <div className="hc-foot">
                  {def.craftCost.length > 0 ? (
                    <span className="hc-cost-pips">
                      {def.craftCost.map((s, i) =>
                        s === 'ANY' ? (
                          <span key={i} className="any-pip">?</span>
                        ) : (
                          <SuitBadgeSvg key={i} suit={s} size={12} />
                        ),
                      )}
                    </span>
                  ) : (
                    <span>Sin costo</span>
                  )}
                  {def.vp ? <span className="hc-vp">+{def.vp} PV</span> : null}
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      )}
    </div>
  );
};
