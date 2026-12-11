import React, { useEffect, useState } from 'react';
import { LayoutGroup, MotionConfig } from 'motion/react';
import { getCardDef, type Suit } from '@root/engine';
import { useGameStore } from './store.js';
import { AutumnBoardSvg } from './components/AutumnBoardSvg.js';
import { BottomHandDock } from './components/BottomHandDock.js';
import { DecisionBar } from './components/DecisionBar.js';
import { FactionBoardModal } from './components/FactionBoardModal.js';
import { GameTransitionOverlay } from './components/GameTransitionOverlay.js';
import { GameAssistant } from './components/GameAssistant.js';
import { LobbyScreen } from './components/LobbyScreen.js';
import { RightLogChatPanel } from './components/RightLogChatPanel.js';
import { RootCard } from './components/RootCard.js';
import { TabletopChoiceOverlay } from './components/TabletopChoiceOverlay.js';
import { TabletopDeckDock } from './components/TabletopDeckDock.js';
import { resolveMatContext, TabletopFactionMat } from './components/TabletopFactionMat.js';
import { TabletopOverlays } from './components/TabletopOverlays.js';
import { TopBar } from './components/TopBar.js';
import { VictoryOverlay } from './components/VictoryOverlay.js';
import { FACTION_ES, SUIT_ES } from './ui/i18n.js';
import { SuitBadgeSvg } from './ui/icons.js';
import { audioManager } from './ui/audio.js';
import { hasBlockingBeat } from './ui/playback.js';

const DISCARD_SUIT_FILTERS: Array<{ id: 'ALL' | Suit; label: string }> = [
  { id: 'ALL', label: 'Todas' },
  { id: 'FOX', label: SUIT_ES.FOX.label },
  { id: 'RABBIT', label: SUIT_ES.RABBIT.label },
  { id: 'MOUSE', label: SUIT_ES.MOUSE.label },
  { id: 'BIRD', label: SUIT_ES.BIRD.label },
];

export const App: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const view = useGameStore((s) => s.view);
  const viewerMode = useGameStore((s) => s.viewerMode);
  const privacyCurtainEnabled = useGameStore((s) => s.privacyCurtainEnabled);
  const curtainRevealedForPlayerId = useGameStore((s) => s.curtainRevealedForPlayerId);
  const errorBanner = useGameStore((s) => s.errorBanner);
  const showDiscardModal = useGameStore((s) => s.showDiscardModal);
  const activeBeat = useGameStore((s) => s.activeBeat);
  const playbackQueue = useGameStore((s) => s.playbackQueue);
  const initAuth = useGameStore((s) => s.initAuth);
  const revealCurtain = useGameStore((s) => s.revealCurtain);
  const clearError = useGameStore((s) => s.clearError);
  const setShowDiscardModal = useGameStore((s) => s.setShowDiscardModal);
  const tickTimer = useGameStore((s) => s.tickTimer);
  const [inspectedDiscardCardId, setInspectedDiscardCardId] = useState<string | null>(null);
  const [discardSuitFilter, setDiscardSuitFilter] = useState<'ALL' | Suit>('ALL');

  useEffect(() => {
    if (!showDiscardModal) {
      setInspectedDiscardCardId(null);
      setDiscardSuitFilter('ALL');
    }
  }, [showDiscardModal]);

  useEffect(() => {
    if (!showDiscardModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspectedDiscardCardId) setInspectedDiscardCardId(null);
        else setShowDiscardModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showDiscardModal, inspectedDiscardCardId, setShowDiscardModal]);

  useEffect(() => {
    void initAuth();
  }, [initAuth]);

  useEffect(() => {
    const id = window.setInterval(() => tickTimer(), 1000);
    return () => window.clearInterval(id);
  }, [tickTimer]);

  useEffect(() => {
    audioManager.setScene(view ? 'GAME' : 'LOBBY');
  }, [Boolean(view)]);

  // Global keyboard shortcuts (H = Focus mode, [ / ] = Drawers, M = Pin Hand, Space = Skip T1 Banner)
  useEffect(() => {
    if (!view) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }

      const st = useGameStore.getState();
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        st.setLayoutMode(st.layoutMode === 'FOCUS' ? 'NORMAL' : 'FOCUS');
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        if (st.view) {
          const ctx = resolveMatContext({
            view: st.view,
            mode: st.mode,
            onlinePlayerId: st.onlinePlayerId,
            inspectedFaction: st.inspectedFaction,
            matStateOverride: st.matStateOverride,
          });
          if (!ctx.isInspectingRival) {
            audioManager.playSfx('uiClickSecondary');
            st.toggleMatState(ctx.effectiveMode);
          }
        }
      } else if (e.key === ']') {
        e.preventDefault();
        if (st.layoutMode === 'FOCUS') st.setLayoutMode('NORMAL');
        else st.toggleRightPanel();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        st.toggleHandPinned();
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        if (st.factionBoardModal) {
          st.closeFactionBoardModal();
        } else if (st.view) {
          const activeId = st.view.turn.order[st.view.turn.activePlayerIndex]!;
          const deciderId = st.view.pendingDecision?.playerId ?? activeId;
          const fallbackFac = st.view.players[deciderId]!.faction;
          st.openFactionBoardModal(st.inspectedFaction ?? fallbackFac);
        }
      } else if (e.key === ' ') {
        if (st.activeBeat?.tier === 'T1' || st.activeBeat?.tier === 'T2') {
          e.preventDefault();
          st.advanceBeat();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [Boolean(view)]);

  if (!view) {
    return (
      <MotionConfig reducedMotion="user">
        <LobbyScreen />
      </MotionConfig>
    );
  }

  const pendingPlayerId = view.pendingDecision?.playerId ?? null;
  const isPlaybackBlocking = hasBlockingBeat(activeBeat, playbackQueue);
  const showCurtain =
    mode === 'HOTSEAT' &&
    privacyCurtainEnabled &&
    viewerMode !== 'SPECTATOR' &&
    pendingPlayerId !== null &&
    curtainRevealedForPlayerId !== pendingPlayerId &&
    !view.winner &&
    !isPlaybackBlocking;

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup>
        <div className="tabletop-shell tabletop-grid-shell">
        {/* Row 1: Compact Top HUD Bar */}
        <TopBar />

        {errorBanner && (
          <div className="floating-error-toast">
            <span>{errorBanner}</span>
            <button type="button" className="mini-parchment-btn" onClick={clearError}>
              Cerrar
            </button>
          </div>
        )}

        {/* Row 2: Framed Map Viewport (1fr) + Collapsible Right Drawer + Deck Tray */}
        <div className="tabletop-map-row">
          <AutumnBoardSvg />
          <RightLogChatPanel />
          <TabletopDeckDock />
          <TabletopChoiceOverlay />
        </div>

        {/* Row 3: 1-Row Active Decision Bridge Strip (no overlap with map or mat) */}
        <DecisionBar />
        <GameAssistant />

        {/* Row 4: Unified Luxury Faction Mat + Right-Wing Action Buttons & Hand Fan */}
        <div className="tabletop-bottom-dock">
          <TabletopFactionMat rightSlot={<BottomHandDock inMat />} />
        </div>

        {/* Motion T1 Cinematic / T2 Card Spotlight / T3 Battle Overlays */}
        <TabletopOverlays />

        {showCurtain && pendingPlayerId && (
          <div className="modal-backdrop">
            <div className="modal-card">
              <h2 style={{ marginTop: 0 }}>Pasar el dispositivo</h2>
              <p>
                Le toca a{' '}
                <strong style={{ color: FACTION_ES[view.players[pendingPlayerId]!.faction].color }}>
                  {FACTION_ES[view.players[pendingPlayerId]!.faction].name}
                </strong>
              </p>
              <p className="muted-note">
                Asegurate de que nadie más esté mirando tu mano o tus Partidarios.
              </p>
              <button
                type="button"
                className="parchment-primary-btn"
                onClick={() => {
                  audioManager.playSfx('uiClickPrimary');
                  revealCurtain();
                }}
              >
                Mostrar mi vista
              </button>
            </div>
          </div>
        )}

        {showDiscardModal && (() => {
          const reversedDiscard = [...view.zones.discardPile].reverse();
          const filteredDiscard =
            discardSuitFilter === 'ALL'
              ? reversedDiscard
              : reversedDiscard.filter((cId) => getCardDef(cId).suit === discardSuitFilter);
          return (
            <div
              className="modal-backdrop"
              onClick={() => {
                audioManager.playSfx('uiClickSecondary');
                setShowDiscardModal(false);
              }}
            >
              <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
                <div className="box-head" style={{ marginBottom: 10 }}>
                  <h3 style={{ margin: 0 }}>Pila de Descarte ({view.zones.discardPile.length})</h3>
                  <button
                    type="button"
                    className="mini-parchment-btn"
                    onClick={() => {
                      audioManager.playSfx('uiClickSecondary');
                      setShowDiscardModal(false);
                    }}
                  >
                    Cerrar
                  </button>
                </div>
                {view.zones.discardPile.length > 0 && (
                  <div className="discard-filter-bar" role="group" aria-label="Filtrar descarte por palo">
                    {DISCARD_SUIT_FILTERS.map((f) => {
                      const count =
                        f.id === 'ALL'
                          ? reversedDiscard.length
                          : reversedDiscard.filter((cId) => getCardDef(cId).suit === f.id).length;
                      const isActive = discardSuitFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          className={`discard-filter-pill ${isActive ? 'is-active' : ''}`}
                          onClick={() => {
                            audioManager.playSfx('uiClickSecondary');
                            setDiscardSuitFilter(f.id);
                          }}
                        >
                          {f.id !== 'ALL' && <SuitBadgeSvg suit={f.id} size={13} />}
                          <span>{f.label}</span>
                          <span className="discard-filter-count">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {view.zones.availableDominance.length > 0 && (
                  <div style={{ marginBottom: 14, textAlign: 'left' }}>
                    <strong>Dominaciones disponibles:</strong>
                    <div className="discard-card-grid" style={{ marginTop: 8 }}>
                      {view.zones.availableDominance.map((cId) => (
                        <button
                          key={cId}
                          type="button"
                          className="discard-card-btn"
                          onClick={() => {
                            audioManager.playSfx('cardFlip');
                            setInspectedDiscardCardId(cId);
                          }}
                          title="Clic para ver detalle de la carta"
                        >
                          <RootCard cardId={cId} variant="compact" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="discard-card-grid">
                  {filteredDiscard.length === 0 ? (
                    <span className="muted-note">
                      {view.zones.discardPile.length === 0
                        ? 'La pila de descarte está vacía.'
                        : 'No hay cartas de este palo en el descarte.'}
                    </span>
                  ) : (
                    filteredDiscard.map((cId, i) => (
                      <button
                        key={`${cId}-${i}`}
                        type="button"
                        className="discard-card-btn"
                        onClick={() => {
                          audioManager.playSfx('cardFlip');
                          setInspectedDiscardCardId(cId);
                        }}
                        title="Clic para ver detalle de la carta"
                      >
                        <RootCard cardId={cId} variant="compact" />
                      </button>
                    ))
                  )}
                </div>
                {inspectedDiscardCardId && (
                  <div
                    className="discard-inspect-overlay"
                    onClick={() => {
                      audioManager.playSfx('uiClickSecondary');
                      setInspectedDiscardCardId(null);
                    }}
                  >
                    <div
                      className="discard-inspect-card"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <RootCard
                        cardId={inspectedDiscardCardId}
                        variant="expanded"
                        className="rc-inspect-shadow"
                      />
                      <button
                        type="button"
                        className="mini-parchment-btn"
                        onClick={() => {
                          audioManager.playSfx('uiClickSecondary');
                          setInspectedDiscardCardId(null);
                        }}
                      >
                        Cerrar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        <VictoryOverlay />
        <FactionBoardModal />
        <GameTransitionOverlay />
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
};
