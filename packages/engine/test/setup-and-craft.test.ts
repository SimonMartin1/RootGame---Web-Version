import { describe, expect, it } from 'vitest';
import {
  applyDecision,
  buildHookRegistry,
  createGame,
  executeCraftCard,
  pump,
} from '../src/index.js';
import { assertInvariants, createScenarioState } from '@root/testkit';

describe('Asymmetric Setup (A -> B -> C -> D) & Crafting + Dominance', () => {
  it('runs 2P setup (50 cards, Marquise then Eyrie in opposite corner) preserving invariants at every step', () => {
    const res0 = createGame({
      gameId: 'g-2p',
      seed: 'setup-2p',
      players: [
        { id: 'eyrie', faction: 'EYRIE' }, // seat 0, but Marquise still sets up first (A -> B)
        { id: 'marquise', faction: 'MARQUISE' },
      ],
    });
    assertInvariants(res0.state);
    expect(res0.state.pendingDecision?.playerId).toBe('marquise');
    expect(res0.state.pendingDecision?.reason).toBe('SETUP_MARQUISE_CORNER');

    // Marquise chooses C1 (NW corner -> Eyrie opposite corner is C3)
    const r1 = applyDecision(res0.state, 'marquise', {
      kind: 'CHOOSE_LOCATION',
      locationId: 'C1',
    });
    assertInvariants(r1.state);
    expect(r1.state.board.clearings.C1.tokens.MARQUISE_KEEP).toBe(1);
    expect(r1.state.board.clearings.C3.warriors.MARQUISE).toBeUndefined();
    expect(r1.state.factions.marquise!.warriorSupply).toBe(14); // 25 - 11 = 14

    // Marquise places Sawmill, Workshop, Recruiter
    const r2 = applyDecision(r1.state, 'marquise', { kind: 'CHOOSE_LOCATION', locationId: 'C1' });
    const r3 = applyDecision(r2.state, 'marquise', { kind: 'CHOOSE_LOCATION', locationId: 'C5' });
    const r4 = applyDecision(r3.state, 'marquise', { kind: 'CHOOSE_LOCATION', locationId: 'C9' });
    assertInvariants(r4.state);

    // Eyrie automatically placed Roost + 6 warriors in C3 (opposite of C1) and now picks Leader
    expect(r4.state.board.clearings.C3.warriors.EYRIE).toBe(6);
    expect(r4.state.factions.eyrie!.roostsRemaining).toBe(6);
    expect(r4.state.pendingDecision?.playerId).toBe('eyrie');
    expect(r4.state.pendingDecision?.reason).toBe('SETUP_EYRIE_LEADER');

    const r5 = applyDecision(r4.state, 'eyrie', {
      kind: 'CHOOSE_OPTION',
      optionId: 'DESPOT',
    });
    assertInvariants(r5.state);
    // Setup complete -> Eyrie is seat 0 so Eyrie Birdsong starts!
    expect(r5.state.turn.phase).toBe('BIRDSONG');
    expect(r5.state.pendingDecision?.playerId).toBe('eyrie');
    expect(r5.state.pendingDecision?.reason).toBe('EYRIE_DECREE_CARD');
  });

  it('runs 4P setup strictly A -> B -> C (Alliance auto 3 supporters) -> D (Vagabond)', () => {
    const res0 = createGame({
      gameId: 'g-4p',
      seed: 'setup-4p',
      players: [
        { id: 'vb', faction: 'VAGABOND' },
        { id: 'wa', faction: 'ALLIANCE' },
        { id: 'ey', faction: 'EYRIE' },
        { id: 'mq', faction: 'MARQUISE' },
      ],
    });
    assertInvariants(res0.state);

    let s = res0.state;
    // Marquise setup: C2, C2, C5, C6
    s = applyDecision(s, 'mq', { kind: 'CHOOSE_LOCATION', locationId: 'C2' }).state;
    s = applyDecision(s, 'mq', { kind: 'CHOOSE_LOCATION', locationId: 'C2' }).state;
    s = applyDecision(s, 'mq', { kind: 'CHOOSE_LOCATION', locationId: 'C5' }).state;
    s = applyDecision(s, 'mq', { kind: 'CHOOSE_LOCATION', locationId: 'C6' }).state;

    // Eyrie setup (auto C4 opposite of C2): pick CHARISMATIC
    expect(s.pendingDecision?.playerId).toBe('ey');
    s = applyDecision(s, 'ey', { kind: 'CHOOSE_OPTION', optionId: 'CHARISMATIC' }).state;

    // Alliance setup ran automatically (3 supporters), now Vagabond picks character & forest!
    expect(s.factions.alliance!.supporters).toHaveLength(3);
    expect(s.pendingDecision?.playerId).toBe('vb');
    expect(s.pendingDecision?.reason).toBe('SETUP_VAGABOND_CHARACTER');

    s = applyDecision(s, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'RANGER' }).state;
    expect(s.pendingDecision?.reason).toBe('SETUP_VAGABOND_FOREST');
    s = applyDecision(s, 'vb', { kind: 'CHOOSE_LOCATION', locationId: 'F7' }).state;
    assertInvariants(s);
    expect(s.board.vagabondLocation).toBe('F7');
    expect(s.turn.phase).toBe('BIRDSONG');
  });

  it('crafts items (Eyrie Disdain for Trade caps at 1 VP unless Builder) and prevents duplicate persistent cards', () => {
    const state = createScenarioState({
      players: [
        {
          id: 'ey',
          faction: 'EYRIE',
          eyrieLeader: 'CHARISMATIC',
          hand: ['item_coin_rabbit_1', 'armorers_bird_1'],
          craftedCards: ['armorers_bird_2'],
        },
        { id: 'mq', faction: 'MARQUISE' },
      ],
      placements: [
        {
          clearingId: 'C5', // RABBIT
          buildings: [{ owner: 'ey', type: 'EYRIE_ROOST' }],
        },
        {
          clearingId: 'C10', // RABBIT
          buildings: [{ owner: 'ey', type: 'EYRIE_ROOST' }],
        },
        {
          clearingId: 'C1', // FOX
          buildings: [{ owner: 'ey', type: 'EYRIE_ROOST' }],
          tokens: { MARQUISE_KEEP: 1 },
        },
      ],
    });

    const registry = buildHookRegistry(state);
    const events: any[] = [];

    // Duplicate Armorers cannot be crafted
    expect(() => executeCraftCard(state, 'ey', 'armorers_bird_1', registry, events)).toThrow();

    // Bake Sale (Coins = 3 VP normally) -> capped to 1 VP under Charismatic Disdain for Trade
    executeCraftCard(state, 'ey', 'item_coin_rabbit_1', registry, events);
    expect(state.players.ey!.vp).toBe(1);
    expect(state.players.ey!.craftedItems).toHaveLength(1);
    assertInvariants(state);

    // Now test Builder ignores Disdain for Trade and gets full 3 VP
    const builderState = createScenarioState({
      players: [
        { id: 'ey', faction: 'EYRIE', eyrieLeader: 'BUILDER', hand: ['item_coin_rabbit_1'] },
        { id: 'mq', faction: 'MARQUISE' },
      ],
      placements: [
        { clearingId: 'C5', buildings: [{ owner: 'ey', type: 'EYRIE_ROOST' }] },
        { clearingId: 'C10', buildings: [{ owner: 'ey', type: 'EYRIE_ROOST' }] },
        { clearingId: 'C1', tokens: { MARQUISE_KEEP: 1 } },
      ],
    });
    executeCraftCard(builderState, 'ey', 'item_coin_rabbit_1', buildHookRegistry(builderState), []);
    expect(builderState.players.ey!.vp).toBe(3);
  });

  it('executes Favor card clearing all enemy pieces in matching suit and triggering Field Hospitals + Outrage', () => {
    const state = createScenarioState({
      playerCount: 3,
      players: [
        { id: 'ey', faction: 'EYRIE', hand: ['favor_fox_1'] },
        { id: 'mq', faction: 'MARQUISE', hand: ['ambush_fox_1'] },
        { id: 'wa', faction: 'ALLIANCE' },
      ],
      placements: [
        { clearingId: 'C1', buildings: [{ owner: 'ey', type: 'EYRIE_ROOST' }], warriors: { MARQUISE: 2 } },
        { clearingId: 'C6', buildings: [{ owner: 'ey', type: 'EYRIE_ROOST' }], tokens: { ALLIANCE_SYMPATHY: 1 } },
        { clearingId: 'C8', buildings: [{ owner: 'ey', type: 'EYRIE_ROOST' }] },
        { clearingId: 'C2', tokens: { MARQUISE_KEEP: 1 } },
      ],
    });

    executeCraftCard(state, 'ey', 'favor_fox_1', buildHookRegistry(state), []);
    const res = pump(state);
    // Eyrie scored +1 VP for C6 Sympathy; triggers ORDER_TRIGGERS (Field Hospitals in C1 + Outrage in C6)
    expect(res.state.players.ey!.vp).toBe(1);
    expect(res.state.board.clearings.C1.warriors.MARQUISE).toBeUndefined();
    expect(res.state.board.clearings.C6.tokens.ALLIANCE_SYMPATHY).toBeUndefined();
    expect(res.state.pendingDecision?.kind).toBe('ORDER_TRIGGERS');
  });

  it('checks Dominance victory at the absolute start of Birdsong (3 suit clearings & Bird corners)', () => {
    const state = createScenarioState({
      playerCount: 3,
      players: [
        { id: 'mq', faction: 'MARQUISE' },
        { id: 'ey', faction: 'EYRIE' },
        { id: 'wa', faction: 'ALLIANCE' },
      ],
      placements: [
        { clearingId: 'C1', warriors: { MARQUISE: 2 }, tokens: { MARQUISE_KEEP: 1 } }, // C1 opposite C3
        { clearingId: 'C3', warriors: { MARQUISE: 2 } },
      ],
      execStack: [{ kind: 'PHASE_DRIVER', phase: 'BIRDSONG', stage: 'START' }],
    });
    state.players.mq!.vp = null;
    state.players.mq!.activeDominance = { cardId: 'dominance_bird_1', suit: 'BIRD' };
    state.zones.drawPile = state.zones.drawPile.filter((c: string) => c !== 'dominance_bird_1');

    const res = pump(state);
    expect(res.state.winner).toEqual({
      winnerIds: ['mq'],
      kind: 'DOMINANCE',
      suit: 'BIRD',
    });
    assertInvariants(res.state);
  });
});
