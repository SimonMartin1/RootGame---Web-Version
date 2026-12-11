import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ViewerMode } from '../localHotSeatTransport.js';
import { useGameStore, type UiLayoutMode } from '../store.js';
import { audioManager } from '../ui/audio.js';
import { FACTION_ES } from '../ui/i18n.js';
import type { AnimationSpeed } from '../ui/playback.js';
import { AudioSettingsPanel } from './AudioSettingsControl.js';

const LAYOUT_OPTIONS: Array<{ id: UiLayoutMode; label: string; tip: string }> = [
  { id: 'NORMAL', label: 'Normal', tip: 'Mostrar paneles laterales flotantes' },
  { id: 'COMPACT', label: 'Compacto', tip: 'Colapsar paneles a rieles de íconos ([ / ])' },
  { id: 'FOCUS', label: 'Foco', tip: 'Solo mapa y HUD mínimo (atajo H)' },
];

const SPEED_OPTIONS: Array<{ id: AnimationSpeed; label: string; tip: string }> = [
  { id: '1x', label: '1x', tip: 'Velocidad normal de animaciones' },
  { id: '2x', label: '2x', tip: 'Animaciones rápidas (2x)' },
  { id: 'SKIP', label: 'Saltar', tip: 'Saltar animaciones y mostrar resultado directo' },
];

export const GameMenuModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const mode = useGameStore((s) => s.mode);
  const view = useGameStore((s) => s.view);
  const viewerMode = useGameStore((s) => s.viewerMode);
  const privacyCurtainEnabled = useGameStore((s) => s.privacyCurtainEnabled);
  const onlineCode = useGameStore((s) => s.onlineCode);
  const layoutMode = useGameStore((s) => s.layoutMode);
  const animationSpeed = useGameStore((s) => s.animationSpeed);
  const beginnerAssistantEnabled = useGameStore((s) => s.beginnerAssistantEnabled);
  const setViewerMode = useGameStore((s) => s.setViewerMode);
  const setPrivacyCurtainEnabled = useGameStore((s) => s.setPrivacyCurtainEnabled);
  const setLayoutMode = useGameStore((s) => s.setLayoutMode);
  const setAnimationSpeed = useGameStore((s) => s.setAnimationSpeed);
  const setBeginnerAssistantEnabled = useGameStore((s) => s.setBeginnerAssistantEnabled);
  const resetToLobby = useGameStore((s) => s.resetToLobby);
  const wsTransport = useGameStore((s) => s.wsTransport);

  const [confirmExit, setConfirmExit] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmExit(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        audioManager.playSfx('uiClickSecondary');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!view) return null;

  const handleClose = () => {
    audioManager.playSfx('uiClickSecondary');
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de partida y configuración"
          onClick={handleClose}
        >
          <motion.div
            className="gmm-shell"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* Dark-Wood & Gilt Header */}
            <div className="gmm-header">
              <div className="gmm-title-group">
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#fde68a"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
                <h3>Menú de Partida</h3>
                <span className="gmm-mode-badge">
                  {mode === 'ONLINE' ? `Sala ${onlineCode ?? ''}` : 'Partida Local'}
                </span>
              </div>

              <div className="gmm-header-right">


                <button
                  type="button"
                  className="gmm-close-btn"
                  onClick={handleClose}
                  aria-label="Cerrar menú"
                  title="Cerrar (Esc)"
                >
                  ×
                </button>
              </div>
            </div>

            {/* Warm Parchment Content Area */}
            <div className="gmm-body">
              {(
                <div className="gmm-grid">
                  <div className="gmm-section-card">
                    <div className="gmm-card-head">
                      <strong>Vista y Partida</strong>
                    </div>

                    <div className="gmm-field">
                      <span className="gmm-label">Modo de interfaz</span>
                      <div className="gmm-segmented" role="group" aria-label="Modo de interfaz">
                        {LAYOUT_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={`gmm-seg-btn ${layoutMode === opt.id ? 'is-active' : ''}`}
                            onClick={() => {
                              audioManager.playSfx('uiClickSecondary');
                              setLayoutMode(opt.id);
                            }}
                            title={opt.tip}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="tb-check gmm-check-row">
                      <input
                        type="checkbox"
                        checked={beginnerAssistantEnabled}
                        onChange={(e) => {
                          audioManager.playSfx('uiClickSecondary');
                          setBeginnerAssistantEnabled(e.target.checked);
                        }}
                      />
                      <span>Asistente para primeras partidas</span>
                    </label>

                    <div className="gmm-field">
                      <span className="gmm-label">Velocidad de animaciones</span>
                      <div
                        className="gmm-segmented"
                        role="group"
                        aria-label="Velocidad de animaciones"
                      >
                        {SPEED_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={`gmm-seg-btn ${animationSpeed === opt.id ? 'is-active' : ''}`}
                            onClick={() => {
                              audioManager.playSfx('uiClickSecondary');
                              setAnimationSpeed(opt.id);
                            }}
                            title={opt.tip}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {mode === 'HOTSEAT' && (
                      <>
                        <label className="gmm-field">
                          <span className="gmm-label">Perspectiva de mano privada</span>
                          <select
                            className="parchment-select"
                            value={viewerMode}
                            onChange={(e) => {
                              audioManager.playSfx('uiClickSecondary');
                              setViewerMode(e.target.value as ViewerMode);
                            }}
                          >
                            <option value="AUTO">Vista: Auto (jugador activo)</option>
                            <option value="SPECTATOR">Vista: Espectador</option>
                            {view.turn.order.map((pId) => (
                              <option key={pId} value={pId}>
                                Vista: {FACTION_ES[view.players[pId]!.faction].name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="tb-check gmm-check-row">
                          <input
                            type="checkbox"
                            checked={privacyCurtainEnabled}
                            onChange={(e) => {
                              audioManager.playSfx('uiClickSecondary');
                              setPrivacyCurtainEnabled(e.target.checked);
                            }}
                          />
                          <span>Cortina de privacidad al cambiar de jugador</span>
                        </label>
                      </>
                    )}
                  </div>

                  <div className="gmm-section-card">
                    <AudioSettingsPanel />
                  </div>
                </div>
              )}
            </div>

            {/* Footer Actions: Exit & Resume */}
            <div className="gmm-footer">
              <div className="gmm-footer-left">
                {!confirmExit ? (
                  <button
                    type="button"
                    className="gmm-exit-btn"
                    onClick={() => {
                      audioManager.playSfx('uiClickSecondary');
                      setConfirmExit(true);
                    }}
                  >
                    Salir al menú principal
                  </button>
                ) : (
                  <div className="gmm-exit-confirm">
                    <span>¿Salir de la partida actual?</span>
                    <button
                      type="button"
                      className="gmm-exit-confirm-yes"
                      onClick={() => {
                        audioManager.playSfx('uiClickPrimary');
                        onClose();
                        if (mode === 'ONLINE') wsTransport?.leaveGame();
                        resetToLobby();
                      }}
                    >
                      Sí, salir
                    </button>
                    <button
                      type="button"
                      className="mini-parchment-btn"
                      onClick={() => {
                        audioManager.playSfx('uiClickSecondary');
                        setConfirmExit(false);
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>

              <button type="button" className="parchment-primary-btn" onClick={handleClose}>
                Reanudar partida
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
