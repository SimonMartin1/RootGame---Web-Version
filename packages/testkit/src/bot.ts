import {
  applyDecision,
  createRngFromSeed,
  nextInt,
  type DecisionInput,
  type GameState,
  type PlayerId,
  type RngState,
} from '@root/engine';
import { assertInvariants } from './invariants.js';

export function chooseBotInput(state: GameState, rng: RngState): [DecisionInput, RngState] {
  const pd = state.pendingDecision;
  if (!pd) {
    throw new Error('chooseBotInput called with no pendingDecision');
  }

  let curRng = rng;
  const pickIndex = (len: number): number => {
    const [idx, next] = nextInt(curRng, len);
    curRng = next;
    return idx;
  };

  switch (pd.kind) {
    case 'CHOOSE_OPTION': {
      // Avoid looping forever in DAYLIGHT_ACTION_HUB on Hawks/Dominance if actions=0, still allow random valid picks
      const idx = pickIndex(pd.options.length);
      return [{ kind: 'CHOOSE_OPTION', optionId: pd.options[idx]!.id }, curRng];
    }

    case 'CHOOSE_LOCATION': {
      const idx = pickIndex(pd.locationIds.length);
      return [{ kind: 'CHOOSE_LOCATION', locationId: pd.locationIds[idx]! }, curRng];
    }

    case 'CHOOSE_CARDS': {
      const span = pd.max - pd.min + 1;
      const count = pd.min + (span > 1 ? pickIndex(span) : 0);
      const pool = [...pd.pool];
      const picked: string[] = [];
      for (let i = 0; i < count && pool.length > 0; i++) {
        const idx = pickIndex(pool.length);
        picked.push(pool.splice(idx, 1)[0]!);
      }
      return [{ kind: 'CHOOSE_CARDS', cardIds: picked }, curRng];
    }

    case 'CHOOSE_MOVE': {
      const spec = pd.allowedMoves[pickIndex(pd.allowedMoves.length)]!;
      const countSpan = spec.maxCount - spec.minCount + 1;
      const count = spec.minCount + (countSpan > 1 ? pickIndex(countSpan) : 0);
      return [{ kind: 'CHOOSE_MOVE', from: spec.from, to: spec.to, count }, curRng];
    }

    case 'ASSIGN_LOSSES': {
      const pool = [...pd.targets];
      const picked: string[] = [];
      for (let i = 0; i < pd.hitsRemaining && pool.length > 0; i++) {
        const idx = pickIndex(pool.length);
        picked.push(pool.splice(idx, 1)[0]!.targetId);
      }
      return [{ kind: 'ASSIGN_LOSSES', targetIds: picked }, curRng];
    }

    case 'ORDER_TRIGGERS': {
      const remaining = [...pd.triggers];
      const ordered: string[] = [];
      while (remaining.length > 0) {
        const idx = pickIndex(remaining.length);
        ordered.push(remaining.splice(idx, 1)[0]!.triggerId);
      }
      return [{ kind: 'ORDER_TRIGGERS', orderedTriggerIds: ordered }, curRng];
    }
  }
}

export interface BotHistoryEntry {
  actorId: PlayerId;
  input: DecisionInput;
}

export interface BotSimulationResult {
  finalState: GameState;
  history: BotHistoryEntry[];
  decisionsCount: number;
}

export function runBotSimulation(
  initialState: GameState,
  botSeed: string,
  maxDecisions = 250,
  checkInvariants = true,
): BotSimulationResult {
  let state = structuredClone(initialState);
  let rng = createRngFromSeed(botSeed);
  const history: BotHistoryEntry[] = [];

  if (checkInvariants) assertInvariants(state);

  let count = 0;
  while (state.pendingDecision && !state.winner && count < maxDecisions) {
    const actorId = state.pendingDecision.playerId;
    const [input, nextRng] = chooseBotInput(state, rng);
    rng = nextRng;
    const res = applyDecision(state, actorId, input);
    state = res.state;
    history.push({ actorId, input });
    if (checkInvariants) assertInvariants(state);
    count += 1;
  }

  return {
    finalState: state,
    history,
    decisionsCount: count,
  };
}
