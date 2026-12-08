import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  applyDecision,
  BASE_DECK_CARDS,
  createGame,
  createRngFromSeed,
  pump,
  rollBattleDice,
  type BattleContext,
  type DecisionInput,
  type GameState,
  type PendingDecision,
} from '../src/index.js';
import { assertInvariants, createScenarioState } from '@root/testkit';

function autoChooseInput(pd: PendingDecision, choiceSeed: number): DecisionInput {
  switch (pd.kind) {
    case 'CHOOSE_OPTION':
      return {
        kind: 'CHOOSE_OPTION',
        optionId: pd.options[choiceSeed % pd.options.length]!.id,
      };
    case 'CHOOSE_LOCATION':
      return {
        kind: 'CHOOSE_LOCATION',
        locationId: pd.locationIds[choiceSeed % pd.locationIds.length]!,
      };
    case 'CHOOSE_CARDS':
      return {
        kind: 'CHOOSE_CARDS',
        cardIds: pd.pool.slice(0, pd.min),
      };
    case 'ASSIGN_LOSSES':
      return {
        kind: 'ASSIGN_LOSSES',
        targetIds: pd.targets.slice(0, pd.hitsRemaining).map((t) => t.targetId),
      };
    case 'ORDER_TRIGGERS':
      return {
        kind: 'ORDER_TRIGGERS',
        orderedTriggerIds: pd.triggers.map((t) => t.triggerId),
      };
    case 'CHOOSE_MOVE': {
      const m = pd.allowedMoves[0]!;
      return { kind: 'CHOOSE_MOVE', from: m.from, to: m.to, count: m.minCount };
    }
  }
}

describe('Property-Based Invariants & Determinism', () => {
  it('RNG is strictly deterministic for identical seeds', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 32 }), (seed) => {
        let r1 = createRngFromSeed(seed);
        let r2 = createRngFromSeed(seed);
        for (let i = 0; i < 20; i++) {
          const [d1, n1] = rollBattleDice(r1);
          const [d2, n2] = rollBattleDice(r2);
          expect(d1).toEqual(d2);
          expect(d1[0]).toBeGreaterThanOrEqual(0);
          expect(d1[0]).toBeLessThanOrEqual(3);
          expect(d1[1]).toBeGreaterThanOrEqual(0);
          expect(d1[1]).toBeLessThanOrEqual(3);
          r1 = n1;
          r2 = n2;
        }
      }),
      { numRuns: 100 },
    );
  });

  it('preserves piece, card, item, and VP invariants across randomized battles', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 16 }),
        fc.integer({ min: 1, max: 5 }),
        fc.integer({ min: 0, max: 4 }),
        fc.boolean(),
        fc.boolean(),
        fc.integer({ min: 0, max: 1000 }),
        (seed, mqWarriors, waWarriors, withAmbush, withArmorers, choiceSeed) => {
          const ctx: BattleContext = {
            battleId: 'prop-battle',
            clearingId: 'C1',
            attackerPlayerId: 'p1',
            defenderPlayerId: 'p2',
            step: 'AMBUSH_DEFENDER',
            attackerRolledHits: 0,
            defenderRolledHits: 0,
            attackerExtraHits: 0,
            defenderExtraHits: 0,
            attackerMitigatedRolledHits: false,
            defenderMitigatedRolledHits: false,
            extraHitsStepIndex: 0,
            mitigationStepIndex: 0,
            enemyBuildingsAndTokensRemovedByAttacker: 0,
            enemyBuildingsAndTokensRemovedByDefender: 0,
            hostilePiecesRemovedByVagabond: 0,
          };

          const state = createScenarioState({
            seed,
            players: [
              {
                id: 'p1',
                faction: 'MARQUISE',
                hand: ['favor_fox_1'],
                craftedCards: withArmorers ? ['brutal_tactics_bird_1'] : [],
              },
              {
                id: 'p2',
                faction: 'ALLIANCE',
                hand: withAmbush ? ['ambush_fox_1'] : [],
                craftedCards: withArmorers ? ['armorers_bird_1'] : [],
                allianceOfficers: 2,
                allianceSupporters: ['ambush_bird_1', 'tax_collector_fox_1'],
              },
            ],
            placements: [
              { clearingId: 'C2', tokens: { MARQUISE_KEEP: 1 } },
              {
                clearingId: 'C1',
                warriors: { MARQUISE: mqWarriors, ALLIANCE: waWarriors },
                buildings: [{ owner: 'p2', type: 'ALLIANCE_BASE_FOX' }],
                tokens: { ALLIANCE_SYMPATHY: 1 },
              },
            ],
            execStack: [{ kind: 'ACTION_BATTLE', ctx }],
          });

          assertInvariants(state);
          let cur = pump(state).state;
          assertInvariants(cur);

          let guard = 0;
          while (cur.pendingDecision && guard < 20) {
            const input = autoChooseInput(cur.pendingDecision, choiceSeed + guard);
            cur = applyDecision(cur, cur.pendingDecision.playerId, input).state;
            assertInvariants(cur);
            guard += 1;
          }

          expect(cur.pendingDecision).toBeNull();
          expect(cur.execStack).toHaveLength(0);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('conserves exact deck size (50 in 2P, 54 in 3P/4P) across setup and multi-turn play', () => {
    const configs = [
      {
        label: '2P',
        expectedCards: 50,
        players: [
          { id: 'mq', faction: 'MARQUISE' as const },
          { id: 'ey', faction: 'EYRIE' as const },
        ],
      },
      {
        label: '3P',
        expectedCards: BASE_DECK_CARDS.length,
        players: [
          { id: 'mq', faction: 'MARQUISE' as const },
          { id: 'ey', faction: 'EYRIE' as const },
          { id: 'wa', faction: 'ALLIANCE' as const },
        ],
      },
      {
        label: '4P',
        expectedCards: BASE_DECK_CARDS.length,
        players: [
          { id: 'mq', faction: 'MARQUISE' as const },
          { id: 'ey', faction: 'EYRIE' as const },
          { id: 'wa', faction: 'ALLIANCE' as const },
          { id: 'vb', faction: 'VAGABOND' as const },
        ],
      },
    ];

    const verifyExactCardSum = (state: GameState, expected: number) => {
      let total =
        state.zones.drawPile.length +
        state.zones.discardPile.length +
        state.zones.availableDominance.length;
      for (const p of Object.values(state.players)) {
        total += p.hand.length + p.craftedCards.length + (p.activeDominance ? 1 : 0);
      }
      if (state.factions.alliance) {
        total += state.factions.alliance.supporters.length;
      }
      if (state.factions.eyrie) {
        for (const col of Object.values(state.factions.eyrie.decree)) {
          for (const entry of col) {
            if (entry.kind === 'CARD') total += 1;
          }
        }
      }
      expect(total).toBe(expected);
    };

    for (const cfg of configs) {
      let state = createGame({
        gameId: `card-cons-${cfg.label}`,
        seed: `card-cons-seed-${cfg.label}`,
        players: cfg.players,
      }).state;
      verifyExactCardSum(state, cfg.expectedCards);
      assertInvariants(state);

      for (let step = 0; step < 120 && state.pendingDecision && !state.winner; step++) {
        const input = autoChooseInput(state.pendingDecision, step * 7 + 3);
        state = applyDecision(state, state.pendingDecision.playerId, input).state;
        verifyExactCardSum(state, cfg.expectedCards);
        assertInvariants(state);
      }
    }
  });
});
