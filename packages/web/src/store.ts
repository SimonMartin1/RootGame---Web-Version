import { create } from 'zustand';
import type {
  CardId,
  ClearingId,
  CreateGameConfig,
  DecisionInput,
  FactionId,
  LegalInputs,
  LocationId,
  PlayerId,
  PlayerView,
  RedactedEvent,
} from '@root/engine';
import type { CreateGameRequest, ServerMessage } from '@root/shared';
import {
  createAuthSession,
  createOnlineGame,
  getMe,
  getSavedAuthToken,
  joinOnlineGame,
  saveAuthToken,
  type OnlineUser,
} from './apiClient.js';
import { LocalHotSeatTransport, type ViewerMode } from './localHotSeatTransport.js';
import type { GameTransport } from './transport.js';
import {
  extractPlaybackUpdates,
  type AnimationSpeed,
  type BattleOverlayState,
  type FloatingDelta,
  type LastActionFocus,
  type PlaybackBeat,
} from './ui/playback.js';
import { audioManager, playSfxForEvents, type AudioSettings } from './ui/audio.js';
import { WebSocketTransport } from './webSocketTransport.js';

export type UiLayoutMode = 'NORMAL' | 'COMPACT' | 'FOCUS';

const LAYOUT_STORAGE_KEY = 'root_ui_layout_mode';
const BEGINNER_ASSISTANT_STORAGE_KEY = 'root_beginner_assistant_enabled';

function loadBeginnerAssistantEnabled(): boolean {
  try {
    return globalThis.localStorage?.getItem(BEGINNER_ASSISTANT_STORAGE_KEY) !== 'false';
  } catch { return true; }
}
const ONLINE_GAME_STORAGE_KEY = 'root_active_online_game';

function saveOnlineGame(code: string, asSpectator: boolean): void {
  try {
    globalThis.localStorage?.setItem(ONLINE_GAME_STORAGE_KEY, JSON.stringify({ code, asSpectator }));
  } catch { /* ignore storage errors */ }
}

function loadOnlineGame(): { code: string; asSpectator: boolean } | null {
  try {
    const raw = globalThis.localStorage?.getItem(ONLINE_GAME_STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { code?: unknown; asSpectator?: unknown };
    return typeof saved.code === 'string' && saved.code.length > 0
      ? { code: saved.code, asSpectator: saved.asSpectator === true }
      : null;
  } catch { return null; }
}

function clearSavedOnlineGame(): void {
  try { globalThis.localStorage?.removeItem(ONLINE_GAME_STORAGE_KEY); } catch { /* ignore */ }
}

function loadInitialLayoutMode(): UiLayoutMode {
  try {
    const saved = globalThis.localStorage?.getItem(LAYOUT_STORAGE_KEY);
    if (saved === 'NORMAL' || saved === 'COMPACT' || saved === 'FOCUS') return saved;
  } catch {
    // ignore storage errors in restricted environments
  }
  return 'NORMAL';
}

function saveLayoutMode(mode: UiLayoutMode) {
  try {
    globalThis.localStorage?.setItem(LAYOUT_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export interface ChatItem {
  id: string;
  senderName: string;
  faction: FactionId | null;
  role: 'PLAYER' | 'SPECTATOR';
  text: string;
  ts: number;
}

export interface StartGameUiConfig {
  seed: string;
  players: CreateGameConfig['players'];
  privacyCurtainEnabled: boolean;
  turnTimerSeconds: number | null;
}

export interface RevealedHandOverlayState {
  id: string;
  ownerId: PlayerId;
  ownerFaction: FactionId;
  viewerTargetId: PlayerId;
  viewerFaction: FactionId;
  cardIds: CardId[];
  source: 'CODEBREAKERS' | 'OUTRAGE';
}

export type LobbyStatePayload = Extract<ServerMessage, { type: 'LOBBY_STATE' }>;

interface GameUiStore {
  mode: 'HOTSEAT' | 'ONLINE';
  transport: GameTransport | null;
  wsTransport: WebSocketTransport | null;
  hotSeatTransport: LocalHotSeatTransport | null;
  unsubscribe: (() => void) | null;

  view: PlayerView | null;
  legalInputs: LegalInputs | null;
  seq: number;
  irreversibleSeq: number;
  canUndoToSeq: number | null;
  events: RedactedEvent[];

  // Hot-seat state
  viewerMode: ViewerMode;
  privacyCurtainEnabled: boolean;
  curtainRevealedForPlayerId: PlayerId | null;

  // Online state
  onlineUser: OnlineUser | null;
  onlineRole: 'PLAYER' | 'SPECTATOR';
  onlinePlayerId: PlayerId | null;
  onlineIsHost: boolean;
  onlineGameId: string | null;
  onlineCode: string | null;
  lobbyState: LobbyStatePayload | null;
  connectedPlayerIds: PlayerId[];
  spectatorCount: number;
  wsConnected: boolean;

  // Timer, Chat & UI Inspection
  turnTimerSeconds: number | null;
  timerDeadlineAt: string | null;
  remainingSeconds: number | null;
  timerPaused: boolean;
  errorBanner: string | null;
  chatMessages: ChatItem[];
  inspectedFaction: FactionId | null;
  factionBoardModal: FactionId | null;
  showDiscardModal: boolean;
  beginnerAssistantEnabled: boolean;

  // Collapsible Layout Modes & Clearing Highlight
  layoutMode: UiLayoutMode;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  handPinnedOpen: boolean;
  matStateOverride: 'expanded' | 'peek' | null;
  highlightedClearingId: ClearingId | null;
  hoveredLocationId: LocationId | null;
  hoveredSetupOptionId: string | null;
  setLayoutMode: (mode: UiLayoutMode) => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
  toggleHandPinned: () => void;
  toggleMatState: (currentEffective: 'expanded' | 'peek') => void;
  flashClearingHighlight: (clearingId: ClearingId) => void;
  setHoveredLocationId: (locationId: LocationId | null) => void;
  setHoveredSetupOptionId: (optionId: string | null) => void;

  // Unified Card Selection
  selectedCardIds: string[];
  toggleSelectedCard: (cardId: string, max: number) => void;
  clearSelectedCards: () => void;

  // Audio Settings
  audioSettings: AudioSettings;
  updateAudioSettings: (partial: Partial<AudioSettings>) => void;

  // Event-Driven Tiered Playback Queue
  animationSpeed: AnimationSpeed;
  playbackQueue: PlaybackBeat[];
  activeBeat: PlaybackBeat | null;
  floatingDeltas: FloatingDelta[];
  battleOverlay: BattleOverlayState | null;
  revealedHandOverlay: RevealedHandOverlayState | null;
  lastActionFocus: LastActionFocus | null;
  lastBotStepped: boolean;
  setAnimationSpeed: (speed: AnimationSpeed) => void;
  advanceBeat: () => void;
  skipPlayback: () => void;
  dismissBattleOverlay: () => void;
  dismissRevealedHandOverlay: () => void;

  initAuth: () => Promise<void>;
  authenticateFriend: (username: string, recoveryCode?: string) => Promise<void>;
  logoutFriend: () => void;
  createAndConnectOnlineGame: (req: CreateGameRequest) => Promise<void>;
  joinAndConnectOnlineGame: (code: string, asSpectator?: boolean) => Promise<void>;
  selectOnlineFaction: (faction: FactionId | null) => void;
  toggleOnlineReady: (ready: boolean) => void;
  startOnlineGame: () => void;
  sendChat: (text: string) => void;
  setInspectedFaction: (faction: FactionId | null) => void;
  openFactionBoardModal: (faction: FactionId) => void;
  closeFactionBoardModal: () => void;
  setShowDiscardModal: (open: boolean) => void;
  setBeginnerAssistantEnabled: (enabled: boolean) => void;

  startHotSeatGame: (cfg: StartGameUiConfig) => void;
  submitDecision: (input: DecisionInput) => void;
  undo: () => void;
  stepBot: () => void;
  setViewerMode: (mode: ViewerMode) => void;
  setPrivacyCurtainEnabled: (enabled: boolean) => void;
  revealCurtain: () => void;
  toggleTimerPause: () => void;
  tickTimer: () => void;
  clearError: () => void;
  resetToLobby: () => void;
}

let playbackTimerId: ReturnType<typeof setTimeout> | null = null;
let battleCloseTimerId: ReturnType<typeof setTimeout> | null = null;
let clearingHighlightTimerId: ReturnType<typeof setTimeout> | null = null;

function clearPlaybackTimers() {
  if (playbackTimerId !== null) {
    clearTimeout(playbackTimerId);
    playbackTimerId = null;
  }
  if (battleCloseTimerId !== null) {
    clearTimeout(battleCloseTimerId);
    battleCloseTimerId = null;
  }
  if (clearingHighlightTimerId !== null) {
    clearTimeout(clearingHighlightTimerId);
    clearingHighlightTimerId = null;
  }
}

function advancePlayback(
  set: (partial: Partial<GameUiStore> | ((s: GameUiStore) => Partial<GameUiStore>)) => void,
  get: () => GameUiStore,
) {
  const { playbackQueue, animationSpeed } = get();
  if (playbackQueue.length === 0 || animationSpeed === 'SKIP') {
    playbackTimerId = null;
    set({
      playbackQueue: [],
      activeBeat: null,
      floatingDeltas: [],
    });
    return;
  }

  const [nextBeat, ...rest] = playbackQueue;
  const factor = animationSpeed === '2x' ? 0.5 : 1;
  const delayMs = Math.max(140, Math.round(nextBeat!.durationMs * factor));

  set({
    activeBeat: nextBeat!,
    playbackQueue: rest,
    floatingDeltas: nextBeat!.tier === 'T4' ? nextBeat!.deltas : [],
  });

  playbackTimerId = setTimeout(() => {
    playbackTimerId = null;
    advancePlayback(set, get);
  }, delayMs);
}

function attachMessageHandler(
  set: (partial: Partial<GameUiStore> | ((s: GameUiStore) => Partial<GameUiStore>)) => void,
  get: () => GameUiStore,
) {
  return (msg: ServerMessage) => {
    if (msg.type === 'SESSION_OK') {
      set({
        onlineRole: msg.role,
        onlinePlayerId: msg.playerId,
        onlineIsHost: msg.isHost,
      });
    } else if (msg.type === 'PLAYER_PRESENCE') {
      set({
        connectedPlayerIds: msg.connectedPlayerIds,
        spectatorCount: msg.spectatorCount,
      });
    } else if (msg.type === 'LOBBY_STATE') {
      set({
        lobbyState: msg,
        turnTimerSeconds: msg.turnTimer?.enabled ? msg.turnTimer.secondsPerTurn : null,
      });
    } else if (msg.type === 'STATE_SYNC') {
      clearPlaybackTimers();
      set({
        lobbyState: null,
        view: msg.view,
        legalInputs: msg.legalInputs,
        seq: msg.seq,
        irreversibleSeq: msg.irreversibleSeq,
        canUndoToSeq: msg.canUndoToSeq,
        events: msg.missedEvents.slice(-140),
        timerDeadlineAt: msg.timerState.deadlineAt,
        remainingSeconds: msg.timerState.remainingSeconds ?? get().turnTimerSeconds,
        errorBanner: null,
        selectedCardIds: [],
        playbackQueue: [],
        activeBeat: null,
        floatingDeltas: [],
        battleOverlay: null,
        revealedHandOverlay: null,
        lastActionFocus: null,
        lastBotStepped: false,
        inspectedFaction: null,
        matStateOverride: null,
        hoveredLocationId: null,
        hoveredSetupOptionId: null,
      });
    } else if (msg.type === 'ACTION_APPLIED') {
      const prevView = get().view;
      const prevDecider =
        prevView?.pendingDecision?.playerId ??
        prevView?.turn.order[prevView.turn.activePlayerIndex] ??
        null;
      const nextDecider =
        msg.view.pendingDecision?.playerId ??
        msg.view.turn.order[msg.view.turn.activePlayerIndex] ??
        null;
      const deciderChanged = prevDecider !== nextDecider;

      const prevActive = prevView?.pendingDecision?.playerId ?? null;
      const nextActive = msg.view.pendingDecision?.playerId ?? null;
      const activeChanged = prevActive !== nextActive;

      const speed = get().animationSpeed;
      const omitCinematic = get().lastBotStepped && speed === '2x';

      const { beats, nextBattle, lastActionFocus } = extractPlaybackUpdates(
        msg.view,
        msg.events,
        get().battleOverlay,
        omitCinematic,
        {
          deciderId: prevDecider,
          reason: prevView?.pendingDecision?.reason ?? null,
        },
      );

      if (battleCloseTimerId !== null) {
        clearTimeout(battleCloseTimerId);
        battleCloseTimerId = null;
      }

      if (nextBattle && nextBattle.finished) {
        const closeDelay = speed === 'SKIP' ? 0 : speed === '2x' ? 1300 : 2600;
        if (closeDelay > 0) {
          battleCloseTimerId = setTimeout(() => {
            battleCloseTimerId = null;
            set({ battleOverlay: null });
          }, closeDelay);
        }
      }

      const revealedEvents = msg.events.filter(
        (e): e is Extract<RedactedEvent, { type: 'HAND_REVEALED' }> =>
          e.type === 'HAND_REVEALED' &&
          e.cardIds !== undefined &&
          (!get().lastBotStepped || e.viewerTargetId === msg.view.viewerId),
      );
      const latestReveal =
        revealedEvents.length > 0 ? revealedEvents[revealedEvents.length - 1]! : null;
      const nextRevealedHand: RevealedHandOverlayState | null = latestReveal
        ? {
            id: `reveal-${latestReveal.seq}-${latestReveal.ownerId}`,
            ownerId: latestReveal.ownerId,
            ownerFaction: msg.view.players[latestReveal.ownerId]?.faction ?? 'MARQUISE',
            viewerTargetId: latestReveal.viewerTargetId,
            viewerFaction: msg.view.players[latestReveal.viewerTargetId]?.faction ?? 'MARQUISE',
            cardIds: [...latestReveal.cardIds!],
            source: msg.events.some(
              (e) => e.type === 'CARDS_DRAWN' && e.destination === 'SUPPORTERS',
            )
              ? 'OUTRAGE'
              : 'CODEBREAKERS',
          }
        : null;

      set((state) => ({
        view: msg.view,
        legalInputs: msg.legalInputs,
        seq: msg.seq,
        irreversibleSeq: msg.irreversibleSeq,
        canUndoToSeq: msg.canUndoToSeq,
        events: [...state.events, ...msg.events].slice(-140),
        timerDeadlineAt: msg.timerState.deadlineAt,
        remainingSeconds:
          msg.timerState.remainingSeconds ??
          (activeChanged ? state.turnTimerSeconds : state.remainingSeconds),
        errorBanner: null,
        curtainRevealedForPlayerId: activeChanged ? null : state.curtainRevealedForPlayerId,
        selectedCardIds: [],
        hoveredLocationId: null,
        hoveredSetupOptionId: null,
        inspectedFaction: deciderChanged ? null : state.inspectedFaction,
        matStateOverride: deciderChanged ? null : state.matStateOverride,
        lastBotStepped: false,
        battleOverlay: speed === 'SKIP' && nextBattle?.finished ? null : nextBattle,
        revealedHandOverlay:
          nextRevealedHand ?? (deciderChanged ? null : state.revealedHandOverlay),
        lastActionFocus: lastActionFocus ?? state.lastActionFocus,
        playbackQueue: speed === 'SKIP' ? [] : [...state.playbackQueue, ...beats],
        activeBeat: speed === 'SKIP' ? null : state.activeBeat,
        floatingDeltas: speed === 'SKIP' ? [] : state.floatingDeltas,
      }));

      if (nextRevealedHand) {
        audioManager.playSfx('cardFlip');
      }

      if (speed !== 'SKIP' && beats.length > 0 && playbackTimerId === null && !get().activeBeat) {
        advancePlayback(set, get);
      }
      playSfxForEvents(msg.events);
    } else if (msg.type === 'UNDO_APPLIED') {
      clearPlaybackTimers();
      set((state) => ({
        view: msg.view,
        legalInputs: msg.legalInputs,
        seq: msg.seq,
        irreversibleSeq: msg.irreversibleSeq,
        canUndoToSeq: msg.canUndoToSeq,
        events: state.events.filter((e) => e.seq <= msg.seq),
        timerDeadlineAt: msg.timerState.deadlineAt,
        remainingSeconds: msg.timerState.remainingSeconds,
        errorBanner: null,
        selectedCardIds: [],
        playbackQueue: [],
        activeBeat: null,
        floatingDeltas: [],
        battleOverlay: null,
        revealedHandOverlay: null,
        lastActionFocus: null,
        lastBotStepped: false,
        inspectedFaction: null,
        matStateOverride: null,
        hoveredLocationId: null,
        hoveredSetupOptionId: null,
      }));
    } else if (msg.type === 'TIMER_EXPIRED') {
      set({
        remainingSeconds: 0,
        errorBanner: `Se acabó el tiempo de turno para ${
          get().view?.players[msg.timedOutPlayerId]?.faction ?? msg.timedOutPlayerId
        }.`,
      });
    } else if (msg.type === 'CHAT_MESSAGE') {
      set((state) => ({
        chatMessages: [
          ...state.chatMessages,
          {
            id: msg.id,
            senderName: msg.senderName,
            faction: msg.faction,
            role: msg.role,
            text: msg.text,
            ts: msg.ts,
          },
        ].slice(-80),
      }));
    } else if (msg.type === 'ACTION_REJECTED') {
      set({ errorBanner: msg.message });
    }
  };
}

const initialLayoutMode = loadInitialLayoutMode();

export const useGameStore = create<GameUiStore>((set, get) => ({
  mode: 'HOTSEAT',
  transport: null,
  wsTransport: null,
  hotSeatTransport: null,
  unsubscribe: null,

  view: null,
  legalInputs: null,
  seq: 0,
  irreversibleSeq: 0,
  canUndoToSeq: null,
  events: [],

  viewerMode: 'AUTO',
  privacyCurtainEnabled: false,
  curtainRevealedForPlayerId: null,

  onlineUser: null,
  onlineRole: 'PLAYER',
  onlinePlayerId: null,
  onlineIsHost: false,
  onlineGameId: null,
  onlineCode: null,
  lobbyState: null,
  connectedPlayerIds: [],
  spectatorCount: 0,
  wsConnected: false,

  turnTimerSeconds: null,
  timerDeadlineAt: null,
  remainingSeconds: null,
  timerPaused: false,
  errorBanner: null,
  chatMessages: [],
  inspectedFaction: null,
  factionBoardModal: null,
  showDiscardModal: false,
  beginnerAssistantEnabled: loadBeginnerAssistantEnabled(),

  layoutMode: initialLayoutMode,
  leftCollapsed: initialLayoutMode !== 'NORMAL',
  rightCollapsed: initialLayoutMode !== 'NORMAL',
  handPinnedOpen: false,
  matStateOverride: null,
  highlightedClearingId: null,
  hoveredLocationId: null,
  hoveredSetupOptionId: null,
  setLayoutMode(layoutMode) {
    saveLayoutMode(layoutMode);
    set({
      layoutMode,
      leftCollapsed: layoutMode !== 'NORMAL',
      rightCollapsed: layoutMode !== 'NORMAL',
    });
  },
  toggleLeftPanel() {
    set((s) => ({ leftCollapsed: !s.leftCollapsed }));
  },
  toggleRightPanel() {
    set((s) => ({ rightCollapsed: !s.rightCollapsed }));
  },
  toggleHandPinned() {
    set((s) => ({ handPinnedOpen: !s.handPinnedOpen }));
  },
  toggleMatState(currentEffective) {
    set({ matStateOverride: currentEffective === 'expanded' ? 'peek' : 'expanded' });
  },
  flashClearingHighlight(clearingId) {
    if (clearingHighlightTimerId !== null) {
      clearTimeout(clearingHighlightTimerId);
    }
    set({ highlightedClearingId: clearingId });
    clearingHighlightTimerId = setTimeout(() => {
      clearingHighlightTimerId = null;
      set({ highlightedClearingId: null });
    }, 2200);
  },
  setHoveredLocationId(locationId) {
    set({ hoveredLocationId: locationId });
  },
  setHoveredSetupOptionId(optionId) {
    set({ hoveredSetupOptionId: optionId });
  },

  selectedCardIds: [],
  toggleSelectedCard(cardId, max) {
    set((state) => {
      const prev = state.selectedCardIds;
      if (prev.includes(cardId)) {
        return { selectedCardIds: prev.filter((id) => id !== cardId) };
      }
      if (max === 1) {
        return { selectedCardIds: [cardId] };
      }
      if (prev.length >= max) {
        return { selectedCardIds: prev };
      }
      return { selectedCardIds: [...prev, cardId] };
    });
  },
  clearSelectedCards() {
    set({ selectedCardIds: [] });
  },

  audioSettings: audioManager.getSettings(),
  updateAudioSettings(partial) {
    const next = audioManager.updateSettings(partial);
    set({ audioSettings: next });
  },

  animationSpeed: '1x',
  playbackQueue: [],
  activeBeat: null,
  floatingDeltas: [],
  battleOverlay: null,
  revealedHandOverlay: null,
  lastActionFocus: null,
  lastBotStepped: false,
  setAnimationSpeed(speed) {
    if (speed === 'SKIP') {
      if (playbackTimerId !== null) {
        clearTimeout(playbackTimerId);
        playbackTimerId = null;
      }
      set({
        animationSpeed: speed,
        playbackQueue: [],
        activeBeat: null,
        floatingDeltas: [],
      });
      return;
    }
    set({ animationSpeed: speed });
  },
  advanceBeat() {
    if (playbackTimerId !== null) {
      clearTimeout(playbackTimerId);
      playbackTimerId = null;
    }
    advancePlayback(set, get);
  },
  skipPlayback() {
    if (playbackTimerId !== null) {
      clearTimeout(playbackTimerId);
      playbackTimerId = null;
    }
    set({
      playbackQueue: [],
      activeBeat: null,
      floatingDeltas: [],
    });
  },
  dismissBattleOverlay() {
    if (battleCloseTimerId !== null) {
      clearTimeout(battleCloseTimerId);
      battleCloseTimerId = null;
    }
    set({ battleOverlay: null });
  },
  dismissRevealedHandOverlay() {
    set({ revealedHandOverlay: null });
  },

  async initAuth() {
    const user = await getMe();
    if (user) set({ onlineUser: user });
    const savedGame = loadOnlineGame();
    if (user && savedGame) {
      try {
        await get().joinAndConnectOnlineGame(savedGame.code, savedGame.asSpectator);
      } catch {
        clearSavedOnlineGame();
      }
    }
  },

  async authenticateFriend(username, recoveryCode) {
    const { user } = await createAuthSession(username, recoveryCode);
    set({ onlineUser: user, errorBanner: null });
  },

  logoutFriend() {
    saveAuthToken(null);
    get().resetToLobby();
    set({ onlineUser: null });
  },

  async createAndConnectOnlineGame(req) {
    get().resetToLobby();
    const created = await createOnlineGame(req);
    const ws = new WebSocketTransport({
      gameId: created.gameId,
      token: getSavedAuthToken(),
      asSpectator: false,
      onConnectionChange: (wsConnected) => set({ wsConnected }),
    });
    const unsub = ws.subscribe(attachMessageHandler(set, get));
    set({
      mode: 'ONLINE',
      transport: ws,
      wsTransport: ws,
      unsubscribe: unsub,
      onlineGameId: created.gameId,
      onlineCode: created.code,
      onlineRole: 'PLAYER',
      onlinePlayerId: created.playerId,
      onlineIsHost: true,
      turnTimerSeconds: req.turnTimer?.enabled ? req.turnTimer.secondsPerTurn : null,
      errorBanner: null,
    });
    saveOnlineGame(created.code, false);
  },

  async joinAndConnectOnlineGame(code, asSpectator = false) {
    get().resetToLobby();
    const joined = await joinOnlineGame(code, asSpectator);
    const ws = new WebSocketTransport({
      gameId: joined.gameId,
      token: getSavedAuthToken(),
      asSpectator: joined.role === 'SPECTATOR',
      onConnectionChange: (wsConnected) => set({ wsConnected }),
    });
    const unsub = ws.subscribe(attachMessageHandler(set, get));
    set({
      mode: 'ONLINE',
      transport: ws,
      wsTransport: ws,
      unsubscribe: unsub,
      onlineGameId: joined.gameId,
      onlineCode: joined.code,
      onlineRole: joined.role,
      onlinePlayerId: joined.playerId,
      onlineIsHost: joined.isHost,
      errorBanner: null,
    });
    saveOnlineGame(joined.code, joined.role === 'SPECTATOR');
  },

  selectOnlineFaction(faction) {
    get().wsTransport?.selectFaction(faction);
  },

  toggleOnlineReady(ready) {
    get().wsTransport?.toggleReady(ready);
  },

  startOnlineGame() {
    get().wsTransport?.startGame();
  },

  sendChat(text) {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (get().mode === 'ONLINE' && get().wsTransport) {
      get().wsTransport!.sendChat(trimmed);
      return;
    }
    const v = get().view;
    const decider = v?.pendingDecision?.playerId ?? v?.turn.order[v.turn.activePlayerIndex];
    const faction = decider && v?.players[decider] ? v.players[decider]!.faction : null;
    set((s) => ({
      chatMessages: [
        ...s.chatMessages,
        {
          id: `local-${Date.now()}-${Math.random()}`,
          senderName: faction ? faction : 'Mesa',
          faction,
          role: 'PLAYER' as const,
          text: trimmed,
          ts: Date.now(),
        },
      ].slice(-80),
    }));
  },

  setInspectedFaction(faction) {
    set({ inspectedFaction: faction });
  },

  openFactionBoardModal(faction) {
    set({ factionBoardModal: faction });
  },

  closeFactionBoardModal() {
    set({ factionBoardModal: null });
  },

  setShowDiscardModal(open) {
    set({ showDiscardModal: open });
  },

  setBeginnerAssistantEnabled(enabled) {
    try {
      globalThis.localStorage?.setItem(BEGINNER_ASSISTANT_STORAGE_KEY, String(enabled));
    } catch { /* ignore storage errors */ }
    set({ beginnerAssistantEnabled: enabled });
  },

  startHotSeatGame(cfg) {
    get().resetToLobby();
    const transport = new LocalHotSeatTransport(
      {
        gameId: `hotseat-${Date.now()}`,
        seed: cfg.seed,
        players: cfg.players,
      },
      cfg.turnTimerSeconds,
    );

    const unsub = transport.subscribe(attachMessageHandler(set, get));
    set({
      mode: 'HOTSEAT',
      transport,
      hotSeatTransport: transport,
      unsubscribe: unsub,
      viewerMode: 'AUTO',
      privacyCurtainEnabled: cfg.privacyCurtainEnabled,
      curtainRevealedForPlayerId: null,
      turnTimerSeconds: cfg.turnTimerSeconds,
      remainingSeconds: cfg.turnTimerSeconds,
      timerPaused: false,
      errorBanner: null,
    });
  },

  submitDecision(input) {
    const { transport, seq } = get();
    if (!transport) return;
    set({
      lastActionFocus: null,
      selectedCardIds: [],
      hoveredLocationId: null,
      hoveredSetupOptionId: null,
      revealedHandOverlay: null,
      lastBotStepped: false,
    });
    transport.submitDecision(seq, input);
  },

  undo() {
    const { transport, seq, canUndoToSeq } = get();
    if (!transport || canUndoToSeq === null) return;
    transport.requestUndo(seq, canUndoToSeq);
  },

  stepBot() {
    set({ lastBotStepped: true });
    get().hotSeatTransport?.stepRandomBot();
  },

  setViewerMode(mode) {
    const hs = get().hotSeatTransport;
    if (!hs) return;
    set({ viewerMode: mode, curtainRevealedForPlayerId: null });
    hs.setViewerMode(mode);
  },

  setPrivacyCurtainEnabled(enabled) {
    set({ privacyCurtainEnabled: enabled, curtainRevealedForPlayerId: null });
  },

  revealCurtain() {
    const active = get().view?.pendingDecision?.playerId ?? null;
    set({ curtainRevealedForPlayerId: active });
  },

  toggleTimerPause() {
    set((s) => ({ timerPaused: !s.timerPaused }));
  },

  tickTimer() {
    const { mode, turnTimerSeconds, remainingSeconds, timerDeadlineAt, timerPaused, view } = get();
    if (view?.winner) return;
    if (mode === 'ONLINE') {
      if (!timerDeadlineAt) return;
      const secs = Math.max(0, Math.ceil((Date.parse(timerDeadlineAt) - Date.now()) / 1000));
      set({ remainingSeconds: secs });
      return;
    }
    if (turnTimerSeconds === null || remainingSeconds === null || timerPaused) return;
    if (remainingSeconds > 0) {
      set({ remainingSeconds: remainingSeconds - 1 });
    }
  },

  clearError() {
    set({ errorBanner: null });
  },

  resetToLobby() {
    clearSavedOnlineGame();
    clearPlaybackTimers();
    get().unsubscribe?.();
    get().wsTransport?.dispose();
    set({
      transport: null,
      wsTransport: null,
      hotSeatTransport: null,
      unsubscribe: null,
      view: null,
      legalInputs: null,
      seq: 0,
      irreversibleSeq: 0,
      canUndoToSeq: null,
      events: [],
      lobbyState: null,
      onlineGameId: null,
      onlineCode: null,
      connectedPlayerIds: [],
      spectatorCount: 0,
      wsConnected: false,
      timerDeadlineAt: null,
      errorBanner: null,
      chatMessages: [],
      inspectedFaction: null,
      factionBoardModal: null,
      showDiscardModal: false,
      matStateOverride: null,
      selectedCardIds: [],
      highlightedClearingId: null,
      hoveredLocationId: null,
      hoveredSetupOptionId: null,
      playbackQueue: [],
      activeBeat: null,
      floatingDeltas: [],
      battleOverlay: null,
      revealedHandOverlay: null,
      lastActionFocus: null,
      lastBotStepped: false,
    });
  },
}));
