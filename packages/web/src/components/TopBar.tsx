import React, { useEffect, useRef, useState } from 'react';
import { useGameStore, type UiLayoutMode } from '../store.js';
import type { ViewerMode } from '../localHotSeatTransport.js';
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
import type { AnimationSpeed } from '../ui/playback.js';
import { AudioSettingsControl } from './AudioSettingsControl.js';

const VP_CELLS = Array.from({ length: 31 }, (_, i) => i);

const LAYOUT_OPTIONS: Array<{ id: UiLayoutMode; label: string; tip: string }> = [
  { id: 'NORMAL', label: 'Normal', tip: 'Mostrar paneles laterales flotantes' },
  { id: 'COMPACT', label: 'Compacto', tip: 'Colapsar paneles a rieles de íconos ([ / ])' },
  { id: 'FOCUS', label: 'Foco', tip: 'Solo mapa y HUD mínimo (atajo H)' },
];

export const TopBar: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const view = useGameStore((s) => s.view);
  const events = useGameStore((s) => s.events);
  const viewerMode = useGameStore((s) => s.viewerMode);
  const privacyCurtainEnabled = useGameStore((s) => s.privacyCurtainEnabled);
  const onlineCode = useGameStore((s) => s.onlineCode);
  const onlineRole = useGameStore((s) => s.onlineRole);
  const wsConnected = useGameStore((s) => s.wsConnected);
  const spectatorCount = useGameStore((s) => s.spectatorCount);
  const remainingSeconds = useGameStore((s) => s.remainingSeconds);
  const timerPaused = useGameStore((s) => s.timerPaused);
  const inspectedFaction = useGameStore((s) => s.inspectedFaction);
  const layoutMode = useGameStore((s) => s.layoutMode);
  const animationSpeed = useGameStore((s) => s.animationSpeed);
  const setViewerMode = useGameStore((s) => s.setViewerMode);
  const setPrivacyCurtainEnabled = useGameStore((s) => s.setPrivacyCurtainEnabled);
  const toggleTimerPause = useGameStore((s) => s.toggleTimerPause);
  const setInspectedFaction = useGameStore((s) => s.setInspectedFaction);
  const openFactionBoardModal = useGameStore((s) => s.openFactionBoardModal);
  const setLayoutMode = useGameStore((s) => s.setLayoutMode);
  const setAnimationSpeed = useGameStore((s) => s.setAnimationSpeed);
  const resetToLobby = useGameStore((s) => s.resetToLobby);

  const [vpPops, setVpPops] = useState<Array<{ id: string; playerId: string; amount: number }>>([]);
  const [showRulesModal, setShowRulesModal] = useState(false);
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
                R{view.turn.roundNumber} · {PHASE_ES[view.turn.phase].toUpperCase()} —{' '}
                {FACTION_ES[activeFaction].short}
              </span>
            </div>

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
                      onClick={() => setInspectedFaction(isInspected ? null : p.faction)}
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
            {/* Layout Mode Switcher */}
            <div className="speed-toggle" role="group" aria-label="Modo de vista">
              {LAYOUT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`speed-btn ${layoutMode === opt.id ? 'is-active' : ''}`}
                  onClick={() => setLayoutMode(opt.id)}
                  title={opt.tip}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Animation Speed Switcher */}
            <div className="speed-toggle" role="group" aria-label="Velocidad de animaciones">
              {(['1x', '2x', 'SKIP'] as AnimationSpeed[]).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  className={`speed-btn ${animationSpeed === spd ? 'is-active' : ''}`}
                  onClick={() => setAnimationSpeed(spd)}
                  title={
                    spd === 'SKIP'
                      ? 'Saltar animaciones y mostrar resultado directo'
                      : `Velocidad de animaciones ${spd}`
                  }
                >
                  {spd === 'SKIP' ? 'Saltar' : spd}
                </button>
              ))}
            </div>

            {remainingSeconds !== null && (
              <span className={`tb-pill ${remainingSeconds <= 15 ? 'is-danger' : ''}`}>
                <ClockIconSvg size={13} />
                <span>{remainingSeconds}s</span>
                {mode === 'HOTSEAT' && (
                  <button
                    type="button"
                    className="tb-mini-btn"
                    onClick={toggleTimerPause}
                  >
                    {timerPaused ? '▶' : '⏸'}
                  </button>
                )}
              </span>
            )}

            {mode === 'ONLINE' ? (
              <span className="tb-pill">
                <span className={`conn-dot ${wsConnected ? 'is-online' : 'is-offline'}`} />
                <span>{onlineCode}</span>
                <span>· {onlineRole === 'SPECTATOR' ? 'Esp.' : 'Jug.'} ·</span>
                <EyeIconSvg size={13} />
                <span>{spectatorCount}</span>
              </span>
            ) : (
              <>
                <select
                  className="tb-select"
                  value={viewerMode}
                  onChange={(e) => setViewerMode(e.target.value as ViewerMode)}
                  title="Cambiar perspectiva de mano privada"
                >
                  <option value="AUTO">Vista: Auto</option>
                  <option value="SPECTATOR">Vista: Espectador</option>
                  {view.turn.order.map((pId) => (
                    <option key={pId} value={pId}>
                      Vista: {FACTION_ES[view.players[pId]!.faction].name}
                    </option>
                  ))}
                </select>

                <label className="tb-check" title="Cortina de privacidad al cambiar de jugador">
                  <input
                    type="checkbox"
                    checked={privacyCurtainEnabled}
                    onChange={(e) => setPrivacyCurtainEnabled(e.target.checked)}
                  />
                  <span>Priv.</span>
                </label>
              </>
            )}

            <AudioSettingsControl variant="topbar" />

            <button
              type="button"
              className="tb-guide-btn"
              onClick={() => setShowRulesModal(true)}
              title="Guía rápida y atajos de teclado"
            >
              <BookIconSvg size={14} />
              <span>Guía</span>
            </button>

            <button type="button" className="tb-exit-btn" onClick={resetToLobby}>
              Salir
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

      {showRulesModal && (
        <div className="modal-backdrop" onClick={() => setShowRulesModal(false)}>
          <div className="modal-card modal-wide rules-modal" onClick={(e) => e.stopPropagation()}>
            <div className="box-head" style={{ marginBottom: 12 }}>
              <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <BookIconSvg size={18} />
                Guía rápida y atajos de teclado
              </h3>
              <button
                type="button"
                className="mini-parchment-btn"
                onClick={() => setShowRulesModal(false)}
              >
                Cerrar
              </button>
            </div>
            <div className="rules-grid">
              <div className="rules-card">
                <strong>Fases del turno</strong>
                <p>
                  Cada jugador resuelve <strong>Amanecer</strong>, <strong>Día</strong> y <strong>Atardecer</strong> en orden. Al cierre de Atardecer se roban cartas y se descarta hasta quedar con máximo 5.
                </p>
              </div>
              <div className="rules-card">
                <strong>Gobierno y Movimiento</strong>
                <p>
                  Gobierna un claro quien tenga más suma de <em>guerreros + edificios</em> (el Nido gana empates). Para moverte necesitás gobernar el origen o el destino.
                </p>
              </div>
              <div className="rules-card">
                <strong>Combate y Dominación</strong>
                <p>
                  El defensor responde con Emboscada antes de tirar dados (0 a 3). Desde 10 PV podés activar Dominación (o Coalición con el Vagabundo en 4 jugadores).
                </p>
              </div>
              <div className="rules-card">
                <strong>Atajos de teclado</strong>
                <p>
                  <code>H</code> Alternar modo Foco · <code>[</code> Plegar tablero izquierdo · <code>]</code> Plegar registro derecho · <code>M</code> Fijar mano · <code>Espacio</code> Saltar banner cinemático · Rueda/Arrastre para zoom y paneo.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
