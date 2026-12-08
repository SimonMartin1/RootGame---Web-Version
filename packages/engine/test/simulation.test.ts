import { describe, expect, it } from 'vitest';
import { applyDecision, createGame } from '../src/index.js';
import { assertInvariants, runBotSimulation } from '@root/testkit';

describe('Random-Bot Full Game Simulation & Replay Determinism', () => {
  it('plays 10 deterministic Marquise vs Eyrie games up to 250 decisions each without deadlocks or invariant violations', () => {
    for (let i = 0; i < 10; i++) {
      const initial = createGame({
        gameId: `sim-2p-${i}`,
        seed: `sim-seed-${i}`,
        players: [
          { id: 'mq', faction: 'MARQUISE' },
          { id: 'ey', faction: 'EYRIE' },
        ],
      }).state;

      const sim = runBotSimulation(initial, `bot-seed-${i}`, 250, true);
      expect(sim.decisionsCount).toBeGreaterThan(20);
      assertInvariants(sim.finalState);
    }
  });

  it('plays 8 full 4-faction games (Marquise, Eyrie, Alliance, Vagabond) up to 300 decisions each without deadlocks or invariant violations', () => {
    for (let i = 0; i < 8; i++) {
      const initial = createGame({
        gameId: `sim-4p-${i}`,
        seed: `sim-4p-seed-${i}`,
        players: [
          { id: 'mq', faction: 'MARQUISE' },
          { id: 'ey', faction: 'EYRIE' },
          { id: 'wa', faction: 'ALLIANCE' },
          { id: 'vb', faction: 'VAGABOND' },
        ],
      }).state;

      const sim = runBotSimulation(initial, `bot-4p-seed-${i}`, 300, true);
      expect(sim.decisionsCount).toBeGreaterThan(40);
      assertInvariants(sim.finalState);
    }
  });

  it('replays a recorded 4-faction game log deterministically to the exact same final GameState', () => {
    const config = {
      gameId: 'replay-4p',
      seed: 'replay-4p-seed',
      players: [
        { id: 'mq', faction: 'MARQUISE' as const },
        { id: 'ey', faction: 'EYRIE' as const },
        { id: 'wa', faction: 'ALLIANCE' as const },
        { id: 'vb', faction: 'VAGABOND' as const },
      ],
    };

    const initial = createGame(config).state;
    const sim = runBotSimulation(initial, 'replay-4p-bot', 200, true);

    let replayed = createGame(config).state;
    for (const step of sim.history) {
      replayed = applyDecision(replayed, step.actorId, step.input).state;
    }

    expect(replayed).toEqual(sim.finalState);
  });
});
