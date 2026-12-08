import type {
  BuildingType,
  ClearingId,
  FactionId,
  HookId,
  LocationId,
  PlayerId,
  Suit,
  TokenType,
} from './ids.js';
import type { BattleContext, PendingTrigger, RemovalCause, RemovedPieceRecord } from './frames.js';
import type { GameState } from './state.js';

export type HookSource = 'BASE_RULE' | 'FACTION' | 'CARD';

export interface CanPlacePieceContext {
  state: GameState;
  actorPlayerId: PlayerId;
  actorFaction: FactionId;
  clearingId: ClearingId;
  pieceKind: 'WARRIOR' | 'BUILDING' | 'TOKEN';
  buildingType?: BuildingType;
  tokenType?: TokenType;
}

export interface RuleCalculationResult {
  counts: Record<PlayerId, number>;
  rulerId: PlayerId | null;
}

export interface MoveRulesResult {
  ignoresRule: boolean;
  canEnterForest: boolean;
  extraBootsCost: number;
}

export interface BattleParamsResult {
  skipAmbush: boolean;
  swapDiceToDefender: boolean;
  attackerDieCap: number;
  defenderDieCap: number;
  attackerAutoExtraHits: number;
  defenderAutoExtraHits: number;
}

export interface PhaseActionOption {
  id: string;
  label: string;
  hookId: HookId;
}

export interface HookEntry {
  id: HookId;
  source: HookSource;
  priority: number; // higher = higher precedence (CARD > FACTION > BASE_RULE)
  canPlacePiece?: (ctx: CanPlacePieceContext) => 'ALLOW' | 'FORBIDDEN';
  calculateRule?: (
    state: GameState,
    clearingId: ClearingId,
    counts: Record<PlayerId, number>,
    currentRuler: PlayerId | null,
  ) => PlayerId | null | undefined;
  modifyMoveRules?: (
    state: GameState,
    playerId: PlayerId,
    from: LocationId,
    to: LocationId,
    acc: MoveRulesResult,
  ) => MoveRulesResult;
  modifyCraftScore?: (
    state: GameState,
    crafterId: PlayerId,
    isItem: boolean,
    currentVp: number,
  ) => number;
  modifySpreadCost?: (
    state: GameState,
    clearingId: ClearingId,
    currentCost: number,
  ) => number;
  modifyBattleParams?: (
    state: GameState,
    ctx: BattleContext,
    acc: BattleParamsResult,
  ) => BattleParamsResult;
  getPhaseActions?: (
    state: GameState,
    playerId: PlayerId,
    phase: 'BIRDSONG' | 'DAYLIGHT' | 'EVENING',
  ) => PhaseActionOption[];
  onPhaseStart?: (
    state: GameState,
    phase: 'BIRDSONG' | 'DAYLIGHT' | 'EVENING',
  ) => PendingTrigger[];
  onPhaseEnd?: (
    state: GameState,
    phase: 'BIRDSONG' | 'DAYLIGHT' | 'EVENING',
  ) => PendingTrigger[];
  onAfterMove?: (
    state: GameState,
    moverPlayerId: PlayerId,
    from: LocationId,
    to: LocationId,
  ) => PendingTrigger[];
  onBattleModifiers?: (
    state: GameState,
    ctx: BattleContext,
  ) => Array<{ side: 'ATTACKER' | 'DEFENDER'; hookId: HookId }>;
  onBattleMitigation?: (
    state: GameState,
    ctx: BattleContext,
  ) => Array<{ side: 'ATTACKER' | 'DEFENDER'; hookId: HookId }>;
  onPiecesRemovedBatch?: (
    state: GameState,
    clearingId: ClearingId,
    cause: RemovalCause,
    removed: RemovedPieceRecord[],
    removerPlayerId: PlayerId | null,
  ) => {
    triggers: PendingTrigger[];
    sideEffects?: (draft: GameState) => void;
  };
  onVpChanged?: (state: GameState, playerId: PlayerId, newVp: number) => void;
  onCardDiscarded?: (
    state: GameState,
    cardId: string,
    suit: Suit,
    kind: string,
  ) => 'AVAILABLE_DOMINANCE' | 'DISCARD_PILE';
}
