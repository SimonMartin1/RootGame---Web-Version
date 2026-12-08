import React, { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { getCardDef } from '@root/engine';
import { useGameStore } from './store.js';
import { AutumnBoardSvg } from './components/AutumnBoardSvg.js';
import { BottomHandDock, CraftedItemsPill } from './components/BottomHandDock.js';
import { DecisionBar } from './components/DecisionBar.js';
import { FactionBoardModal } from './components/FactionBoardModal.js';
import { LeftPhasePanel } from './components/LeftPhasePanel.js';
import { LobbyScreen } from './components/LobbyScreen.js';
import { RightLogChatPanel } from './components/RightLogChatPanel.js';
import { TopBar } from './components/TopBar.js';
import { VictoryOverlay } from './components/VictoryOverlay.js';
import { cardNameEs, FACTION_ES, SUIT_ES } from './ui/i18n.js';
import { CrownIconSvg, SuitBadgeSvg } from './ui/icons.js';
import { audioManager } from './ui/audio.js';

export const App: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const view = useGameStore((s) => s.view);
  const viewerMode = useGameStore((s) => s.viewerMode);
  const privacyCurtainEnabled = useGameStore((s) => s.privacyCurtainEnabled);
  const curtainRevealedForPlayerId = useGameStore((s) => s.curtainRevealedForPlayerId);
  const errorBanner = useGameStore((s) => s.errorBanner);
  const showDiscardModal = useGameStore((s) => s.showDiscardModal);
  const initAuth = useGameStore((s) => s.initAuth);
  const revealCurtain = useGameStore((s) => s.revealCurtain);
  const clearError = useGameStore((s) => s.clearError);
  const setShowDiscardModal = useGameStore((s) => s.setShowDiscardModal);
  const tickTimer = useGameStore((s) => s.tickTimer);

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
      } else if (e.key === '[') {
        e.preventDefault();
        if (st.layoutMode === 'FOCUS') st.setLayoutMode('NORMAL');
        else st.toggleLeftPanel();
      } else if (e.key === ']') {
        e.preventDefault();
        if (st.layoutMode === 'FOCUS') st.setLayoutMode('NORMAL');
        else st.toggleRightPanel();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        st.toggleHandPinned();
      } else if (e.key === ' ') {
        if (st.activeBeat?.tier === 'T1') {
          e.preventDefault();
          st.skipPlayback();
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
  const showCurtain =
    mode === 'HOTSEAT' &&
    privacyCurtainEnabled &&
    viewerMode !== 'SPECTATOR' &&
    pendingPlayerId !== null &&
    curtainRevealedForPlayerId !== pendingPlayerId &&
    !view.winner;

  return (
    <MotionConfig reducedMotion="user">
      <div className="tabletop-shell full-bleed-shell">
        {/* Base Full-Bleed Map Viewport Layer */}
        <AutumnBoardSvg />

        {/* Floating HUD & Drawers */}
        <TopBar />

        {errorBanner && (
          <div className="floating-error-toast">
            <span>{errorBanner}</span>
            <button type="button" className="mini-parchment-btn" onClick={clearError}>
              Cerrar
            </button>
          </div>
        )}

        <LeftPhasePanel />
        <RightLogChatPanel />

        {/* Crafted Items Pill + Non-Overlapping Bottom Decision / Hand Stack */}
        <CraftedItemsPill />
        <div className="bottom-hud-stack">
          <DecisionBar />
          <BottomHandDock />
        </div>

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
              <button type="button" className="parchment-primary-btn" onClick={revealCurtain}>
                Mostrar mi vista
              </button>
            </div>
          </div>
        )}

        {showDiscardModal && (
          <div className="modal-backdrop" onClick={() => setShowDiscardModal(false)}>
            <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
              <div className="box-head" style={{ marginBottom: 12 }}>
                <h3 style={{ margin: 0 }}>Pila de Descarte ({view.zones.discardPile.length})</h3>
                <button
                  type="button"
                  className="mini-parchment-btn"
                  onClick={() => setShowDiscardModal(false)}
                >
                  Cerrar
                </button>
              </div>
              {view.zones.availableDominance.length > 0 && (
                <div style={{ marginBottom: 12, textAlign: 'left' }}>
                  <strong>Dominaciones disponibles:</strong>
                  <div className="discard-chip-grid" style={{ marginTop: 6 }}>
                    {view.zones.availableDominance.map((cId) => {
                      const def = getCardDef(cId);
                      return (
                        <span
                          key={cId}
                          className="discard-chip"
                          style={{ borderColor: SUIT_ES[def.suit].color }}
                        >
                          <CrownIconSvg size={14} />
                          <span>{cardNameEs(cId)}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="discard-chip-grid">
                {view.zones.discardPile.length === 0 ? (
                  <span className="muted-note">La pila de descarte está vacía.</span>
                ) : (
                  [...view.zones.discardPile].reverse().map((cId, i) => {
                    const def = getCardDef(cId);
                    return (
                      <span
                        key={`${cId}-${i}`}
                        className="discard-chip"
                        style={{ borderColor: SUIT_ES[def.suit].color }}
                      >
                        <SuitBadgeSvg suit={def.suit} size={15} />
                        <span>{cardNameEs(cId)}</span>
                      </span>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        <VictoryOverlay />
        <FactionBoardModal />
      </div>
    </MotionConfig>
  );
};
