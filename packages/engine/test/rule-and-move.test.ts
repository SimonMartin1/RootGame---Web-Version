import { describe, expect, it } from 'vitest';
import {
  applyDecision,
  buildHookRegistry,
  calculateRule,
  pump,
} from '../src/index.js';
import { assertInvariants, createScenarioState } from '@root/testkit';

describe('Calculate Rule & Movement + Outrage', () => {
  it('calculates clearing rule with majority, ties, Eyrie Lords of the Forest, and Vagabond exclusion', () => {
    const state = createScenarioState({
      players: [
        { id: 'p1', faction: 'MARQUISE' },
        { id: 'p2', faction: 'EYRIE' },
        { id: 'p3', faction: 'ALLIANCE' },
        { id: 'p4', faction: 'VAGABOND', vagabondLocation: 'C5' },
      ],
      placements: [
        // C1: Marquise 2 warriors + 1 sawmill = 3; Alliance 1 warrior + 1 sympathy token (token = 0!) = 1
        {
          clearingId: 'C1',
          warriors: { MARQUISE: 2, ALLIANCE: 1 },
          buildings: [{ owner: 'p1', type: 'MARQUISE_SAWMILL' }],
          tokens: { MARQUISE_KEEP: 1, ALLIANCE_SYMPATHY: 1 },
        },
        // C5: Marquise 2 warriors = 2, Eyrie 1 warrior + 1 roost = 2 -> Eyrie wins tie!
        {
          clearingId: 'C5',
          warriors: { MARQUISE: 2, EYRIE: 1 },
          buildings: [{ owner: 'p2', type: 'EYRIE_ROOST' }],
        },
        // C2: Marquise 1 warrior = 1, Alliance 1 warrior = 1, Eyrie 0 -> tie without Eyrie => null
        {
          clearingId: 'C2',
          warriors: { MARQUISE: 1, ALLIANCE: 1 },
        },
      ],
    });

    assertInvariants(state);
    const registry = buildHookRegistry(state);

    expect(calculateRule(state, 'C1', registry).rulerId).toBe('p1');
    expect(calculateRule(state, 'C5', registry).rulerId).toBe('p2');
    expect(calculateRule(state, 'C2', registry).rulerId).toBeNull();
    expect(calculateRule(state, 'C3', registry).rulerId).toBeNull();
  });

  it('rejects move when player rules neither origin nor destination', () => {
    const state = createScenarioState({
      players: [
        { id: 'p1', faction: 'MARQUISE' },
        { id: 'p2', faction: 'EYRIE' },
      ],
      placements: [
        { clearingId: 'C1', warriors: { MARQUISE: 1, EYRIE: 2 }, tokens: { MARQUISE_KEEP: 1 } },
        { clearingId: 'C5', warriors: { EYRIE: 2 } },
      ],
      execStack: [{ kind: 'ACTION_MOVE', playerId: 'p1', from: 'C1', to: 'C5', count: 1 }],
    });

    expect(() => pump(state)).toThrow(/must rule C1 or C5/);
  });

  it('triggers Outrage on move into Sympathy: forced Bird card counts as valid', () => {
    // C5 is RABBIT. Marquise has NO Rabbit card, ONLY a Bird card -> Bird is forced!
    const state = createScenarioState({
      players: [
        { id: 'p1', faction: 'MARQUISE', hand: ['armorers_bird_1', 'favor_fox_1'] },
        { id: 'p2', faction: 'ALLIANCE' },
      ],
      placements: [
        { clearingId: 'C1', warriors: { MARQUISE: 3 }, tokens: { MARQUISE_KEEP: 1 } },
        { clearingId: 'C5', tokens: { ALLIANCE_SYMPATHY: 1 } },
      ],
      execStack: [{ kind: 'ACTION_MOVE', playerId: 'p1', from: 'C1', to: 'C5', count: 2 }],
    });

    assertInvariants(state);
    const res1 = pump(state);
    expect(res1.state.pendingDecision?.kind).toBe('CHOOSE_CARDS');
    expect(res1.state.pendingDecision?.reason).toBe('OUTRAGE_PAY_CARD');
    if (res1.state.pendingDecision?.kind === 'CHOOSE_CARDS') {
      // Only the Bird card is legal, not the Fox card
      expect(res1.state.pendingDecision.pool).toEqual(['armorers_bird_1']);
    }

    const res2 = applyDecision(res1.state, 'p1', {
      kind: 'CHOOSE_CARDS',
      cardIds: ['armorers_bird_1'],
    });
    expect(res2.state.pendingDecision).toBeNull();
    expect(res2.state.players.p1!.hand).toEqual(['favor_fox_1']);
    expect(res2.state.factions.alliance!.supporters).toEqual(['armorers_bird_1']);
    assertInvariants(res2.state);
  });

  it('triggers Outrage reveal hand + draw supporter when infractor has no matching or Bird card', () => {
    // C5 is RABBIT. Marquise has only a FOX card.
    const state = createScenarioState({
      players: [
        { id: 'p1', faction: 'MARQUISE', hand: ['favor_fox_1'] },
        { id: 'p2', faction: 'ALLIANCE' },
      ],
      placements: [
        { clearingId: 'C1', warriors: { MARQUISE: 3 }, tokens: { MARQUISE_KEEP: 1 } },
        { clearingId: 'C5', tokens: { ALLIANCE_SYMPATHY: 1 } },
      ],
      execStack: [{ kind: 'ACTION_MOVE', playerId: 'p1', from: 'C1', to: 'C5', count: 1 }],
    });

    const res = pump(state);
    expect(res.state.pendingDecision).toBeNull();
    expect(res.events.some((e) => e.type === 'HAND_REVEALED')).toBe(true);
    expect(res.events.some((e) => e.type === 'CARDS_DRAWN' && e.destination === 'SUPPORTERS')).toBe(
      true,
    );
    expect(res.state.factions.alliance!.supporters).toHaveLength(1);
    expect(res.state.meta.irreversibleSeq).toBe(res.state.meta.seq);
    assertInvariants(res.state);
  });

  it('allows Vagabond to ignore rule and pay extra boot cost for Hostile warriors', () => {
    const state = createScenarioState({
      players: [
        { id: 'p1', faction: 'MARQUISE' },
        {
          id: 'p2',
          faction: 'VAGABOND',
          vagabondLocation: 'F1',
          vagabondRelationships: { p1: 'HOSTILE' },
        },
      ],
      placements: [
        { clearingId: 'C1', warriors: { MARQUISE: 3 }, tokens: { MARQUISE_KEEP: 1 } },
      ],
      execStack: [{ kind: 'ACTION_MOVE', playerId: 'p2', from: 'F1', to: 'C1', count: 1 }],
    });

    const registry = buildHookRegistry(state);
    const moveRules = registry.getMoveRules(state, 'p2', 'F1', 'C1');
    expect(moveRules.ignoresRule).toBe(true);
    expect(moveRules.canEnterForest).toBe(true);
    expect(moveRules.extraBootsCost).toBe(1);

    const res = pump(state);
    expect(res.state.board.vagabondLocation).toBe('C1');
    expect(res.state.pendingDecision).toBeNull();
    assertInvariants(res.state);
  });
});
