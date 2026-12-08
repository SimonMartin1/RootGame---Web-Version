import { describe, expect, it } from 'vitest';
import {
  applyDecision,
  buildHookRegistry,
  getAllianceSympathyCost,
  getLegalRevoltClearings,
  getLegalSpreadSympathyClearings,
  pump,
} from '../src/index.js';
import { assertInvariants, createScenarioState } from '@root/testkit';

describe('Woodland Alliance Turn FSM', () => {
  it('executes Revolt: spends 2 supporters, clears enemy pieces, scores cardboard VP, places Base + warriors + Officer, and triggers Field Hospitals', () => {
    const state = createScenarioState({
      players: [
        {
          id: 'wa',
          faction: 'ALLIANCE',
          allianceSupporters: ['favor_fox_1', 'armorers_bird_1'],
        },
        {
          id: 'mq',
          faction: 'MARQUISE',
          hand: ['tax_collector_fox_1'],
        },
      ],
      placements: [
        { clearingId: 'C2', tokens: { MARQUISE_KEEP: 1 } },
        { clearingId: 'C8', tokens: { MARQUISE_KEEP: 0 } }, // keep only in C2
        {
          clearingId: 'C1', // FOX
          warriors: { MARQUISE: 2 },
          buildings: [{ owner: 'mq', type: 'MARQUISE_SAWMILL' }],
          tokens: { MARQUISE_WOOD: 1, ALLIANCE_SYMPATHY: 1 },
        },
        {
          clearingId: 'C6', // FOX (another sympathetic Fox clearing -> total 2 Fox sympathetic clearings!)
          tokens: { ALLIANCE_SYMPATHY: 1 },
        },
      ],
      execStack: [{ kind: 'WA_BIRDSONG', playerId: 'wa', stage: 'REVOLT' }],
    });

    const reg = buildHookRegistry(state);
    expect(getLegalRevoltClearings(state, 'wa', reg)).toEqual(['C1', 'C6']);

    let cur = pump(state).state;
    cur = applyDecision(cur, 'wa', { kind: 'CHOOSE_OPTION', optionId: 'REVOLT:C1' }).state;

    // 2 exact matching supporters auto-spent, enemy pieces cleared (+2 VP for Sawmill + Wood),
    // Base FOX placed, 2 warriors placed (2 Fox sympathetic clearings), 1 Officer gained!
    // Field Hospitals triggered for Marquise's 2 removed warriors in C1!
    expect(cur.players.wa!.vp).toBe(2);
    expect(cur.board.clearings.C1.warriors.MARQUISE).toBeUndefined();
    expect(cur.board.clearings.C1.warriors.ALLIANCE).toBe(2);
    expect(cur.board.clearings.C1.slots[0]).toEqual({
      kind: 'BUILDING',
      owner: 'wa',
      type: 'ALLIANCE_BASE_FOX',
    });
    expect(cur.factions.alliance!.officers).toBe(1);
    expect(cur.pendingDecision?.reason).toBe('FIELD_HOSPITALS');

    cur = applyDecision(cur, 'mq', {
      kind: 'CHOOSE_OPTION',
      optionId: 'CARD:tax_collector_fox_1',
    }).state;
    expect(cur.board.clearings.C2.warriors.MARQUISE).toBe(2);

    // End Birdsong spread step
    if (cur.pendingDecision?.reason === 'WA_SPREAD_CLEARING') {
      cur = applyDecision(cur, 'wa', { kind: 'CHOOSE_OPTION', optionId: 'DONE' }).state;
    }
    expect(cur.pendingDecision).toBeNull();
    assertInvariants(cur);
  });

  it('enforces Spread Sympathy adjacency, Martial Law (+1 cost for >=3 enemy warriors), and Keep veto', () => {
    const state = createScenarioState({
      players: [
        {
          id: 'wa',
          faction: 'ALLIANCE',
          allianceSupporters: ['item_boot_rabbit_1', 'ambush_bird_1'],
        },
        { id: 'mq', faction: 'MARQUISE' },
      ],
      placements: [
        { clearingId: 'C1', tokens: { ALLIANCE_SYMPATHY: 1 } }, // 1 sympathy on map -> track cost = 1
        { clearingId: 'C5', warriors: { MARQUISE: 3 } }, // RABBIT, adjacent to C1, Martial Law => cost 2!
        { clearingId: 'C9', tokens: { MARQUISE_KEEP: 1 } }, // adjacent to C1, Keep blocks placement!
      ],
      execStack: [{ kind: 'WA_BIRDSONG', playerId: 'wa', stage: 'SPREAD' }],
    });

    const reg = buildHookRegistry(state);
    expect(getAllianceSympathyCost(state, 'C5', reg)).toBe(2);
    // C9 blocked by Keep, C10 is RABBIT adjacent to C1 without Martial Law (cost 1)
    expect(getLegalSpreadSympathyClearings(state, 'wa', reg)).toEqual(['C5', 'C10']);

    let cur = pump(state).state;
    cur = applyDecision(cur, 'wa', { kind: 'CHOOSE_OPTION', optionId: 'SPREAD:C5' }).state;
    // Exact 2 supporters auto-spent -> C5 gains Sympathy, +1 VP (column 2)
    expect(cur.board.clearings.C5.tokens.ALLIANCE_SYMPATHY).toBe(1);
    expect(cur.players.wa!.vp).toBe(1);
    expect(cur.factions.alliance!.supporters).toHaveLength(0);
    assertInvariants(cur);
  });

  it('supports Daylight (Craft, Mobilize respecting 5-cap with 0 bases, Train with Base) and Evening Military Ops (Organize + Base Draw)', () => {
    const state = createScenarioState({
      players: [
        {
          id: 'wa',
          faction: 'ALLIANCE',
          hand: ['item_bag_mouse_1', 'favor_fox_1', 'sappers_bird_1'],
          allianceOfficers: 1,
          allianceSupporters: ['ambush_bird_1', 'tax_collector_fox_1', 'favor_mouse_1', 'favor_rabbit_1'], // 4 supporters
        },
        { id: 'mq', faction: 'MARQUISE' },
      ],
      placements: [
        { clearingId: 'C2', tokens: { MARQUISE_KEEP: 1 } },
        { clearingId: 'C11', tokens: { ALLIANCE_SYMPATHY: 1 } }, // MOUSE sympathy -> crafts Mouse-in-a-Sack (+1 VP)
        {
          clearingId: 'C1', // FOX Base built -> Train allowed, Evening draws 1 + 1 = 2 cards!
          warriors: { ALLIANCE: 1 },
          buildings: [{ owner: 'wa', type: 'ALLIANCE_BASE_FOX' }],
          tokens: { ALLIANCE_SYMPATHY: 1 },
        },
        {
          clearingId: 'C9', // MOUSE without Sympathy -> Organize allowed!
          warriors: { ALLIANCE: 1 },
        },
      ],
      execStack: [
        { kind: 'PHASE_DRIVER', phase: 'EVENING', stage: 'START' },
        { kind: 'PHASE_DRIVER', phase: 'DAYLIGHT', stage: 'START' },
      ],
    });

    let cur = pump(state).state;
    // Daylight: Craft Mouse-in-a-Sack (+1 VP)
    cur = applyDecision(cur, 'wa', { kind: 'CHOOSE_OPTION', optionId: 'CRAFT:item_bag_mouse_1' }).state;
    expect(cur.players.wa!.vp).toBe(1);

    // Mobilize sappers_bird_1 -> supporters = 5
    cur = applyDecision(cur, 'wa', { kind: 'CHOOSE_OPTION', optionId: 'MOBILIZE' }).state;
    cur = applyDecision(cur, 'wa', { kind: 'CHOOSE_CARDS', cardIds: ['sappers_bird_1'] }).state;
    expect(cur.factions.alliance!.supporters).toHaveLength(5);

    // Train favor_fox_1 -> +1 Officer (now 2 Officers)
    cur = applyDecision(cur, 'wa', { kind: 'CHOOSE_OPTION', optionId: 'TRAIN' }).state;
    cur = applyDecision(cur, 'wa', { kind: 'CHOOSE_CARDS', cardIds: ['favor_fox_1'] }).state;
    expect(cur.factions.alliance!.officers).toBe(2);

    // Hand is now empty -> Daylight auto-advances straight to Evening Military Ops!
    expect(cur.pendingDecision?.reason).toBe('WA_MILITARY_OPS_HUB');

    // Evening: 2 Military Ops -> 1) Organize in C9 (placed 3rd sympathy -> +1 VP), 2) Recruit in C1
    cur = applyDecision(cur, 'wa', { kind: 'CHOOSE_OPTION', optionId: 'ORGANIZE' }).state;
    cur = applyDecision(cur, 'wa', { kind: 'CHOOSE_LOCATION', locationId: 'C9' }).state;
    expect(cur.board.clearings.C9.tokens.ALLIANCE_SYMPATHY).toBe(1);
    expect(cur.board.clearings.C9.warriors.ALLIANCE).toBeUndefined();
    expect(cur.players.wa!.vp).toBe(2);

    cur = applyDecision(cur, 'wa', { kind: 'CHOOSE_OPTION', optionId: 'RECRUIT' }).state;
    expect(cur.board.clearings.C1.warriors.ALLIANCE).toBe(2);

    // Evening draws 1 + 1 Base = 2 cards (had 0 -> now 2)
    expect(cur.pendingDecision).toBeNull();
    expect(cur.players.wa!.hand).toHaveLength(2);
    assertInvariants(cur);
  });
});
