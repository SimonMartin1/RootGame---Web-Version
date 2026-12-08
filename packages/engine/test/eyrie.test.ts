import { describe, expect, it } from 'vitest';
import { applyDecision, pump } from '../src/index.js';
import { assertInvariants, createScenarioState } from '@root/testkit';

describe('Eyrie Dynasties Turn FSM (Decree, Turmoil, New Roost, Evening)', () => {
  it('enforces Birdsong empty draw, max 1 Bird card added to Decree, and Emergency New Roost (fewest total warriors)', () => {
    const state = createScenarioState({
      players: [
        { id: 'ey', faction: 'EYRIE', hand: [] }, // empty hand -> draws 1 card in Birdsong
        { id: 'mq', faction: 'MARQUISE' },
      ],
      placements: [
        // Eyrie has 0 Roosts! C1 has Keep (forbidden), C2 has 2 warriors, C5 has 0 warriors (only empty slot) -> picks C5!
        { clearingId: 'C1', warriors: { MARQUISE: 1 }, tokens: { MARQUISE_KEEP: 1 } },
        { clearingId: 'C2', warriors: { MARQUISE: 2 } },
      ],
      execStack: [{ kind: 'EYRIE_BIRDSONG', playerId: 'ey', stage: 'EMPTY_DRAW' }],
    });
    // Put 2 Bird cards at top of drawPile? No, put 2 Bird cards in hand for 2nd check, first test empty draw:
    const r1 = pump(state);
    expect(r1.state.players.ey!.hand).toHaveLength(1);
    expect(r1.state.pendingDecision?.reason).toBe('EYRIE_DECREE_CARD');

    // Now test max 1 Bird card rule explicitly
    const birdState = createScenarioState({
      players: [
        { id: 'ey', faction: 'EYRIE', hand: ['armorers_bird_1', 'sappers_bird_1', 'favor_fox_1'] },
        { id: 'mq', faction: 'MARQUISE' },
      ],
      placements: [
        { clearingId: 'C1', warriors: { MARQUISE: 1 }, tokens: { MARQUISE_KEEP: 1 } },
        { clearingId: 'C2', warriors: { MARQUISE: 3 } },
        { clearingId: 'C5', warriors: { MARQUISE: 1 } }, // C5 and C3.. etc: put warriors in all except C8 so C8 is unique min!
        { clearingId: 'C3', warriors: { MARQUISE: 2 } },
        { clearingId: 'C4', warriors: { MARQUISE: 2 } },
        { clearingId: 'C6', warriors: { MARQUISE: 2 } },
        { clearingId: 'C7', warriors: { MARQUISE: 2 } },
        { clearingId: 'C9', warriors: { MARQUISE: 2 } },
        { clearingId: 'C10', warriors: { MARQUISE: 2 } },
        { clearingId: 'C11', warriors: { MARQUISE: 2 } },
        { clearingId: 'C12', warriors: { MARQUISE: 2 } },
      ],
      execStack: [{ kind: 'EYRIE_BIRDSONG', playerId: 'ey', stage: 'EMPTY_DRAW' }],
    });

    let cur = pump(birdState).state;
    // Add 1st card: Bird card
    cur = applyDecision(cur, 'ey', { kind: 'CHOOSE_CARDS', cardIds: ['armorers_bird_1'] }).state;
    cur = applyDecision(cur, 'ey', { kind: 'CHOOSE_OPTION', optionId: 'RECRUIT' }).state;

    // 2nd card pool MUST exclude sappers_bird_1 (only favor_fox_1 allowed!)
    expect(cur.pendingDecision?.kind).toBe('CHOOSE_CARDS');
    if (cur.pendingDecision?.kind === 'CHOOSE_CARDS') {
      expect(cur.pendingDecision.pool).toEqual(['favor_fox_1']);
    }
    // Skip 2nd card -> Emergency New Roost auto-places in C8 (0 warriors!)
    cur = applyDecision(cur, 'ey', { kind: 'CHOOSE_CARDS', cardIds: [] }).state;
    expect(cur.pendingDecision).toBeNull();
    expect(cur.board.clearings.C8.warriors.EYRIE).toBe(3);
    expect(cur.board.clearings.C8.slots.some((s) => s.kind === 'BUILDING' && s.type === 'EYRIE_ROOST')).toBe(
      true,
    );
    assertInvariants(cur);
  });

  it('resolves Decree in strict column order and triggers Turmoil (Humiliate, Dominance Purge, Depose, Evening)', () => {
    const state = createScenarioState({
      playerCount: 3,
      players: [
        { id: 'ey', faction: 'EYRIE', eyrieLeader: 'CHARISMATIC', vp: 2 },
        { id: 'mq', faction: 'MARQUISE' },
        { id: 'wa', faction: 'ALLIANCE' },
      ],
      placements: [
        { clearingId: 'C3', warriors: { EYRIE: 2 }, buildings: [{ owner: 'ey', type: 'EYRIE_ROOST' }] },
        { clearingId: 'C1', tokens: { MARQUISE_KEEP: 1 } },
      ],
      execStack: [
        { kind: 'PHASE_DRIVER', phase: 'EVENING', stage: 'START' },
        { kind: 'PHASE_DRIVER', phase: 'DAYLIGHT', stage: 'START' },
      ],
    });
    // Charismatic has Viziers in RECRUIT + BATTLE.
    // Put 1 Dominance Fox card in BUILD -> Eyrie has no Fox clearing ruled -> Turmoil in BUILD!
    state.factions.eyrie!.decree.RECRUIT.push({ entryId: 'v1', kind: 'VIZIER' });
    state.factions.eyrie!.decree.BUILD.push({
      entryId: 'd1',
      kind: 'CARD',
      cardId: 'dominance_fox_1',
    });
    state.zones.drawPile = state.zones.drawPile.filter((c: string) => c !== 'dominance_fox_1');

    const r1 = pump(state);
    // RECRUIT auto-placed +2 warriors (Charismatic) in C3 (now 4 warriors), then BUILD failed -> TURMOIL!
    // Humiliate: 1 Vizier (Bird) -> -1 VP (2 -> 1).
    // Purge: dominance_fox_1 routed to availableDominance!
    expect(r1.state.board.clearings.C3.warriors.EYRIE).toBe(4);
    expect(r1.state.players.ey!.vp).toBe(1);
    expect(r1.state.zones.availableDominance).toContain('dominance_fox_1');
    expect(r1.state.pendingDecision?.reason).toBe('EYRIE_TURMOIL_CHOOSE_LEADER');

    const r2 = applyDecision(r1.state, 'ey', { kind: 'CHOOSE_OPTION', optionId: 'BUILDER' });
    // Skipped rest of Daylight -> Evening scored 0 VP (1 roost = 0 VP) and drew 1 card!
    expect(r2.state.pendingDecision).toBeNull();
    expect(r2.state.factions.eyrie!.currentLeader).toBe('BUILDER');
    expect(r2.state.factions.eyrie!.decree.RECRUIT).toHaveLength(1);
    expect(r2.state.factions.eyrie!.decree.MOVE).toHaveLength(1);
    expect(r2.state.players.ey!.hand).toHaveLength(1);
    assertInvariants(r2.state);
  });

  it('resets availableLeaders when all 4 leaders have been deposed, and scores Evening Roost VP + draw bonuses', () => {
    const state = createScenarioState({
      players: [
        { id: 'ey', faction: 'EYRIE', eyrieLeader: 'DESPOT', vp: 1 },
        { id: 'mq', faction: 'MARQUISE' },
      ],
      placements: [
        { clearingId: 'C1', buildings: [{ owner: 'ey', type: 'EYRIE_ROOST' }] },
        { clearingId: 'C2', buildings: [{ owner: 'ey', type: 'EYRIE_ROOST' }] },
        { clearingId: 'C3', buildings: [{ owner: 'ey', type: 'EYRIE_ROOST' }] }, // 3 Roosts -> +2 VP, +1 draw
        { clearingId: 'C4', tokens: { MARQUISE_KEEP: 1 } },
      ],
      execStack: [
        { kind: 'EYRIE_EVENING', playerId: 'ey' },
        { kind: 'EYRIE_TURMOIL', playerId: 'ey', stage: 'EXECUTE' },
      ],
    });
    // Exhaust all leaders
    state.factions.eyrie!.availableLeaders = [];
    state.factions.eyrie!.decree.MOVE.push({ entryId: 'v1', kind: 'VIZIER' });
    state.factions.eyrie!.decree.BUILD.push({ entryId: 'v2', kind: 'VIZIER' });

    const r1 = pump(state);
    // Humiliate: 2 Viziers, had 1 VP -> floored at 0!
    expect(r1.state.players.ey!.vp).toBe(0);
    expect(r1.state.pendingDecision?.reason).toBe('EYRIE_TURMOIL_CHOOSE_LEADER');
    if (r1.state.pendingDecision?.kind === 'CHOOSE_OPTION') {
      expect(r1.state.pendingDecision.options).toHaveLength(4);
    }

    const r2 = applyDecision(r1.state, 'ey', { kind: 'CHOOSE_OPTION', optionId: 'COMMANDER' });
    // Evening: 3 Roosts -> +2 VP, draw 2 cards!
    expect(r2.state.players.ey!.vp).toBe(2);
    expect(r2.state.players.ey!.hand).toHaveLength(2);
    assertInvariants(r2.state);
  });
});
