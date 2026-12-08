import React, { useEffect, useState } from 'react';
import {
  FACTION_REACH,
  RECOMMENDED_MIN_REACH,
  type FactionId,
} from '@root/engine';
import { useGameStore } from '../store.js';
import fondoMenuUrl from '../ui/fondo_menu.jpeg';
import { AudioSettingsControl } from './AudioSettingsControl.js';
import { FACTION_ES } from '../ui/i18n.js';
import {
  CheckIconSvg,
  ClockIconSvg,
  CopyIconSvg,
  EyeIconSvg,
  FactionCrestImg,
  FactionMeepleSvg,
} from '../ui/icons.js';

const ALL_FACTIONS: FactionId[] = ['MARQUISE', 'EYRIE', 'ALLIANCE', 'VAGABOND'];

const FACTION_TAGLINE_ES: Record<FactionId, string> = {
  MARQUISE: 'Industria, madera y control territorial',
  EYRIE: 'Decretos militares y expansión constante',
  ALLIANCE: 'Simpatía popular, guerrilla y revueltas',
  VAGABOND: 'Misiones, ruinas, objetos y diplomacia',
};

const DRIFTING_LEAVES = [
  { left: '7%', delay: '0s', duration: '14s', color: '#d97736' },
  { left: '21%', delay: '3.5s', duration: '17s', color: '#eab308' },
  { left: '46%', delay: '1.2s', duration: '15s', color: '#c2410c' },
  { left: '72%', delay: '5s', duration: '16s', color: '#ca8a04' },
  { left: '89%', delay: '2.4s', duration: '13s', color: '#e06f2b' },
];

const LobbyWoodlandBackdrop: React.FC = () => (
  <div className="lobby-backdrop" aria-hidden="true">
    <img src={fondoMenuUrl} alt="" className="lobby-bg-img" />
    <div className="lobby-bg-vignette" />

    {DRIFTING_LEAVES.map((leaf, i) => (
      <svg
        key={i}
        className="lobby-leaf"
        viewBox="0 0 24 24"
        style={{
          left: leaf.left,
          animationDelay: leaf.delay,
          animationDuration: leaf.duration,
        }}
      >
        <path
          d="M12 2c5 4 7 9 4 14-1.5 2.5-3 3.5-4 6-1-2.5-2.5-3.5-4-6C5 11 7 6 12 2z"
          fill={leaf.color}
          stroke="#2b241c"
          strokeWidth="1"
          opacity="0.78"
        />
      </svg>
    ))}
  </div>
);

export const LobbyScreen: React.FC = () => {
  const startHotSeatGame = useGameStore((s) => s.startHotSeatGame);
  const onlineUser = useGameStore((s) => s.onlineUser);
  const lobbyState = useGameStore((s) => s.lobbyState);
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);
  const onlineIsHost = useGameStore((s) => s.onlineIsHost);
  const onlineRole = useGameStore((s) => s.onlineRole);
  const spectatorCount = useGameStore((s) => s.spectatorCount);
  const errorBanner = useGameStore((s) => s.errorBanner);

  const authenticateFriend = useGameStore((s) => s.authenticateFriend);
  const logoutFriend = useGameStore((s) => s.logoutFriend);
  const createAndConnectOnlineGame = useGameStore((s) => s.createAndConnectOnlineGame);
  const joinAndConnectOnlineGame = useGameStore((s) => s.joinAndConnectOnlineGame);
  const selectOnlineFaction = useGameStore((s) => s.selectOnlineFaction);
  const toggleOnlineReady = useGameStore((s) => s.toggleOnlineReady);
  const startOnlineGame = useGameStore((s) => s.startOnlineGame);
  const resetToLobby = useGameStore((s) => s.resetToLobby);
  const clearError = useGameStore((s) => s.clearError);

  const [tab, setTab] = useState<'ONLINE' | 'HOTSEAT'>('ONLINE');

  const [username, setUsername] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinAsSpectator, setJoinAsSpectator] = useState(false);
  const [onlinePlayerCount, setOnlinePlayerCount] = useState<2 | 3 | 4>(4);
  const [allowSpectators, setAllowSpectators] = useState(true);
  const [onlineTimer, setOnlineTimer] = useState<number | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(4);
  const [activeSeatIdx, setActiveSeatIdx] = useState<number>(0);
  const [factions, setFactions] = useState<FactionId[]>([
    'MARQUISE',
    'EYRIE',
    'ALLIANCE',
    'VAGABOND',
  ]);
  const [seed, setSeed] = useState<string>('root-otono-1');
  const [privacyCurtain, setPrivacyCurtain] = useState<boolean>(false);
  const [timerSeconds, setTimerSeconds] = useState<number | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('join');
    if (code) {
      setTab('ONLINE');
      setJoinCode(code.toUpperCase());
    }
  }, []);

  useEffect(() => {
    if (activeSeatIdx >= playerCount) {
      setActiveSeatIdx(playerCount - 1);
    }
  }, [playerCount, activeSeatIdx]);

  const activeFactions = factions.slice(0, playerCount);
  const uniqueOk = new Set(activeFactions).size === activeFactions.length;
  const reachSum = activeFactions.reduce((acc, f) => acc + FACTION_REACH[f], 0);
  const minReach = RECOMMENDED_MIN_REACH[playerCount];
  const reachPct = Math.min(100, Math.round((reachSum / Math.max(minReach, 1)) * 100));

  const handleFactionChange = (seatIdx: number, next: FactionId) => {
    setFactions((prev) => {
      const copy = [...prev];
      const existingIdx = copy.findIndex((f, i) => i !== seatIdx && f === next);
      if (existingIdx !== -1) {
        copy[existingIdx] = copy[seatIdx]!;
      }
      copy[seatIdx] = next;
      return copy;
    });
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    try {
      await authenticateFriend(username, recoveryCode || undefined);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Error de autenticación');
    }
  };

  const handleCreateOnline = async () => {
    setLocalError(null);
    try {
      await createAndConnectOnlineGame({
        playerCount: onlinePlayerCount,
        mapId: 'AUTUMN',
        allowSpectators,
        turnTimer: onlineTimer ? { enabled: true, secondsPerTurn: onlineTimer } : null,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'No se pudo crear la sala');
    }
  };

  const handleJoinOnline = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    try {
      await joinAndConnectOnlineGame(joinCode, joinAsSpectator);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'No se pudo unir a la sala');
    }
  };

  if (lobbyState) {
    const me = lobbyState.players.find((p) => p.playerId === onlinePlayerId);
    const takenByOthers = new Map<FactionId, string>();
    for (const p of lobbyState.players) {
      if (p.playerId !== onlinePlayerId && p.faction !== null) {
        takenByOthers.set(p.faction, p.username);
      }
    }
    const inviteUrl = `${window.location.origin}/?join=${lobbyState.code}`;
    const roomPlayerCount = Math.max(2, Math.min(4, lobbyState.players.length)) as 2 | 3 | 4;
    const roomMinReach = RECOMMENDED_MIN_REACH[roomPlayerCount];
    const roomReachPct = Math.min(100, Math.round((lobbyState.reachSum / roomMinReach) * 100));

    return (
      <div className="lobby-page">
        <LobbyWoodlandBackdrop />
        <div className="lobby-wrap">
          <div className="lobby-room-top">
            <div>
              <div className="lobby-code-crest">
                <span className="lobby-code-label">SALA ONLINE</span>
                <strong className="lobby-code-val">{lobbyState.code}</strong>
              </div>
              <p className="lobby-sub">
                {onlineRole === 'SPECTATOR'
                  ? 'Entraste como Espectador. Vas a ver la mesa en tiempo real sin manos privadas.'
                  : 'Elegí tu facción del Bosque abajo y marcate como Listo para empezar.'}
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AudioSettingsControl variant="lobby" />
              <button type="button" className="parchment-btn" onClick={resetToLobby}>
                Salir de la sala
              </button>
            </div>
          </div>

          {(errorBanner || localError) && (
            <div className="error-toast" style={{ borderRadius: 8, marginBottom: 12 }}>
              <span>{errorBanner ?? localError}</span>
              <button
                type="button"
                className="mini-parchment-btn"
                onClick={() => {
                  setLocalError(null);
                  clearError();
                }}
              >
                Cerrar
              </button>
            </div>
          )}

          <div className="lobby-grid">
            <div className="lobby-row">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <strong style={{ fontSize: '0.84rem' }}>Invitá a tus amigos con este enlace:</strong>
                <code style={{ color: '#9a3412', fontWeight: 700, fontSize: '0.84rem' }}>{inviteUrl}</code>
              </div>
              <button
                type="button"
                className={copiedLink ? 'parchment-primary-btn' : 'parchment-btn'}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                onClick={() => {
                  void navigator.clipboard?.writeText(inviteUrl);
                  setCopiedLink(true);
                  window.setTimeout(() => setCopiedLink(false), 2000);
                }}
              >
                {copiedLink ? <CheckIconSvg size={15} /> : <CopyIconSvg size={15} />}
                <span>{copiedLink ? '¡Enlace copiado!' : 'Copiar enlace'}</span>
              </button>
            </div>

            {/* Room status + Reach Gauge */}
            <div className="lobby-row">
              <div className="reach-gauge-wrap">
                <div className="reach-gauge-head">
                  <span>
                    Alcance de mesa: <strong>{lobbyState.reachSum}</strong> / {roomMinReach}+ recomendado
                  </span>
                  <span style={{ color: lobbyState.reachSum >= roomMinReach ? '#15803d' : '#b45309', fontWeight: 700 }}>
                    {lobbyState.reachSum >= roomMinReach ? 'Mesa balanceada ✓' : 'Alcance bajo'}
                  </span>
                </div>
                <div className="reach-bar-track">
                  <div
                    className={`reach-bar-fill ${lobbyState.reachSum >= roomMinReach ? 'is-good' : ''}`}
                    style={{ width: `${roomReachPct}%` }}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className="tb-pill">
                  <EyeIconSvg size={14} />
                  {lobbyState.allowSpectators ? `${spectatorCount} esp.` : 'Sin esp.'}
                </span>
                <span className="tb-pill">
                  <ClockIconSvg size={14} />
                  {lobbyState.turnTimer ? `${lobbyState.turnTimer.secondsPerTurn}s` : 'Sin límite'}
                </span>
              </div>
            </div>

            {/* Interactive 4-Faction Picker for Online Players */}
            {onlineRole === 'PLAYER' && (
              <div>
                <div className="lobby-section-title">Elegí tu facción</div>
                <div className="faction-picker-grid">
                  {ALL_FACTIONS.map((f) => {
                    const meta = FACTION_ES[f];
                    const claimedBy = takenByOthers.get(f);
                    const isMine = me?.faction === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        disabled={Boolean(claimedBy)}
                        className={`faction-pick-card ${isMine ? 'is-mine' : ''} ${claimedBy ? 'is-taken' : ''}`}
                        style={{
                          borderColor: isMine ? meta.color : undefined,
                          background: isMine ? meta.tint : undefined,
                        }}
                        onClick={() => selectOnlineFaction(isMine ? null : f)}
                      >
                        <div className="fpc-crest-wrap">
                          <FactionCrestImg faction={f} height={82} />
                        </div>
                        <div className="fpc-head">
                          <span className="fpc-reach">Alcance {FACTION_REACH[f]}</span>
                          <span className="fpc-status">
                            {isMine
                              ? '✓ Tu facción'
                              : claimedBy
                                ? `Tomada: ${claimedBy}`
                                : 'Disponible'}
                          </span>
                        </div>
                        <span className="fpc-tagline">{FACTION_TAGLINE_ES[f]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Player Roster */}
            <div className="player-seat-list">
              {lobbyState.players.map((p) => {
                const isMe = p.playerId === onlinePlayerId;
                return (
                  <div className="player-seat" key={p.playerId}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className={`conn-dot ${p.isConnected ? 'is-online' : 'is-offline'}`}
                        title={p.isConnected ? 'Conectado' : 'Desconectado'}
                      />
                      {p.faction && <FactionMeepleSvg faction={p.faction} size={22} />}
                      <strong>{p.username}</strong>
                      {p.isHost && <span style={{ color: '#b45309', fontWeight: 700 }}>(Anfitrión)</span>}
                      {isMe && <span className="muted-note">(Vos)</span>}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <strong style={{ color: p.faction ? FACTION_ES[p.faction].color : '#6b7280' }}>
                        {p.faction ? FACTION_ES[p.faction].name : 'Eligiendo...'}
                      </strong>
                      {isMe && onlineRole === 'PLAYER' && !p.isHost ? (
                        <button
                          type="button"
                          className={p.isReady ? 'parchment-primary-btn' : 'parchment-btn'}
                          onClick={() => toggleOnlineReady(!p.isReady)}
                        >
                          {p.isReady ? 'Listo ✓' : 'Marcar Listo'}
                        </button>
                      ) : (
                        !p.isHost && (
                          <span style={{ color: p.isReady ? '#15803d' : '#6b7280', fontWeight: 700 }}>
                            {p.isReady ? 'Listo ✓' : 'Esperando'}
                          </span>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {onlineIsHost && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                {me && !me.faction && (
                  <span className="muted-note" style={{ alignSelf: 'center' }}>
                    Elegí tu facción para poder empezar
                  </span>
                )}
                <button
                  type="button"
                  className="parchment-primary-btn"
                  disabled={!lobbyState.canStart}
                  onClick={startOnlineGame}
                >
                  Iniciar Partida
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="lobby-page">
      <LobbyWoodlandBackdrop />
      <div className="lobby-wrap">
        <div className="lobby-audio-corner">
          <AudioSettingsControl variant="lobby" />
        </div>
        <div className="lobby-crest-header">
          <div className="lobby-meeple-parade">
            <FactionMeepleSvg faction="MARQUISE" size={32} />
            <FactionMeepleSvg faction="EYRIE" size={32} />
            <FactionMeepleSvg faction="ALLIANCE" size={32} />
            <FactionMeepleSvg faction="VAGABOND" size={32} />
          </div>
          <h1 className="lobby-title">ROOT — Edición de Mesa</h1>
          <p className="lobby-sub">
            Un juego asimétrico de aventura y guerra en el Bosque de Otoño. Armá sala online con amigos o jugá en modo local.
          </p>
        </div>

        {/* Segmented Tab Switcher */}
        <div className="segmented-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'ONLINE'}
            className={`seg-tab-btn ${tab === 'ONLINE' ? 'is-active' : ''}`}
            onClick={() => setTab('ONLINE')}
          >
            Multijugador Online
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'HOTSEAT'}
            className={`seg-tab-btn ${tab === 'HOTSEAT' ? 'is-active' : ''}`}
            onClick={() => setTab('HOTSEAT')}
          >
            Local
          </button>
        </div>

        {(errorBanner || localError) && (
          <div className="error-toast" style={{ borderRadius: 8, marginBottom: 12 }}>
            <span>{errorBanner ?? localError}</span>
            <button
              type="button"
              className="mini-parchment-btn"
              onClick={() => {
                setLocalError(null);
                clearError();
              }}
            >
              Cerrar
            </button>
          </div>
        )}

        {tab === 'ONLINE' ? (
          <div className="lobby-grid">
            {!onlineUser ? (
              <form className="lobby-row" onSubmit={handleAuthSubmit} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <strong>1. Identificate en la posada</strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <input
                    type="text"
                    className="parchment-input"
                    style={{ flex: '1 1 180px' }}
                    placeholder="Tu apodo"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    minLength={2}
                  />
                  <input
                    type="text"
                    className="parchment-input"
                    style={{ flex: '1 1 180px' }}
                    placeholder="PIN opcional (protege tu apodo)"
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value)}
                  />
                  <button type="submit" className="parchment-primary-btn">
                    Entrar
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="lobby-row">
                  <span>
                    Conectado como <strong>{onlineUser.username}</strong>
                  </span>
                  <button type="button" className="parchment-btn" onClick={logoutFriend}>
                    Cambiar usuario
                  </button>
                </div>

                <div className="lobby-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
                  <strong>Crear sala nueva</strong>

                  <div className="lobby-controls-row">
                    <div className="pill-group-wrap">
                      <span className="pill-group-label">Jugadores:</span>
                      <div className="pill-group">
                        {([2, 3, 4] as const).map((n) => (
                          <button
                            key={n}
                            type="button"
                            className={`pill-opt ${onlinePlayerCount === n ? 'is-active' : ''}`}
                            onClick={() => setOnlinePlayerCount(n)}
                          >
                            {n}J
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pill-group-wrap">
                      <span className="pill-group-label">Timer:</span>
                      <div className="pill-group">
                        {[null, 60, 120, 180].map((sec) => (
                          <button
                            key={String(sec)}
                            type="button"
                            className={`pill-opt ${onlineTimer === sec ? 'is-active' : ''}`}
                            onClick={() => setOnlineTimer(sec)}
                          >
                            {sec ? `${sec}s` : 'Libre'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="tb-check">
                      <input
                        type="checkbox"
                        checked={allowSpectators}
                        onChange={(e) => setAllowSpectators(e.target.checked)}
                      />
                      <span>Espectadores</span>
                    </label>

                    <button type="button" className="parchment-primary-btn" onClick={handleCreateOnline}>
                      Crear Sala
                    </button>
                  </div>
                </div>

                <form className="lobby-row" onSubmit={handleJoinOnline} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                  <strong>Unirse con código</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                    <input
                      type="text"
                      className="parchment-input"
                      placeholder="Código (ej. ROOT-4K8P)"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      required
                    />
                    <label className="tb-check">
                      <input
                        type="checkbox"
                        checked={joinAsSpectator}
                        onChange={(e) => setJoinAsSpectator(e.target.checked)}
                      />
                      <span>Entrar como Espectador</span>
                    </label>
                    <button type="submit" className="parchment-primary-btn">
                      Unirse
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        ) : (
          <div className="lobby-grid">
            {/* Player count & Reach Gauge */}
            <div className="lobby-row">
              <div className="pill-group-wrap">
                <span className="pill-group-label">Jugadores:</span>
                <div className="pill-group">
                  {([2, 3, 4] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`pill-opt ${playerCount === n ? 'is-active' : ''}`}
                      onClick={() => setPlayerCount(n)}
                    >
                      {n}J
                    </button>
                  ))}
                </div>
              </div>

              <div className="reach-gauge-wrap">
                <div className="reach-gauge-head">
                  <span>
                    Alcance (Reach): <strong>{reachSum}</strong> / {minReach}+ recomendado
                  </span>
                  <span style={{ color: reachSum >= minReach ? '#15803d' : '#b45309', fontWeight: 700 }}>
                    {reachSum >= minReach ? 'Recomendado ✓' : 'Bajo'}
                  </span>
                </div>
                <div className="reach-bar-track">
                  <div
                    className={`reach-bar-fill ${reachSum >= minReach ? 'is-good' : ''}`}
                    style={{ width: `${reachPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Interactive Seat Assignment + 4 Faction Showcase Cards */}
            <div className="lobby-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <strong>Orden de turnos y facciones</strong>
                <span className="muted-note">Hacé clic en un Turno y elegí su facción abajo</span>
              </div>

              <div className="hotseat-seats-row">
                {activeFactions.map((f, idx) => {
                  const meta = FACTION_ES[f];
                  const isEditing = activeSeatIdx === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      className={`seat-pill-btn ${isEditing ? 'is-editing' : ''}`}
                      style={{
                        borderColor: isEditing ? meta.color : undefined,
                        background: isEditing ? meta.tint : undefined,
                      }}
                      onClick={() => setActiveSeatIdx(idx)}
                    >
                      <span className="seat-num">Turno {idx + 1}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <FactionMeepleSvg faction={f} size={20} />
                        <strong style={{ color: meta.color }}>{meta.short}</strong>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="faction-picker-grid">
                {ALL_FACTIONS.map((f) => {
                  const meta = FACTION_ES[f];
                  const assignedSeat = activeFactions.indexOf(f);
                  const isActiveSeat = assignedSeat === activeSeatIdx;
                  return (
                    <button
                      key={f}
                      type="button"
                      className={`faction-pick-card ${isActiveSeat ? 'is-mine' : ''}`}
                      style={{
                        borderColor: isActiveSeat ? meta.color : undefined,
                        background: isActiveSeat ? meta.tint : undefined,
                      }}
                      onClick={() => handleFactionChange(activeSeatIdx, f)}
                    >
                      <div className="fpc-crest-wrap">
                        <FactionCrestImg faction={f} height={82} />
                      </div>
                      <div className="fpc-head">
                        <span className="fpc-reach">Alcance {FACTION_REACH[f]}</span>
                        <span className="fpc-status">
                          {assignedSeat !== -1
                            ? `Asiento ${assignedSeat + 1}${isActiveSeat ? ' ✎' : ''}`
                            : `Asignar (${activeSeatIdx + 1})`}
                        </span>
                      </div>
                      <span className="fpc-tagline">{FACTION_TAGLINE_ES[f]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Seed, Privacy & Timer */}
            <div className="lobby-row">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <strong>Semilla:</strong>
                <input
                  type="text"
                  className="parchment-input"
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  style={{ width: 155 }}
                />
                <button
                  type="button"
                  className="parchment-btn"
                  onClick={() => setSeed(`root-${Math.floor(Math.random() * 100000)}`)}
                >
                  Aleatoria
                </button>
              </div>

              <div className="pill-group-wrap">
                <span className="pill-group-label">Timer:</span>
                <div className="pill-group">
                  {[null, 60, 120, 180].map((sec) => (
                    <button
                      key={String(sec)}
                      type="button"
                      className={`pill-opt ${timerSeconds === sec ? 'is-active' : ''}`}
                      onClick={() => setTimerSeconds(sec)}
                    >
                      {sec ? `${sec}s` : 'Libre'}
                    </button>
                  ))}
                </div>
              </div>

              <label className="tb-check">
                <input
                  type="checkbox"
                  checked={privacyCurtain}
                  onChange={(e) => setPrivacyCurtain(e.target.checked)}
                />
                <span>Cortina de privacidad</span>
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
              <button
                type="button"
                className="parchment-primary-btn"
                onClick={() => {
                  if (!uniqueOk) return;
                  startHotSeatGame({
                    seed: seed.trim() || `root-${Date.now()}`,
                    players: activeFactions.map((faction, idx) => ({
                      id: `p${idx + 1}`,
                      faction,
                    })),
                    privacyCurtainEnabled: privacyCurtain,
                    turnTimerSeconds: timerSeconds,
                  });
                }}
                disabled={!uniqueOk}
              >
                Iniciar Partida
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
