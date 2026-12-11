import React, { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store.js';
import { audioManager } from '../ui/audio.js';

export const AudioSettingsPanel: React.FC = () => {
  const audioSettings = useGameStore((s) => s.audioSettings);
  const updateAudioSettings = useGameStore((s) => s.updateAudioSettings);
  const trackInfo = audioManager.getTrackInfo();

  return (
    <div className="audio-settings-panel">
      <div className="audio-pop-head">
        <strong>Sonido y Música</strong>
        <button
          type="button"
          className="mini-parchment-btn"
          onClick={() => {
            audioManager.playSfx('uiClickSecondary');
            updateAudioSettings({ muted: !audioSettings.muted });
          }}
        >
          {audioSettings.muted ? 'Activar' : 'Silenciar'}
        </button>
      </div>

      <label className="audio-row">
        <div className="audio-row-head">
          <span>Volumen general</span>
          <strong>{Math.round(audioSettings.masterVolume * 100)}%</strong>
        </div>
        <input
          type="range"
          className="audio-range"
          min={0}
          max={100}
          value={Math.round(audioSettings.masterVolume * 100)}
          onChange={(e) =>
            updateAudioSettings({
              masterVolume: Number(e.target.value) / 100,
              muted: false,
            })
          }
        />
      </label>

      <div className="audio-row">
        <div className="audio-toggle-row">
          <label className="tb-check">
            <input
              type="checkbox"
              checked={audioSettings.musicEnabled}
              onChange={(e) => {
                audioManager.playSfx('uiClickSecondary');
                updateAudioSettings({ musicEnabled: e.target.checked });
              }}
            />
            <span>Música (Lobby y Partida)</span>
          </label>
          <strong>{Math.round(audioSettings.musicVolume * 100)}%</strong>
        </div>
        <input
          type="range"
          className="audio-range"
          min={0}
          max={100}
          disabled={!audioSettings.musicEnabled}
          value={Math.round(audioSettings.musicVolume * 100)}
          onChange={(e) =>
            updateAudioSettings({
              musicVolume: Number(e.target.value) / 100,
              muted: false,
            })
          }
        />
        {trackInfo.total > 1 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
            <button
              type="button"
              className="mini-parchment-btn"
              onClick={() => {
                audioManager.playSfx('uiClickSecondary');
                audioManager.nextGameTrack();
              }}
            >
              Siguiente pista ({trackInfo.index + 1}/{trackInfo.total})
            </button>
          </div>
        )}
      </div>

      <div className="audio-row">
        <div className="audio-toggle-row">
          <label className="tb-check">
            <input
              type="checkbox"
              checked={audioSettings.sfxEnabled}
              onChange={(e) => {
                audioManager.playSfx('uiClickSecondary');
                updateAudioSettings({ sfxEnabled: e.target.checked });
              }}
            />
            <span>Efectos de sonido</span>
          </label>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="mini-parchment-btn"
              disabled={!audioSettings.sfxEnabled || audioSettings.muted}
              onClick={() => audioManager.playSfx('turnChime', { ignoreCooldown: true })}
              title="Probar efecto de sonido"
            >
              Probar
            </button>
            <strong>{Math.round(audioSettings.sfxVolume * 100)}%</strong>
          </div>
        </div>
        <input
          type="range"
          className="audio-range"
          min={0}
          max={100}
          disabled={!audioSettings.sfxEnabled}
          value={Math.round(audioSettings.sfxVolume * 100)}
          onChange={(e) =>
            updateAudioSettings({
              sfxVolume: Number(e.target.value) / 100,
              muted: false,
            })
          }
        />
      </div>
    </div>
  );
};

export const AudioSettingsControl: React.FC<{ variant?: 'lobby' | 'topbar' }> = ({
  variant = 'topbar',
}) => {
  const audioSettings = useGameStore((s) => s.audioSettings);

  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const isSilenced =
    audioSettings.muted || (!audioSettings.musicEnabled && !audioSettings.sfxEnabled);
  const effLevel = isSilenced ? 0 : audioSettings.masterVolume;

  return (
    <div
      ref={wrapRef}
      className={`audio-ctrl-wrap ${variant === 'lobby' ? 'is-lobby' : 'is-topbar'}`}
    >
      <button
        type="button"
        className={`audio-trigger-btn ${variant === 'lobby' ? 'parchment-btn' : 'tb-guide-btn'} ${
          isSilenced ? 'is-muted' : ''
        }`}
        onClick={() => {
          audioManager.playSfx('uiClickSecondary');
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Configuración de música y efectos de sonido"
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fillOpacity="0.16" />
          {isSilenced || effLevel === 0 ? (
            <>
              <line x1="22" y1="9" x2="16" y2="15" />
              <line x1="16" y1="9" x2="22" y2="15" />
            </>
          ) : effLevel < 0.5 ? (
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          ) : (
            <>
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </>
          )}
        </svg>
        <span>Sonido</span>
      </button>

      {open && (
        <div
          className={`audio-popover ${variant === 'lobby' ? 'is-lobby' : 'is-topbar'}`}
          role="dialog"
          aria-label="Configuración de sonido"
        >
          <AudioSettingsPanel />
        </div>
      )}
    </div>
  );
};
