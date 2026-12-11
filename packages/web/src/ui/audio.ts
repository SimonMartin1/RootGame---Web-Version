import type { RedactedEvent } from '@root/engine';

import lobbyMusicUrl from '../Soundeffects/lobby.mp3';
import cardFlipUrl from '../Soundeffects/card-flip.mp3';
import click1Url from '../Soundeffects/click1.mp3';
import click2Url from '../Soundeffects/click2.mp3';
import diceRollUrl from '../Soundeffects/dice-roll.mp3';
import turnChimeUrl from '../Soundeffects/turn-chime.mp3';
import woodMoveUrl from '../Soundeffects/wood-move.mp3';
import woodPlaceUrl from '../Soundeffects/wood-place.mp3';

// Automatically discovers track1.mp3, track2.mp3, track3.mp3, etc. inside Soundeffects/
const gameTrackModules = import.meta.glob<string>('../Soundeffects/track*.mp3', {
  eager: true,
  import: 'default',
});

const GAME_TRACK_URLS = Object.keys(gameTrackModules)
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  .map((k) => gameTrackModules[k]!);

export type SfxKind =
  | 'uiClickPrimary'
  | 'uiClickSecondary'
  | 'cardFlip'
  | 'diceRoll'
  | 'turnChime'
  | 'woodMove'
  | 'woodPlace';
export type MusicScene = 'NONE' | 'LOBBY' | 'GAME';

export interface PlaySfxOptions {
  ignoreCooldown?: boolean;
}

export interface AudioSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  muted: boolean;
}

interface SfxClipConfig {
  url: string;
  startSec: number;
  durationSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  gain: number;
  cooldownMs: number;
  priority: number;
  isUi?: boolean;
}

const AUDIO_STORAGE_KEY = 'root_audio_settings';

const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  masterVolume: 0.75,
  musicVolume: 0.45,
  sfxVolume: 0.8,
  musicEnabled: true,
  sfxEnabled: true,
  muted: false,
};

const SFX_CLIPS: Record<SfxKind, SfxClipConfig> = {
  uiClickPrimary: {
    url: click1Url,
    startSec: 1.32,
    durationSec: 0.28,
    fadeInSec: 0.008,
    fadeOutSec: 0.07,
    gain: 0.88,
    cooldownMs: 110,
    priority: 0,
    isUi: true,
  },
  uiClickSecondary: {
    url: click2Url,
    startSec: 0.0,
    durationSec: 0.24,
    fadeInSec: 0.008,
    fadeOutSec: 0.09,
    gain: 0.68,
    cooldownMs: 110,
    priority: 0,
    isUi: true,
  },
  woodPlace: {
    url: woodPlaceUrl,
    startSec: 0.0,
    durationSec: 0.52,
    fadeInSec: 0.008,
    fadeOutSec: 0.11,
    gain: 0.92,
    cooldownMs: 950,
    priority: 1,
  },
  woodMove: {
    url: woodMoveUrl,
    startSec: 0.0,
    durationSec: 0.48,
    fadeInSec: 0.015,
    fadeOutSec: 0.16,
    gain: 0.82,
    cooldownMs: 750,
    priority: 2,
  },
  cardFlip: {
    url: cardFlipUrl,
    startSec: 0.0,
    durationSec: 0.65,
    fadeInSec: 0.01,
    fadeOutSec: 0.12,
    gain: 0.9,
    cooldownMs: 500,
    priority: 3,
  },
  diceRoll: {
    url: diceRollUrl,
    startSec: 1.9,
    durationSec: 1.45,
    fadeInSec: 0.025,
    fadeOutSec: 0.18,
    gain: 1.0,
    cooldownMs: 1100,
    priority: 4,
  },
  turnChime: {
    url: turnChimeUrl,
    startSec: 0.0,
    durationSec: 1.5,
    fadeInSec: 0.015,
    fadeOutSec: 0.28,
    gain: 0.85,
    cooldownMs: 1200,
    priority: 5,
  },
};

const GLOBAL_SFX_MIN_GAP_MS = 280;
const MAX_CONCURRENT_SFX = 2;

function clamp01(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(1, val));
}

function loadAudioSettings(): AudioSettings {
  try {
    const raw = globalThis.localStorage?.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      masterVolume: clamp01(parsed.masterVolume, DEFAULT_AUDIO_SETTINGS.masterVolume),
      musicVolume: clamp01(parsed.musicVolume, DEFAULT_AUDIO_SETTINGS.musicVolume),
      sfxVolume: clamp01(parsed.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean'
          ? parsed.musicEnabled
          : DEFAULT_AUDIO_SETTINGS.musicEnabled,
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean'
          ? parsed.sfxEnabled
          : DEFAULT_AUDIO_SETTINGS.sfxEnabled,
      muted:
        typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_AUDIO_SETTINGS.muted,
    };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

function saveAudioSettings(settings: AudioSettings): void {
  try {
    globalThis.localStorage?.setItem(AUDIO_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors in restricted environments
  }
}

class AudioManager {
  private settings: AudioSettings = loadAudioSettings();
  private scene: MusicScene = 'NONE';
  private gameTrackIdx = 0;
  private bgmEl: HTMLAudioElement | null = null;
  private bgmUrl: string | null = null;
  private rampFrameId: number | null = null;
  private unlocked = false;
  private unlockBound = false;
  private lastSfxPlayedAt: Partial<Record<SfxKind, number>> = {};
  private audioCtx: AudioContext | null = null;
  private sfxBuffers: Partial<Record<SfxKind, AudioBuffer>> = {};
  private sfxBufferPromises: Partial<Record<SfxKind, Promise<AudioBuffer | null>>> = {};
  private activeSfxVoices = new Map<SfxKind, { priority: number; stop: () => void }>();
  private lastAnySfxAt = 0;
  private lastAnySfxPriority = 0;

  constructor() {
    this.bindAutoplayUnlock();
  }

  private hasAudioApi(): boolean {
    return typeof window !== 'undefined' && typeof Audio !== 'undefined';
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.audioCtx) return this.audioCtx;
    const win = window as Window & {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor =
      (typeof AudioContext !== 'undefined' ? AudioContext : undefined) ??
      win.AudioContext ??
      win.webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.audioCtx = new Ctor();
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private ensureSfxBuffer(kind: SfxKind): Promise<AudioBuffer | null> {
    const cached = this.sfxBuffers[kind];
    if (cached) return Promise.resolve(cached);
    const inFlight = this.sfxBufferPromises[kind];
    if (inFlight) return inFlight;

    const ctx = this.getAudioContext();
    if (!ctx || typeof fetch !== 'function') {
      return Promise.resolve(null);
    }

    const promise = fetch(SFX_CLIPS[kind].url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => ctx.decodeAudioData(buf))
      .then((decoded) => {
        this.sfxBuffers[kind] = decoded;
        return decoded;
      })
      .catch(() => null)
      .finally(() => {
        delete this.sfxBufferPromises[kind];
      });

    this.sfxBufferPromises[kind] = promise;
    return promise;
  }

  private warmUpSfxBuffers(): void {
    const ctx = this.getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {
        // ignore resume errors
      });
    }
    (Object.keys(SFX_CLIPS) as SfxKind[]).forEach((kind) => {
      void this.ensureSfxBuffer(kind);
    });
  }

  private bindAutoplayUnlock(): void {
    if (!this.hasAudioApi() || this.unlockBound) return;
    this.unlockBound = true;
    const onUnlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      window.removeEventListener('pointerdown', onUnlock, true);
      window.removeEventListener('keydown', onUnlock, true);
      this.warmUpSfxBuffers();
      if (this.scene !== 'NONE') {
        this.syncBgm(true);
      }
    };
    window.addEventListener('pointerdown', onUnlock, { passive: true, capture: true });
    window.addEventListener('keydown', onUnlock, { passive: true, capture: true });
  }

  private getEffectiveMusicVolume(): number {
    if (this.settings.muted || !this.settings.musicEnabled) return 0;
    return clamp01(this.settings.masterVolume * this.settings.musicVolume, 0);
  }

  private getEffectiveSfxVolume(): number {
    if (this.settings.muted || !this.settings.sfxEnabled) return 0;
    return clamp01(this.settings.masterVolume * this.settings.sfxVolume, 0);
  }

  private cancelRamp(): void {
    if (this.rampFrameId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rampFrameId);
      this.rampFrameId = null;
    }
  }

  private rampBgmVolume(targetVol: number, durationMs = 280): void {
    this.cancelRamp();
    const el = this.bgmEl;
    if (!el) return;
    if (typeof performance === 'undefined' || typeof requestAnimationFrame === 'undefined' || targetVol <= 0) {
      el.volume = targetVol;
      return;
    }
    const startVol = Math.min(el.volume, targetVol);
    const startTs = performance.now();
    const step = (now: number) => {
      if (this.bgmEl !== el) return;
      const t = Math.min(1, (now - startTs) / durationMs);
      el.volume = startVol + (targetVol - startVol) * t;
      if (t < 1) {
        this.rampFrameId = requestAnimationFrame(step);
      } else {
        this.rampFrameId = null;
      }
    };
    this.rampFrameId = requestAnimationFrame(step);
  }

  private getTargetTrackUrl(): string | null {
    if (this.scene === 'LOBBY') return lobbyMusicUrl;
    if (this.scene === 'GAME') {
      if (GAME_TRACK_URLS.length === 0) return null;
      return GAME_TRACK_URLS[this.gameTrackIdx % GAME_TRACK_URLS.length]!;
    }
    return null;
  }

  private syncBgm(fromUnlock = false): void {
    if (!this.hasAudioApi()) return;

    const targetUrl = this.getTargetTrackUrl();
    const targetVol = this.getEffectiveMusicVolume();

    if (!targetUrl || targetVol <= 0) {
      this.cancelRamp();
      if (this.bgmEl && !this.bgmEl.paused) {
        this.bgmEl.pause();
      }
      return;
    }

    const urlChanged = this.bgmUrl !== targetUrl || !this.bgmEl;
    if (urlChanged) {
      this.cancelRamp();
      if (this.bgmEl) {
        this.bgmEl.pause();
        this.bgmEl.onended = null;
      }
      const nextEl = new Audio(targetUrl);
      nextEl.preload = 'auto';
      nextEl.loop = this.scene === 'LOBBY' || GAME_TRACK_URLS.length <= 1;
      nextEl.volume = 0;
      nextEl.onended = () => {
        if (this.scene === 'GAME' && GAME_TRACK_URLS.length > 1) {
          this.gameTrackIdx = (this.gameTrackIdx + 1) % GAME_TRACK_URLS.length;
          this.syncBgm();
        }
      };
      this.bgmEl = nextEl;
      this.bgmUrl = targetUrl;
    }

    const el = this.bgmEl!;
    if (el.paused || urlChanged || fromUnlock) {
      if (el.paused) {
        el.volume = 0;
      }
      el.play()
        .then(() => {
          this.unlocked = true;
          this.rampBgmVolume(this.getEffectiveMusicVolume(), 280);
        })
        .catch(() => {
          // Will play automatically on first pointerdown/keydown unlock
        });
    } else {
      el.volume = targetVol;
    }
  }

  getSettings(): AudioSettings {
    return { ...this.settings };
  }

  updateSettings(partial: Partial<AudioSettings>): AudioSettings {
    const next: AudioSettings = {
      masterVolume: clamp01(partial.masterVolume ?? this.settings.masterVolume, this.settings.masterVolume),
      musicVolume: clamp01(partial.musicVolume ?? this.settings.musicVolume, this.settings.musicVolume),
      sfxVolume: clamp01(partial.sfxVolume ?? this.settings.sfxVolume, this.settings.sfxVolume),
      musicEnabled:
        typeof partial.musicEnabled === 'boolean'
          ? partial.musicEnabled
          : this.settings.musicEnabled,
      sfxEnabled:
        typeof partial.sfxEnabled === 'boolean'
          ? partial.sfxEnabled
          : this.settings.sfxEnabled,
      muted: typeof partial.muted === 'boolean' ? partial.muted : this.settings.muted,
    };
    this.settings = next;
    saveAudioSettings(next);
    if (this.getEffectiveSfxVolume() <= 0) {
      this.stopAllSfx();
    }
    this.syncBgm();
    return { ...next };
  }

  setScene(scene: MusicScene): void {
    this.bindAutoplayUnlock();
    if (this.scene === scene) {
      this.syncBgm();
      return;
    }
    this.scene = scene;
    this.syncBgm();
  }

  getTrackInfo(): { index: number; total: number } {
    const total = GAME_TRACK_URLS.length;
    return {
      index: total > 0 ? this.gameTrackIdx % total : 0,
      total,
    };
  }

  nextGameTrack(): void {
    if (GAME_TRACK_URLS.length <= 1) return;
    this.gameTrackIdx = (this.gameTrackIdx + 1) % GAME_TRACK_URLS.length;
    if (this.scene === 'GAME') {
      this.syncBgm();
    }
  }

  private stopSfxVoice(kind: SfxKind): void {
    const existing = this.activeSfxVoices.get(kind);
    if (existing) {
      existing.stop();
    }
  }

  private stopAllSfx(): void {
    for (const voice of [...this.activeSfxVoices.values()]) {
      voice.stop();
    }
  }

  private playSfxBuffer(
    kind: SfxKind,
    clip: SfxClipConfig,
    buffer: AudioBuffer,
    vol: number,
  ): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    this.stopSfxVoice(kind);

    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const gainNode = ctx.createGain();
      const start = Math.min(Math.max(0, clip.startSec), Math.max(0, buffer.duration - 0.05));
      const dur = Math.max(0.05, Math.min(clip.durationSec, buffer.duration - start));
      const t0 = ctx.currentTime;
      const peak = clamp01(vol * clip.gain, vol);
      const fadeIn = Math.min(clip.fadeInSec, dur * 0.25);
      const fadeOut = Math.min(clip.fadeOutSec, dur * 0.45);
      const fadeOutStart = Math.max(t0 + fadeIn, t0 + dur - fadeOut);

      gainNode.gain.setValueAtTime(0.0001, t0);
      gainNode.gain.linearRampToValueAtTime(Math.max(0.0001, peak), t0 + fadeIn);
      gainNode.gain.setValueAtTime(Math.max(0.0001, peak), fadeOutStart);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      source.connect(gainNode);
      gainNode.connect(ctx.destination);

      let cleaned = false;
      const voice = {
        priority: clip.priority,
        stop: () => {
          if (cleaned) return;
          cleaned = true;
          if (this.activeSfxVoices.get(kind) === voice) {
            this.activeSfxVoices.delete(kind);
          }
          try {
            const now = ctx.currentTime;
            gainNode.gain.cancelScheduledValues(now);
            gainNode.gain.setValueAtTime(Math.max(0.0001, gainNode.gain.value), now);
            gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
            source.stop(now + 0.03);
          } catch {
            // ignore if source already stopped
          }
        },
      };

      source.onended = () => {
        if (cleaned) return;
        cleaned = true;
        if (this.activeSfxVoices.get(kind) === voice) {
          this.activeSfxVoices.delete(kind);
        }
        try {
          source.disconnect();
          gainNode.disconnect();
        } catch {
          // ignore disconnect errors
        }
      };

      this.activeSfxVoices.set(kind, voice);
      source.start(t0, start, dur);
    } catch {
      // ignore Web Audio playback edge cases
    }
  }

  private playSfxHtmlFallback(kind: SfxKind, clip: SfxClipConfig, vol: number): void {
    if (!this.hasAudioApi()) return;

    this.stopSfxVoice(kind);

    try {
      const el = new Audio(clip.url);
      el.preload = 'auto';
      el.volume = clamp01(vol * clip.gain, vol);

      let stopped = false;
      let stopTimerId: number | null = null;
      let onMeta: (() => void) | null = null;

      const cleanup = () => {
        if (stopped) return;
        stopped = true;
        if (stopTimerId !== null && typeof window !== 'undefined') {
          window.clearTimeout(stopTimerId);
          stopTimerId = null;
        }
        if (onMeta) {
          el.removeEventListener('loadedmetadata', onMeta);
          onMeta = null;
        }
        el.onended = null;
        try {
          el.pause();
        } catch {
          // ignore pause errors
        }
        if (this.activeSfxVoices.get(kind) === voice) {
          this.activeSfxVoices.delete(kind);
        }
      };

      const voice = {
        priority: clip.priority,
        stop: cleanup,
      };
      this.activeSfxVoices.set(kind, voice);
      el.onended = cleanup;

      const startPlayback = () => {
        if (stopped) return;
        if (clip.startSec > 0) {
          try {
            el.currentTime = clip.startSec;
          } catch {
            // ignore seek errors if media is not seekable yet
          }
        }
        el.play()
          .then(() => {
            if (stopped) {
              el.pause();
              return;
            }
            if (typeof window !== 'undefined') {
              stopTimerId = window.setTimeout(cleanup, Math.round(clip.durationSec * 1000));
            }
          })
          .catch(() => {
            cleanup();
          });
      };

      if (clip.startSec > 0 && el.readyState < 1) {
        onMeta = () => {
          onMeta = null;
          startPlayback();
        };
        el.addEventListener('loadedmetadata', onMeta, { once: true });
      } else {
        startPlayback();
      }
    } catch {
      // ignore invalid audio constructor edge cases
    }
  }

  playSfx(kind: SfxKind, options?: PlaySfxOptions): void {
    if (!this.hasAudioApi()) return;
    const vol = this.getEffectiveSfxVolume();
    if (vol <= 0) return;

    const clip = SFX_CLIPS[kind];
    const now = Date.now();
    const ignoreCooldown = Boolean(options?.ignoreCooldown);

    if (!ignoreCooldown) {
      const last = this.lastSfxPlayedAt[kind] ?? 0;
      if (now - last < clip.cooldownMs) return;
      if (clip.isUi) {
        // Stop any other active UI click voice so rapid clicks stay crisp and never stack
        for (const activeKind of [...this.activeSfxVoices.keys()]) {
          if (SFX_CLIPS[activeKind].isUi) {
            this.stopSfxVoice(activeKind);
          }
        }
      } else {
        if (this.activeSfxVoices.has(kind)) return;
        if (now - this.lastAnySfxAt < GLOBAL_SFX_MIN_GAP_MS && clip.priority <= this.lastAnySfxPriority) {
          return;
        }
      }
    } else if (this.activeSfxVoices.has(kind)) {
      this.stopSfxVoice(kind);
    }

    if (!clip.isUi && this.activeSfxVoices.size >= MAX_CONCURRENT_SFX) {
      let lowestEntry: [SfxKind, { priority: number; stop: () => void }] | null = null;
      for (const entry of this.activeSfxVoices.entries()) {
        if (!SFX_CLIPS[entry[0]].isUi && (!lowestEntry || entry[1].priority < lowestEntry[1].priority)) {
          lowestEntry = entry;
        }
      }
      if (lowestEntry && (clip.priority > lowestEntry[1].priority || ignoreCooldown)) {
        lowestEntry[1].stop();
      } else {
        return;
      }
    }

    this.lastSfxPlayedAt[kind] = now;
    if (!clip.isUi) {
      this.lastAnySfxAt = now;
      this.lastAnySfxPriority = clip.priority;
    }

    const ctx = this.getAudioContext();
    const cachedBuffer = this.sfxBuffers[kind];
    if (ctx && cachedBuffer) {
      if (ctx.state === 'suspended') {
        ctx
          .resume()
          .then(() => {
            const latestVol = this.getEffectiveSfxVolume();
            if (latestVol > 0) {
              this.playSfxBuffer(kind, clip, cachedBuffer, latestVol);
            }
          })
          .catch(() => {
            // ignore resume errors
          });
      } else {
        this.playSfxBuffer(kind, clip, cachedBuffer, vol);
      }
      return;
    }

    void this.ensureSfxBuffer(kind);
    this.playSfxHtmlFallback(kind, clip, vol);
  }
}

export const audioManager = new AudioManager();

export function playSfxForEvents(events: RedactedEvent[]): void {
  if (events.length === 0) return;

  let bestKind: SfxKind | null = null;
  let bestPriority = -1;

  const consider = (kind: SfxKind) => {
    const priority = SFX_CLIPS[kind].priority;
    if (priority > bestPriority) {
      bestPriority = priority;
      bestKind = kind;
    }
  };

  for (const ev of events) {
    if (
      ev.type === 'TURN_STARTED' ||
      ev.type === 'EYRIE_LEADER_CHOSEN' ||
      ev.type === 'EYRIE_TURMOIL' ||
      ev.type === 'WA_REVOLT' ||
      ev.type === 'GAME_WON'
    ) {
      consider('turnChime');
    } else if (ev.type === 'DICE_ROLLED') {
      consider('diceRoll');
    } else if (
      ev.type === 'CARD_CRAFTED' ||
      ev.type === 'CARDS_DRAWN' ||
      ev.type === 'AMBUSH_PLAYED' ||
      ev.type === 'OUTRAGE_CARD_GIVEN' ||
      ev.type === 'EYRIE_DECREE_ADDED' ||
      ev.type === 'DOMINANCE_ACTIVATED' ||
      ev.type === 'DOMINANCE_TAKEN' ||
      ev.type === 'FIELD_HOSPITALS_USED' ||
      ev.type === 'BATTLE_MITIGATION_USED'
    ) {
      consider('cardFlip');
    } else if (ev.type === 'PIECES_MOVED') {
      consider('woodMove');
    } else if (
      ev.type === 'WARRIORS_PLACED' ||
      ev.type === 'BUILDING_PLACED' ||
      ev.type === 'TOKEN_PLACED' ||
      ev.type === 'WA_SYMPATHY_SPREAD' ||
      ev.type === 'WA_ORGANIZED' ||
      ev.type === 'RUIN_EXPLORED'
    ) {
      consider('woodPlace');
    }
  }

  if (bestKind) {
    audioManager.playSfx(bestKind);
  }
}
