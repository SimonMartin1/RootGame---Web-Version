import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { getCardDef } from '@root/engine';
import { useGameStore } from '../store.js';
import { audioManager } from '../ui/audio.js';
import { computeHandCardEligibility } from '../ui/cardEligibility.js';
import {
  CARD_KIND_ES,
  cardNameEs,
  FACTION_ES,
  ITEM_ES,
  SUIT_ES,
} from '../ui/i18n.js';
import {
  DeckIconSvg,
  EyeIconSvg,
  ItemIconSvg,
  SuitBadgeSvg,
} from '../ui/icons.js';
import { hasBlockingBeat } from '../ui/playback.js';
import { RootCard } from './RootCard.js';

export const CraftedItemsPill: React.FC = () => {
  const view = useGameStore((s) => s.view);
  if (!view) return null;

  const viewerPlayer = view.viewerId ? view.players[view.viewerId] : null;
  const craftedCards = viewerPlayer?.craftedCards ?? [];
  const craftedItems = viewerPlayer?.craftedItems ?? [];
  if (craftedCards.length === 0 && craftedItems.length === 0) return null;

  return (
    <div className="dock-crafted-strip" title="Tus cartas persistentes y objetos fabricados">
      <span className="dock-sublabel">
        {viewerPlayer ? `En juego (${FACTION_ES[viewerPlayer.faction].short})` : 'Mesa'}:
      </span>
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
              <SuitBadgeSvg suit={def.suit} size={12} />
              <span>{cardNameEs(cId)}</span>
            </div>
          );
        })}
        {craftedItems.map((iId) => {
          const t = view.zones.items[iId]?.type;
          return (
            <div key={iId} className="crafted-mini-item" title={t ? ITEM_ES[t] : iId}>
              {t && <ItemIconSvg type={t} size={15} />}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const BottomHandDock: React.FC<{ inMat?: boolean }> = ({ inMat = false }) => {
  const view = useGameStore((s) => s.view);
  const selectedCardIds = useGameStore((s) => s.selectedCardIds);
  const handPinnedOpen = useGameStore((s) => s.handPinnedOpen);
  const activeBeat = useGameStore((s) => s.activeBeat);
  const playbackQueue = useGameStore((s) => s.playbackQueue);
  const toggleHandPinned = useGameStore((s) => s.toggleHandPinned);
  const toggleSelectedCard = useGameStore((s) => s.toggleSelectedCard);
  const submitDecision = useGameStore((s) => s.submitDecision);

  const isBlockedByAnimation = hasBlockingBeat(activeBeat, playbackQueue);

  const [hoveredHand, setHoveredHand] = useState(false);
  const [inspectedCard, setInspectedCard] = useState<{
    cardId: string;
    leftPx: number;
    bottomPx: number;
    topPx: number | null;
  } | null>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const inspectedElRef = useRef<HTMLElement | null>(null);

  const computeInspectPos = useCallback((el: HTMLElement | null) => {
    const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const winH = typeof window !== 'undefined' ? window.innerHeight : 800;
    const rawCenter = el
      ? el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2
      : winW - 220;
    const clampedLeft = Math.max(150, Math.min(winW - 150, rawCenter));

    const bottomRowEl =
      (anchorRef.current?.closest('.tabletop-unified-mat') as HTMLElement | null) ??
      (anchorRef.current?.closest('.tabletop-bottom-dock') as HTMLElement | null);
    const bottomRect = bottomRowEl?.getBoundingClientRect() ?? null;
    const bottomPx = bottomRect ? Math.ceil(winH - bottomRect.top) + 18 : 290;

    return { leftPx: clampedLeft, bottomPx, topPx: null };
  }, []);

  const viewCardsKey = view?.meta.seq ?? 0;
  useEffect(() => {
    setInspectedCard(null);
    inspectedElRef.current = null;
  }, [viewCardsKey]);

  useEffect(() => {
    if (isBlockedByAnimation) {
      setInspectedCard(null);
      inspectedElRef.current = null;
    }
  }, [isBlockedByAnimation]);

  const inspectedCardId = inspectedCard?.cardId ?? null;
  const pdReason = view?.pendingDecision?.reason ?? null;

  useEffect(() => {
    if (!inspectedCardId) return;
    const syncPosition = () => {
      const pos = computeInspectPos(inspectedElRef.current);
      setInspectedCard((cur) => {
        if (!cur) return null;
        if (
          cur.leftPx === pos.leftPx &&
          cur.bottomPx === pos.bottomPx &&
          cur.topPx === pos.topPx
        ) {
          return cur;
        }
        return { ...cur, ...pos };
      });
    };

    const onPointerDown = (e: PointerEvent) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target as Node)) {
        setInspectedCard(null);
        inspectedElRef.current = null;
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectedCard(null);
        inspectedElRef.current = null;
      }
    };
    window.addEventListener('resize', syncPosition);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', syncPosition);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [inspectedCardId, pdReason, computeInspectPos]);

  if (!view) return null;

  const pd = view.pendingDecision;
  const viewerPlayer = view.viewerId ? view.players[view.viewerId] : null;
  const hand = viewerPlayer?.hand ?? [];

  const eligibility = computeHandCardEligibility(view);
  const craftableIds = new Set<string>();
  for (const [cId, optId] of eligibility.directOptionByCardId.entries()) {
    if (optId.startsWith('CRAFT:')) {
      craftableIds.add(cId);
    }
  }

  const extraPoolCards: string[] = [];
  if (pd?.kind === 'CHOOSE_CARDS') {
    for (const cId of pd.pool) {
      if (!hand.includes(cId) && !extraPoolCards.includes(cId)) {
        extraPoolCards.push(cId);
      }
    }
  }

  const displayedCards = [...hand, ...extraPoolCards];
  const needsCardInteraction = eligibility.isCardDecision || selectedCardIds.length > 0;
  const isRaised =
    !isBlockedByAnimation &&
    (handPinnedOpen || hoveredHand || needsCardInteraction || inspectedCard !== null);

  // Dynamic overlap for compact cards inside right-side HandFan
  const overlapPx =
    displayedCards.length <= 3
      ? 6
      : displayedCards.length <= 5
        ? -24
        : displayedCards.length <= 7
          ? -44
          : -58;

  return (
    <div
      ref={anchorRef}
      className={`hand-fan-dock ${isRaised ? 'is-raised' : ''}`}
      onMouseEnter={() => setHoveredHand(true)}
      onMouseLeave={() => setHoveredHand(false)}
    >
      <AnimatePresence>
        {inspectedCard && (
          <div
            className="hand-inspect-float"
            style={
              inspectedCard.topPx !== null
                ? { left: inspectedCard.leftPx, top: inspectedCard.topPx, bottom: 'auto' }
                : { left: inspectedCard.leftPx, bottom: inspectedCard.bottomPx }
            }
          >
            <motion.div
              key={`inspect-${inspectedCard.cardId}`}
              className="hand-inspect-card-wrap"
              initial={{ opacity: 0, y: 18, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            >
              <RootCard
                cardId={inspectedCard.cardId}
                variant="expanded"
                canCraft={craftableIds.has(inspectedCard.cardId)}
                className="rc-inspect-shadow"
              />
              <div className="hand-inspect-actions">
                {eligibility.directOptionByCardId.has(inspectedCard.cardId) && (
                  <button
                    type="button"
                    className="parchment-primary-btn"
                    onClick={() => {
                      audioManager.playSfx('uiClickPrimary');
                      const optId = eligibility.directOptionByCardId.get(inspectedCard.cardId)!;
                      setInspectedCard(null);
                      inspectedElRef.current = null;
                      submitDecision({ kind: 'CHOOSE_OPTION', optionId: optId });
                    }}
                  >
                    {craftableIds.has(inspectedCard.cardId) ? 'Fabricar' : 'Usar carta'}
                  </button>
                )}
                <button
                  type="button"
                  className="mini-parchment-btn"
                  onClick={() => {
                    audioManager.playSfx('uiClickSecondary');
                    setInspectedCard(null);
                    inspectedElRef.current = null;
                  }}
                >
                  Cerrar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {!inMat && (
        <div className="hand-dock-top-bar">
          <CraftedItemsPill />
        </div>
      )}

      {!viewerPlayer && extraPoolCards.length === 0 ? (
        <div className="spectator-peek-pill">
          <EyeIconSvg size={14} />
          <span>Modo Espectador</span>
        </div>
      ) : displayedCards.length === 0 ? (
        <div className="spectator-peek-pill">Sin cartas en mano</div>
      ) : (
        <motion.div
          className="hand-fan-cards"
          initial={false}
          animate={{ y: isRaised ? 0 : 8 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        >
          <AnimatePresence mode="popLayout">
            {displayedCards.map((cId, idx) => {
              const def = getCardDef(cId);
              const sm = SUIT_ES[def.suit];
              const isExtraPool = extraPoolCards.includes(cId);
              const isCraftable = craftableIds.has(cId);
              const isEligible =
                !isBlockedByAnimation &&
                eligibility.isCardDecision &&
                eligibility.eligibleIds.has(cId);
              const isIneligible =
                !isBlockedByAnimation &&
                eligibility.isCardDecision &&
                !eligibility.eligibleIds.has(cId);
              const isSelected = selectedCardIds.includes(cId);

              const mid = (displayedCards.length - 1) / 2;
              const angle = (idx - mid) * 2.2;
              const archLift = Math.abs(idx - mid) * 2.2;
              const transformOrigin =
                idx >= displayedCards.length - 2
                  ? 'bottom right'
                  : idx === 0
                    ? 'bottom left'
                    : 'bottom center';

              return (
                <motion.button
                  key={cId}
                  layout
                  type="button"
                  aria-disabled={isIneligible}
                  className={`hand-card-slot ${isSelected ? 'is-selected' : ''} ${
                    isEligible ? 'is-eligible' : ''
                  } ${isIneligible ? 'is-ineligible' : ''}`}
                  style={{
                    marginLeft: idx === 0 ? 0 : `${overlapPx}px`,
                    zIndex: isSelected ? 40 : idx + 2,
                    transformOrigin,
                  }}
                  initial={{ opacity: 0, x: 80, y: 24, scale: 0.78, rotate: 8 }}
                  animate={
                    isSelected
                      ? { opacity: 1, x: 0, y: -16, rotate: 0, scale: 1.05 }
                      : { opacity: 1, x: 0, y: archLift, rotate: angle, scale: 1 }
                  }
                  exit={{ opacity: 0, y: -56, scale: 0.78, rotate: -6 }}
                  whileHover={{
                    y: -52,
                    rotate: 0,
                    scale: 1.45,
                    zIndex: 60,
                    transition: { duration: 0.14 },
                  }}
                  transition={{ type: 'spring', stiffness: 340, damping: 28 }}
                  onClick={(e) => {
                    if (isBlockedByAnimation || isIneligible) return;

                    const directOpt = eligibility.directOptionByCardId.get(cId);
                    if (directOpt) {
                      audioManager.playSfx('uiClickPrimary');
                      setInspectedCard(null);
                      inspectedElRef.current = null;
                      submitDecision({ kind: 'CHOOSE_OPTION', optionId: directOpt });
                      return;
                    }

                    const pos = computeInspectPos(e.currentTarget);
                    if (isEligible && pd?.kind === 'CHOOSE_CARDS') {
                      audioManager.playSfx('cardFlip');
                      toggleSelectedCard(cId, pd.max);
                      return;
                    }

                    setInspectedCard((cur) => {
                      if (cur?.cardId === cId) {
                        inspectedElRef.current = null;
                        return null;
                      }
                      inspectedElRef.current = e.currentTarget;
                      audioManager.playSfx('cardFlip');
                      return { cardId: cId, ...pos };
                    });
                  }}
                  title={`${cardNameEs(cId)} — ${sm.label} (${CARD_KIND_ES[def.kind] ?? def.kind})${
                    isIneligible
                      ? ' — No elegible para esta decisión (pasá el mouse para leer)'
                      : isCraftable
                        ? ' — Clic para fabricar ahora'
                        : isEligible
                          ? ' — Clic para usar / seleccionar'
                          : ' — Clic para fijar detalle'
                  }`}
                >
                  <RootCard
                    cardId={cId}
                    variant="compact"
                    layoutId={`card-${cId}`}
                    canCraft={isCraftable}
                    isSelectable={isEligible}
                    isSelected={isSelected}
                    isDisabled={isIneligible}
                    isExtraPool={isExtraPool}
                  />
                </motion.button>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}

      <button
        type="button"
        className={`hand-footer-label ${isRaised ? 'is-open' : ''}`}
        onClick={() => {
          if (isBlockedByAnimation) return;
          audioManager.playSfx('uiClickSecondary');
          toggleHandPinned();
        }}
        title="Alternar altura de mano (atajo M)"
      >
        <DeckIconSvg size={13} />
        <span>{viewerPlayer ? `Mano (${displayedCards.length})` : 'Espectador'}</span>
        {eligibility.isCardDecision && !isBlockedByAnimation && (
          <span className="hand-filter-badge">{eligibility.eligibleIds.size} vál.</span>
        )}
      </button>
    </div>
  );
};
