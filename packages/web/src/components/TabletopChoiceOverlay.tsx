import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  VAGABOND_CHARACTERS,
  type EyrieLeaderId,
  type VagabondCharacterId,
} from '@root/engine';
import { useGameStore } from '../store.js';
import { audioManager } from '../ui/audio.js';
import {
  EYRIE_LEADER_ART,
  EYRIE_LEADER_CARD_COPY,
  VAGABOND_CHAR_ART,
  VAGABOND_CHAR_CARD_COPY,
} from '../ui/factionCards.js';
import { CHARACTER_ES, FACTION_ES, ITEM_ES, LEADER_ES, pluralEs } from '../ui/i18n.js';
import { FactionCrestImg, FactionMeepleSvg, ItemIconSvg } from '../ui/icons.js';
import { hasBlockingBeat } from '../ui/playback.js';
import { RootCard } from './RootCard.js';

export const TabletopChoiceOverlay: React.FC = () => {
  const view = useGameStore((s) => s.view);
  const activeBeat = useGameStore((s) => s.activeBeat);
  const playbackQueue = useGameStore((s) => s.playbackQueue);
  const hoveredSetupOptionId = useGameStore((s) => s.hoveredSetupOptionId);
  const revealedHandOverlay = useGameStore((s) => s.revealedHandOverlay);
  const setHoveredSetupOptionId = useGameStore((s) => s.setHoveredSetupOptionId);
  const submitDecision = useGameStore((s) => s.submitDecision);
  const dismissRevealedHandOverlay = useGameStore((s) => s.dismissRevealedHandOverlay);

  const isBlocked = hasBlockingBeat(activeBeat, playbackQueue);
  const pd = view?.pendingDecision ?? null;

  const isCharPick = pd?.kind === 'CHOOSE_OPTION' && pd.reason === 'SETUP_VAGABOND_CHARACTER';
  const isLeaderPick =
    pd?.kind === 'CHOOSE_OPTION' &&
    (pd.reason === 'SETUP_EYRIE_LEADER' || pd.reason === 'EYRIE_TURMOIL_CHOOSE_LEADER');

  const isSetupPickVisible = Boolean(view && !view.winner && !isBlocked && (isCharPick || isLeaderPick));
  const isRevealedHandVisible = Boolean(
    view && !view.winner && !isBlocked && !isSetupPickVisible && revealedHandOverlay,
  );

  useEffect(() => {
    if (!isRevealedHandVisible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        audioManager.playSfx('uiClickSecondary');
        dismissRevealedHandOverlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isRevealedHandVisible, dismissRevealedHandOverlay]);

  const chooseCard = (optId: string) => {
    audioManager.playSfx('cardFlip');
    audioManager.playSfx('uiClickPrimary');
    setHoveredSetupOptionId(null);
    submitDecision({ kind: 'CHOOSE_OPTION', optionId: optId });
  };

  const handleDismissReveal = () => {
    audioManager.playSfx('uiClickSecondary');
    dismissRevealedHandOverlay();
  };

  return (
    <AnimatePresence>
      {isSetupPickVisible && pd?.kind === 'CHOOSE_OPTION' && (
        <motion.div
          key={pd.reason}
          className="tabletop-choice-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.div
            className="tco-tray"
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="tco-head">
              <strong>
                {isCharPick
                  ? 'Elegí tu Personaje del Vagabundo'
                  : 'Elegí el Líder del Nido de Águilas'}
              </strong>
              <span>
                {isCharPick
                  ? 'Pasá el cursor para previsualizar sus objetos iniciales en tu tablero o hacé clic para elegir'
                  : 'Hacé clic sobre la carta del Líder que encabezará la dinastía'}
              </span>
            </div>

            <div className="tco-cards-row">
              {pd.options.map((opt) => {
                const isHovered = hoveredSetupOptionId === opt.id;

                if (isCharPick) {
                  const cid = opt.id as VagabondCharacterId;
                  const copy = VAGABOND_CHAR_CARD_COPY[cid];
                  const def = VAGABOND_CHARACTERS[cid];
                  return (
                    <motion.button
                      key={opt.id}
                      type="button"
                      className={`root-card faction-card is-faction-vagabond tco-choice-card ${
                        isHovered ? 'is-hovered' : ''
                      }`}
                      animate={{
                        y: isHovered ? -8 : 0,
                        scale: isHovered ? 1.05 : 1,
                      }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      onMouseEnter={() => setHoveredSetupOptionId(opt.id)}
                      onMouseLeave={() => setHoveredSetupOptionId(null)}
                      onFocus={() => setHoveredSetupOptionId(opt.id)}
                      onBlur={() => setHoveredSetupOptionId(null)}
                      onClick={() => chooseCard(opt.id)}
                    >
                      <div
                        className="rc-head"
                        style={{
                          background: '#374151',
                          color: '#fef3c7',
                          borderBottomColor: '#1f2937',
                        }}
                      >
                        <span className="rc-suit-pill">
                          <FactionMeepleSvg faction="VAGABOND" size={16} />
                        </span>
                        <span className="rc-title">{CHARACTER_ES[cid]}</span>
                      </div>

                      <div className="rc-art-window tco-art-window">
                        <img
                          src={VAGABOND_CHAR_ART[cid]}
                          alt={CHARACTER_ES[cid]}
                          className="rc-art-img"
                          draggable={false}
                        />
                      </div>

                      <div className="tco-starting-row">
                        <span className="tco-sub-label">Objetos iniciales</span>
                        <div className="tco-items-icons">
                          {def.startingItems.map((it, idx) => (
                            <span key={`${it}-${idx}`} className="tco-item-pip" title={ITEM_ES[it]}>
                              <ItemIconSvg type={it} size={16} />
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="rc-rules-box tco-rules-box">
                        <div className="tco-special-head">
                          <ItemIconSvg type="TORCH" size={14} />
                          <strong>{copy.specialName}</strong>
                        </div>
                        <p>{copy.rule}</p>
                      </div>
                    </motion.button>
                  );
                }

                const lid = opt.id as EyrieLeaderId;
                const lCopy = EYRIE_LEADER_CARD_COPY[lid];
                return (
                  <motion.button
                    key={opt.id}
                    type="button"
                    className={`root-card faction-card is-faction-eyrie tco-choice-card ${
                      isHovered ? 'is-hovered' : ''
                    }`}
                    animate={{
                      y: isHovered ? -8 : 0,
                      scale: isHovered ? 1.05 : 1,
                    }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    onMouseEnter={() => setHoveredSetupOptionId(opt.id)}
                    onMouseLeave={() => setHoveredSetupOptionId(null)}
                    onFocus={() => setHoveredSetupOptionId(opt.id)}
                    onBlur={() => setHoveredSetupOptionId(null)}
                    onClick={() => chooseCard(opt.id)}
                  >
                    <div
                      className="rc-head"
                      style={{
                        background: '#1e3a8a',
                        color: '#ffffff',
                        borderBottomColor: '#172554',
                      }}
                    >
                      <span className="rc-suit-pill">
                        <FactionMeepleSvg faction="EYRIE" size={16} />
                      </span>
                      <span className="rc-title">{LEADER_ES[lid]}</span>
                    </div>

                    <div className="rc-art-window tco-art-window">
                      <img
                        src={EYRIE_LEADER_ART[lid]}
                        alt={LEADER_ES[lid]}
                        className="rc-art-img"
                        draggable={false}
                      />
                    </div>

                    <div className="tco-starting-row">
                      <span className="tco-sub-label">Visires: {lCopy.viziers}</span>
                    </div>

                    <div className="rc-rules-box tco-rules-box">
                      <p>{lCopy.rule}</p>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}

      {isRevealedHandVisible && revealedHandOverlay && (
        <motion.div
          key={revealedHandOverlay.id}
          className="tabletop-choice-overlay is-revealed-hand"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={handleDismissReveal}
        >
          <motion.div
            className="tco-tray is-revealed-tray"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="tco-head">
              <div className="tco-head-title-row">
                <FactionCrestImg faction={revealedHandOverlay.ownerFaction} height={28} />
                <strong>
                  Mano de {FACTION_ES[revealedHandOverlay.ownerFaction].name} (
                  {pluralEs(revealedHandOverlay.cardIds.length, 'carta', 'cartas')})
                </strong>
              </div>
              <span>
                {revealedHandOverlay.source === 'CODEBREAKERS'
                  ? 'Descifradores · Espiando las cartas de tu rival'
                  : `Indignación · Mano revelada a ${FACTION_ES[revealedHandOverlay.viewerFaction].name}`}
              </span>
            </div>

            <div className="tco-cards-row is-scrollable">
              {revealedHandOverlay.cardIds.length === 0 ? (
                <div className="tco-empty-hand">Este jugador no tiene cartas en la mano.</div>
              ) : (
                revealedHandOverlay.cardIds.map((cardId, idx) => (
                  <motion.div
                    key={`${cardId}-${idx}`}
                    initial={{ opacity: 0, y: 16, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    whileHover={{ y: -8, scale: 1.05 }}
                    transition={{
                      duration: 0.18,
                      delay: Math.min(idx * 0.05, 0.25),
                      ease: 'easeOut',
                    }}
                  >
                    <RootCard cardId={cardId} variant="expanded" className="tco-revealed-card" />
                  </motion.div>
                ))
              )}
            </div>

            <div className="tco-foot">
              <button type="button" className="parchment-primary-btn" onClick={handleDismissReveal}>
                Entendido
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
