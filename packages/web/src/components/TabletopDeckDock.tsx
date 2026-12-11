import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { getCardDef } from '@root/engine';
import { useGameStore } from '../store.js';
import { audioManager } from '../ui/audio.js';
import { CARD_BACK_URL, CARD_HEADER_COLORS, getCardArtUrl } from '../ui/cardMeta.js';
import { cardNameEs } from '../ui/i18n.js';
import { CrownIconSvg, DeckIconSvg, DiscardIconSvg, SuitBadgeSvg } from '../ui/icons.js';

export const TabletopDeckDock: React.FC = () => {
  const view = useGameStore((s) => s.view);
  const layoutMode = useGameStore((s) => s.layoutMode);
  const setShowDiscardModal = useGameStore((s) => s.setShowDiscardModal);

  const [backImgFailed, setBackImgFailed] = useState(false);
  const [topImgFailed, setTopImgFailed] = useState(false);

  const drawCount = view?.zones.drawPileCount ?? 0;
  const discardPile = view?.zones.discardPile ?? [];
  const topDiscardId = discardPile.length > 0 ? discardPile[discardPile.length - 1]! : null;

  useEffect(() => {
    setTopImgFailed(false);
  }, [topDiscardId]);

  if (!view || layoutMode === 'FOCUS') return null;

  const topDef = topDiscardId ? getCardDef(topDiscardId) : null;
  const topPalette = topDef ? CARD_HEADER_COLORS[topDef.suit] : null;
  const domCount = view.zones.availableDominance.length;

  return (
    <div className="tabletop-deck-dock" aria-label="Mazos de robo y descarte">
      {/* Physical Draw Pile Stack */}
      <motion.div
        className="tdd-pile tdd-draw-pile"
        key={`draw-${drawCount}`}
        initial={{ scale: 1.05 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
        title={`Mazo de robo: ${drawCount} cartas restantes`}
      >
        <div className="tdd-stack-frame is-draw">
          {drawCount > 2 && <span className="tdd-depth-layer is-2" />}
          {drawCount > 0 && <span className="tdd-depth-layer is-1" />}
          {drawCount > 0 ? (
            !backImgFailed ? (
              <img
                src={CARD_BACK_URL}
                alt="Mazo de robo"
                className="tdd-card-img"
                draggable={false}
                onError={() => setBackImgFailed(true)}
              />
            ) : (
              <div className="tdd-back-fallback">
                <DeckIconSvg size={22} />
                <span>ROOT</span>
              </div>
            )
          ) : (
            <div className="tdd-empty-slot">Vacío</div>
          )}
          <span className="tdd-count-pill">{drawCount}</span>
        </div>
        <span className="tdd-label">Mazo</span>
      </motion.div>

      {/* Physical Discard Pile (Top card face-up + Click to inspect all) */}
      <button
        type="button"
        className="tdd-pile tdd-discard-btn"
        onClick={() => {
          audioManager.playSfx('uiClickSecondary');
          setShowDiscardModal(true);
        }}
        title={`Abrir Pila de Descarte (${discardPile.length} cartas)${
          domCount > 0 ? ` · ${domCount} Dominación(es) disponible(s)` : ''
        }`}
      >
        <div className="tdd-stack-frame is-discard">
          <AnimatePresence mode="popLayout">
            {topDiscardId && topDef && topPalette ? (
              <motion.div
                key={`${topDiscardId}-${discardPile.length}`}
                className="tdd-top-discard"
                initial={{ opacity: 0, y: -18, scale: 1.12, rotate: -5 }}
                animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 340, damping: 24 }}
              >
                <div
                  className="tdd-mini-head"
                  style={{ background: topPalette.bg, color: topPalette.text }}
                >
                  <SuitBadgeSvg suit={topDef.suit} size={11} />
                  <span>{cardNameEs(topDiscardId)}</span>
                </div>
                <div className="tdd-mini-art">
                  {!topImgFailed ? (
                    <img
                      src={getCardArtUrl(topDiscardId)}
                      alt={cardNameEs(topDiscardId)}
                      className="tdd-card-img"
                      draggable={false}
                      onError={() => setTopImgFailed(true)}
                    />
                  ) : (
                    <SuitBadgeSvg suit={topDef.suit} size={24} />
                  )}
                </div>
              </motion.div>
            ) : (
              <div className="tdd-empty-slot">
                <DiscardIconSvg size={18} />
              </div>
            )}
          </AnimatePresence>
          <span className="tdd-count-pill">{discardPile.length}</span>
          {domCount > 0 && (
            <span className="tdd-dom-pill" title={`${domCount} Dominación(es) disponible(s)`}>
              <CrownIconSvg size={11} color="#78350f" />
              <span>{domCount}</span>
            </span>
          )}
        </div>
        <span className="tdd-label">Descarte</span>
      </button>
    </div>
  );
};
