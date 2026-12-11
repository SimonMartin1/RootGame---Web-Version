import React, { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store.js';
import { FACTION_ES, PHASE_ES } from '../ui/i18n.js';
import {
  BookIconSvg,
  ClockIconSvg,
  CrownIconSvg,
  DeckIconSvg,
  EyeIconSvg,
  FactionMeepleSvg,
  TrophyIconSvg,
} from '../ui/icons.js';
import { audioManager } from '../ui/audio.js';
import { GameMenuModal } from './GameMenuModal.js';

const VP_CELLS = Array.from({ length: 31 }, (_, i) => i);

export const TopBar: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const view = useGameStore((s) => s.view);
  const events = useGameStore((s) => s.events);
  const onlineCode = useGameStore((s) => s.onlineCode);
  const onlineRole = useGameStore((s) => s.onlineRole);
  const wsConnected = useGameStore((s) => s.wsConnected);
  const spectatorCount = useGameStore((s) => s.spectatorCount);
  const remainingSeconds = useGameStore((s) => s.remainingSeconds);
  const timerPaused = useGameStore((s) => s.timerPaused);
  const inspectedFaction = useGameStore((s) => s.inspectedFaction);
  const audioSettings = useGameStore((s) => s.audioSettings);
  const toggleTimerPause = useGameStore((s) => s.toggleTimerPause);
  const setInspectedFaction = useGameStore((s) => s.setInspectedFaction);
  const openFactionBoardModal = useGameStore((s) => s.openFactionBoardModal);

  const [vpPops, setVpPops] = useState<Array<{ id: string; playerId: string; amount: number }>>([]);
  const [showMenuModal, setShowMenuModal] = useState(false);
  const lastVpSeqRef = useRef<number | null>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const syncHeight = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) {
        document.documentElement.style.setProperty('--topbar-h', `${Math.ceil(h)}px`);
      }
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    window.addEventListener('resize', syncHeight);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', syncHeight);
    };
  }, [Boolean(view)]);

  useEffect(() => {
    if (!view) return;
    if (lastVpSeqRef.current === null) {
      lastVpSeqRef.current = events.length > 0 ? events[events.length - 1]!.seq : 0;
      return;
    }
    const fresh = events.filter((e) => e.seq > lastVpSeqRef.current!);
    if (fresh.length === 0) return;
    lastVpSeqRef.current = fresh[fresh.length - 1]!.seq;

    const pops: Array<{ id: string; playerId: string; amount: number }> = [];
    for (const ev of fresh) {
      if (ev.type === 'VP_SCORED' && ev.amount !== 0) {
        pops.push({
          id: `${ev.seq}-${ev.playerId}-${Math.random().toString(36).slice(2, 5)}`,
          playerId: ev.playerId,
          amount: ev.amount,
        });
      }
    }
    if (pops.length > 0) {
      setVpPops((prev) => [...prev, ...pops]);
      const ids = new Set(pops.map((p) => p.id));
      window.setTimeout(() => {
        setVpPops((prev) => prev.filter((p) => !ids.has(p.id)));
      }, 1500);
    }
  }, [events, view]);

  if (!view) return null;

  const activeId = view.turn.order[view.turn.activePlayerIndex]!;
  const deciderId = view.pendingDecision?.playerId ?? activeId;
  const activeFaction = view.players[deciderId]!.faction;
  const isSilenced =
    audioSettings.muted || (!audioSettings.musicEnabled && !audioSettings.sfxEnabled);

  return (
    <>
      <header ref={headerRef} className="floating-topbar">
        {/* Row 1: Unified Active Player + Phase Indicator, Faction Chips & Controls */}
        <div className="tb-top-row">
          <div className="tb-left-cluster">
            <div
              key={`${view.turn.roundNumber}-${activeFaction}-${view.turn.phase}`}
              className="tb-turn-banner"
              style={{ background: FACTION_ES[activeFaction].color }}
              title="Jugador activo y fase actual"
            >
              <FactionMeepleSvg faction={activeFaction} size={18} />
              <span>
                R{view.turn.roundNumber} — {FACTION_ES[activeFaction].short}
              </span>
            </div>

            {view.turn.phase === 'SETUP' ? (
              <div className="day-phase-stepper is-setup" title="Preparación inicial del tablero">
                <span className="dps-step is-active is-setup">
                  <span>{PHASE_ES.SETUP}</span>
                </span>
              </div>
            ) : (
              <div className="day-phase-stepper" aria-label="Momento del día">
                {(
                  [
                    { id: 'BIRDSONG', label: 'Amanecer' },
                    { id: 'DAYLIGHT', label: 'Día' },
                    { id: 'EVENING', label: 'Atardecer' },
                  ] as const
                ).map((step, idx, arr) => {
                  const activeIdx = arr.findIndex((s) => s.id === view.turn.phase);
                  const isActive = idx === activeIdx;
                  const isDone = activeIdx > -1 && idx < activeIdx;
                  return (
                    <span
                      key={step.id}
                      className={`dps-step is-${step.id.toLowerCase()} ${
                        isActive ? 'is-active' : isDone ? 'is-done' : ''
                      }`}
                      title={`Fase del turno: ${step.label}`}
                    >
                      {step.id === 'BIRDSONG' && (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M12 3v3" />
                          <path d="M5.2 9.2l2.1 2.1" />
                          <path d="M18.8 9.2l-2.1 2.1" />
                          <path d="M3 17h18" />
                          <path d="M7 17a5 5 0 0 1 10 0" />
                        </svg>
                      )}
                      {step.id === 'DAYLIGHT' && (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <circle cx="12" cy="12" r="4" />
                          <path d="M12 2v2" />
                          <path d="M12 20v2" />
                          <path d="M4.93 4.93l1.41 1.41" />
                          <path d="M17.66 17.66l1.41 1.41" />
                          <path d="M2 12h2" />
                          <path d="M20 12h2" />
                          <path d="M6.34 17.66l-1.41 1.41" />
                          <path d="M19.07 4.93l-1.41 1.41" />
                        </svg>
                      )}
                      {step.id === 'EVENING' && (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                        </svg>
                      )}
                      <span>{step.label}</span>
                    </span>
                  );
                })}
              </div>
            )}

            <div className="tb-factions">
              {view.turn.order.map((pId) => {
                const p = view.players[pId]!;
                const meta = FACTION_ES[p.faction];
                const isTurn = deciderId === pId;
                const isInspected = inspectedFaction === p.faction;
                const chipPops = vpPops.filter((pop) => pop.playerId === pId);

                return (
                  <div key={pId} className="tb-chip-wrap">
                    <button
                      type="button"
                      className={`tb-faction-chip ${isTurn ? 'is-turn' : ''} ${
                        isInspected ? 'is-inspected' : ''
                      }`}
                      style={{
                        borderColor: isTurn || isInspected ? meta.color : undefined,
                        background: isTurn ? meta.tint : undefined,
                      }}
                      onClick={() => {
                        audioManager.playSfx('uiClickSecondary');
                        setInspectedFaction(isInspected ? null : p.faction);
                      }}
                      title={`Ver tablero de ${meta.name} (Mano: ${p.handCount})`}
                    >
                      <FactionMeepleSvg faction={p.faction} size={20} />
                      <span className="tb-chip-name">{meta.short}</span>
                      <span className="tb-chip-sub">
                        <DeckIconSvg size={11} />
                        {p.handCount}
                      </span>
                      <span className="tb-chip-vp" style={{ color: meta.color }}>
                        {p.vp !== null ? (
                          `${p.vp}`
                        ) : p.coalitionPartnerId ? (
                          <CrownIconSvg size={14} color="#16a34a" />
                        ) : (
                          <CrownIconSvg size={14} />
                        )}
                      </span>
                    </button>
                    {chipPops.map((pop) => (
                      <span
                        key={pop.id}
                        className="vp-pop-badge"
                        style={{ background: meta.color }}
                      >
                        {pop.amount > 0 ? `+${pop.amount}` : pop.amount} PV
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="tb-right-controls">
            {remainingSeconds !== null && (
              <span className={`tb-pill ${remainingSeconds <= 15 ? 'is-danger' : ''}`}>
                <ClockIconSvg size={13} />
                <span>{remainingSeconds}s</span>
                {mode === 'HOTSEAT' && (
                  <button
                    type="button"
                    className="tb-mini-btn"
                    onClick={() => {
                      audioManager.playSfx('uiClickSecondary');
                      toggleTimerPause();
                    }}
                  >
                    {timerPaused ? '▶' : '⏸'}
                  </button>
                )}
              </span>
            )}

            {mode === 'ONLINE' && (
              <span className="tb-pill">
                <span className={`conn-dot ${wsConnected ? 'is-online' : 'is-offline'}`} />
                <span>{onlineCode}</span>
                <span>· {onlineRole === 'SPECTATOR' ? 'Esp.' : 'Jug.'} ·</span>
                <EyeIconSvg size={13} />
                <span>{spectatorCount}</span>
              </span>
            )}

            <button
              type="button"
              className="tb-board-btn"
              style={{
                borderColor: FACTION_ES[inspectedFaction ?? activeFaction].color,
                background: FACTION_ES[inspectedFaction ?? activeFaction].tint,
              }}
              onClick={() => {
                audioManager.playSfx('uiClickSecondary');
                openFactionBoardModal(inspectedFaction ?? activeFaction);
              }}
              title="Ver tablero completo, cartas de líder/personaje y misiones (atajo T)"
            >
              <BookIconSvg size={14} />
              <span>Ver Dorso</span>
            </button>

            <button
              type="button"
              className="tb-menu-btn"
              onClick={() => {
                audioManager.playSfx('uiClickSecondary');
                setShowMenuModal(true);
              }}
              aria-expanded={showMenuModal}
              aria-haspopup="dialog"
              title="Abrir menú de configuración, guía y salida"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </svg>
              <span>Menú</span>
              {isSilenced && (
                <span
                  className="tb-mute-dot"
                  title="Audio silenciado (editable dentro de Menú)"
                />
              )}
            </button>
          </div>
        </div>

        {/* Row 2: Compact 0..30 Victory Point Track with Milestone Tooltips */}
        <div className="vp-track-bar" aria-label="Pista de Puntos de Victoria">
          {VP_CELLS.map((num) => {
            const playersHere = view.turn.order
              .map((pId) => view.players[pId]!)
              .filter((p) => p.vp === num);
            const isMilestone = num === 10 || num === 20 || num === 30;
            const milestoneTip =
              num === 10
                ? '10 PV: ya se puede activar una carta de Dominación'
                : num === 20
                  ? '20 PV: recta final hacia la victoria'
                  : num === 30
                    ? '30 PV: ¡Victoria inmediata!'
                    : undefined;
            return (
              <div
                key={num}
                className={`vp-cell ${isMilestone ? 'is-milestone' : ''} ${num === 30 ? 'is-win' : ''}`}
                title={milestoneTip}
              >
                <span className="vp-num">
                  {num === 30 ? <TrophyIconSvg size={12} /> : num}
                </span>
                {playersHere.length > 0 && (
                  <div className="vp-markers">
                    {playersHere.map((p) => (
                      <span
                        key={`${p.id}-${num}`}
                        className="vp-token"
                        style={{ background: FACTION_ES[p.faction].color }}
                        title={`${FACTION_ES[p.faction].name}: ${num} PV`}
                      >
                        {FACTION_ES[p.faction].short}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </header>

      <GameMenuModal open={showMenuModal} onClose={() => setShowMenuModal(false)} />
    </>
  );
};
