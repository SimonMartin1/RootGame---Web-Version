import type { ClearingId, PlayerId } from '../types/ids.js';
import type { GameState } from '../types/state.js';
import type { RuleCalculationResult } from '../types/hooks.js';
import type { HookRegistry } from './hooks.js';

export function calculateRule(
  state: GameState,
  clearingId: ClearingId,
  registry: HookRegistry,
): RuleCalculationResult {
  const clearing = state.board.clearings[clearingId];
  const counts: Record<PlayerId, number> = {};

  for (const player of Object.values(state.players)) {
    // Vagabond is not a warrior and has no buildings, so excluded from ruling
    if (player.faction === 'VAGABOND') {
      counts[player.id] = 0;
      continue;
    }
    const warriors = clearing.warriors[player.faction] ?? 0;
    let buildings = 0;
    for (const slot of clearing.slots) {
      if (slot.kind === 'BUILDING' && slot.owner === player.id) {
        buildings += 1;
      }
    }
    counts[player.id] = warriors + buildings;
  }

  let maxCount = 0;
  let tiedPlayers: PlayerId[] = [];
  for (const [playerId, count] of Object.entries(counts)) {
    if (count > maxCount) {
      maxCount = count;
      tiedPlayers = [playerId];
    } else if (count === maxCount && count > 0) {
      tiedPlayers.push(playerId);
    }
  }

  let rulerId: PlayerId | null = maxCount > 0 && tiedPlayers.length === 1 ? tiedPlayers[0]! : null;

  for (const hook of registry.getHooks()) {
    if (hook.calculateRule) {
      const override = hook.calculateRule(state, clearingId, counts, rulerId);
      if (override !== undefined) {
        rulerId = override;
      }
    }
  }

  return { counts, rulerId };
}
