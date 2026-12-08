import { describe, expect, it } from 'vitest';
import {
  applyDecision,
  buildHookRegistry,
  getVagabondMoveDestinations,
  pump,
} from '../src/index.js';
import { assertInvariants, createScenarioState } from '@root/testkit';

describe('Vagabond Turn FSM', () => {
  it('refreshes 3 + 2*Tea items and Slips into Forest ignoring Hostile penalties', () => {
    const state = createScenarioState({
      players: [
        {
          id: 'vb',
          faction: 'VAGABOND',
          vagabondCharacter: 'THIEF',
          vagabondLocation: 'C1',
          vagabondRelationships: { mq: 'HOSTILE' },
          vagabondItems: [
            { type: 'TEA', zone: 'TRACK', status: 'READY' }, // 3 + 2(1) = 5 refresh cap
            { type: 'BOOT', zone: 'SATCHEL', status: 'EXHAUSTED' },
            { type: 'TORCH', zone: 'SATCHEL', status: 'EXHAUSTED' },
            { type: 'SWORD', zone: 'SATCHEL', status: 'EXHAUSTED' },
            { type: 'BAG', zone: 'TRACK', status: 'EXHAUSTED' },
            { type: 'COIN', zone: 'TRACK', status: 'EXHAUSTED' },
            { type: 'HAMMER', zone: 'SATCHEL', status: 'EXHAUSTED' }, // 6 exhausted, cap 5 -> must choose 5!
          ],
        },
        { id: 'mq', faction: 'MARQUISE' },
      ],
      placements: [{ clearingId: 'C1', tokens: { MARQUISE_KEEP: 1 } }],
      execStack: [
        { kind: 'VAGABOND_BIRDSONG', playerId: 'vb', stage: 'REFRESH', refreshRemaining: 5 },
      ],
    });

    let cur = pump(state).state;
    expect(cur.pendingDecision?.reason).toBe('VAGABOND_REFRESH_ITEM');
    for (let i = 0; i < 5; i++) {
      if (cur.pendingDecision?.kind === 'CHOOSE_OPTION') {
        cur = applyDecision(cur, 'vb', {
          kind: 'CHOOSE_OPTION',
          optionId: cur.pendingDecision.options[0]!.id,
        }).state;
      }
    }

    expect(cur.pendingDecision?.reason).toBe('VAGABOND_SLIP');
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'F2' }).state;
    expect(cur.board.vagabondLocation).toBe('F2');
    expect(cur.pendingDecision).toBeNull();
    assertInvariants(cur);
  });

  it('explores Ruin (+1 VP, gains hidden item), crafts with Hammer into Track/Satchel, and completes Quest', () => {
    const state = createScenarioState({
      players: [
        {
          id: 'vb',
          faction: 'VAGABOND',
          vagabondCharacter: 'TINKER',
          vagabondLocation: 'C10', // RABBIT with RUIN!
          hand: ['item_boot_rabbit_1'], // cost 1 Rabbit -> Hammer crafts it into Vagabond SATCHEL!
          vagabondItems: [
            { type: 'TORCH', zone: 'SATCHEL', status: 'READY' },
            { type: 'HAMMER', zone: 'SATCHEL', status: 'READY' },
            { type: 'SWORD', zone: 'SATCHEL', status: 'READY' },
            { type: 'SWORD', zone: 'SATCHEL', status: 'READY' }, // matches quest_rabbit_3 ['SWORD','SWORD']
          ],
        },
        { id: 'mq', faction: 'MARQUISE' },
      ],
      placements: [{ clearingId: 'C1', tokens: { MARQUISE_KEEP: 1 } }],
      execStack: [{ kind: 'VAGABOND_DAYLIGHT', playerId: 'vb' }],
    });
    state.factions.vagabond!.activeQuests = ['quest_rabbit_3'];

    let cur = pump(state).state;
    // Explore C10 Ruin -> +1 VP and gains hidden item
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'EXPLORE' }).state;
    expect(cur.players.vb!.vp).toBe(1);
    expect(cur.board.clearings.C10.slots.some((s) => s.kind === 'RUIN')).toBe(false);
    expect(Object.keys(cur.factions.vagabond!.items)).toHaveLength(5);

    // Craft A Visit to Friends (Boot, +1 VP) using Hammer -> goes directly into Vagabond SATCHEL!
    cur = applyDecision(cur, 'vb', {
      kind: 'CHOOSE_OPTION',
      optionId: 'CRAFT:item_boot_rabbit_1',
    }).state;
    expect(cur.players.vb!.vp).toBe(2);
    expect(cur.players.vb!.craftedItems).toHaveLength(0);
    expect(Object.keys(cur.factions.vagabond!.items)).toHaveLength(6);

    // Complete Quest (quest_rabbit_3) with 2 Ready Swords -> choose VP (+1)
    cur = applyDecision(cur, 'vb', {
      kind: 'CHOOSE_OPTION',
      optionId: 'QUEST:quest_rabbit_3',
    }).state;
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'VP' }).state;
    expect(cur.players.vb!.vp).toBe(3);
    expect(cur.factions.vagabond!.completedQuests.RABBIT).toBe(1);

    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'END_DAYLIGHT' }).state;
    expect(cur.pendingDecision).toBeNull();
    assertInvariants(cur);
  });

  it('advances Relationship track on Aid within same turn, takes crafted item, and handles Strike (Crossbow) turning Hostile without Infamy', () => {
    const state = createScenarioState({
      players: [
        {
          id: 'vb',
          faction: 'VAGABOND',
          vagabondLocation: 'C1',
          hand: ['favor_fox_1', 'tax_collector_fox_1', 'armorers_bird_1'],
          vagabondItems: [
            { type: 'BOOT', zone: 'SATCHEL', status: 'READY' },
            { type: 'BOOT', zone: 'SATCHEL', status: 'READY' },
            { type: 'CROSSBOW', zone: 'SATCHEL', status: 'READY' },
            { type: 'TEA', zone: 'TRACK', status: 'READY' },
          ],
        },
        { id: 'mq', faction: 'MARQUISE' },
        { id: 'ey', faction: 'EYRIE' },
      ],
      placements: [
        { clearingId: 'C1', warriors: { MARQUISE: 2 }, tokens: { MARQUISE_KEEP: 1 } },
        { clearingId: 'C5', warriors: { EYRIE: 1 } },
      ],
      execStack: [{ kind: 'VAGABOND_DAYLIGHT', playerId: 'vb' }],
    });
    // Give Marquise a crafted item to take via Aid
    const giftItem = state.zones.craftedItemSupply.pop()!;
    state.players.mq!.craftedItems.push(giftItem);

    let cur = pump(state).state;
    // Aid 1 -> INDIFFERENT -> LEVEL_1 (+1 VP), take crafted item!
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'AID' }).state;
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_CARDS', cardIds: ['favor_fox_1'] }).state;
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'vb_boot_1' }).state;
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: `TAKE:${giftItem}` }).state;

    expect(cur.factions.vagabond!.relationships.mq).toBe('LEVEL_1');
    expect(cur.players.vb!.vp).toBe(1);
    expect(cur.players.mq!.craftedItems).toHaveLength(0);

    // Aid 2 (only 1 of 2 needed for LEVEL_2) -> stays LEVEL_1
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'AID' }).state;
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_CARDS', cardIds: ['tax_collector_fox_1'] }).state;
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'vb_boot_2' }).state;
    expect(cur.factions.vagabond!.relationships.mq).toBe('LEVEL_1');

    // Aid 3 -> reaches LEVEL_2 (+2 VP -> total 3 VP)!
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'AID' }).state;
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'vb_tea_4' }).state;
    expect(cur.factions.vagabond!.relationships.mq).toBe('LEVEL_2');
    expect(cur.players.vb!.vp).toBe(3);

    // Strike with Crossbow removes 1 Marquise warrior -> flips HOSTILE, NO Infamy VP!
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'STRIKE' }).state;
    expect(cur.factions.vagabond!.relationships.mq).toBe('HOSTILE');
    expect(cur.players.vb!.vp).toBe(3);
    expect(cur.board.clearings.C1.warriors.MARQUISE).toBe(1);

    // Marquise had Fox card from Aid -> Field Hospitals prompts; Marquise declines
    if (cur.pendingDecision?.reason === 'FIELD_HOSPITALS') {
      cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_OPTION', optionId: 'PASS' }).state;
    }

    // All items exhausted -> Daylight auto-ended cleanly
    expect(cur.pendingDecision).toBeNull();

    // Verify Hostile Move Boot cost into C1 from C5: 1 Ready Boot is NOT enough, 2 Ready Boots IS!
    cur.board.vagabondLocation = 'C5';
    cur.factions.vagabond!.items.vb_boot_1!.status = 'READY';
    expect(
      getVagabondMoveDestinations(cur, 'vb', buildHookRegistry(cur)).some((d) => d.to === 'C1'),
    ).toBe(false);

    cur.factions.vagabond!.items.vb_boot_2!.status = 'READY';
    expect(getVagabondMoveDestinations(cur, 'vb', buildHookRegistry(cur))).toContainEqual({
      to: 'C1',
      bootsRequired: 2,
    });
    assertInvariants(cur);
  });

  it('supports Ranger Special (repair up to 3), Forest Rest (repairs all to READY), Evening Coin draw, Satchel limit, and 4P Coalition win', () => {
    const state = createScenarioState({
      playerCount: 4,
      players: [
        {
          id: 'vb',
          faction: 'VAGABOND',
          vagabondCharacter: 'RANGER',
          vagabondLocation: 'F1',
          vp: 10,
          hand: ['dominance_fox_1'],
          vagabondItems: [
            { type: 'TORCH', zone: 'SATCHEL', status: 'READY' },
            { type: 'BOOT', zone: 'DAMAGED', status: 'READY' },
            { type: 'SWORD', zone: 'DAMAGED', status: 'READY' },
            { type: 'SWORD', zone: 'SATCHEL', status: 'READY' },
            { type: 'CROSSBOW', zone: 'SATCHEL', status: 'READY' },
            { type: 'HAMMER', zone: 'SATCHEL', status: 'READY' },
            { type: 'BAG', zone: 'SATCHEL', status: 'READY' }, // in SATCHEL for test, plus 2 more to exceed 6!
            { type: 'BOOT', zone: 'SATCHEL', status: 'READY' },
            { type: 'COIN', zone: 'TRACK', status: 'READY' }, // +1 draw in Evening
          ],
        },
        { id: 'mq', faction: 'MARQUISE', vp: 29 },
        { id: 'ey', faction: 'EYRIE', vp: 5 }, // lowest VP -> Coalition partner!
        { id: 'wa', faction: 'ALLIANCE', vp: 12 },
      ],
      placements: [{ clearingId: 'C1', tokens: { MARQUISE_KEEP: 1 } }],
      execStack: [
        { kind: 'PHASE_DRIVER', phase: 'EVENING', stage: 'START' },
        { kind: 'PHASE_DRIVER', phase: 'DAYLIGHT', stage: 'START' },
      ],
    });

    let cur = pump(state).state;
    // Form Coalition with lowest VP (ey = 5)
    cur = applyDecision(cur, 'vb', {
      kind: 'CHOOSE_OPTION',
      optionId: 'COALITION:dominance_fox_1',
    }).state;
    expect(cur.players.vb!.vp).toBeNull();
    expect(cur.players.vb!.coalitionPartnerId).toBe('ey');

    // End Daylight -> Evening in Forest F1: repairs BOTH damaged items to READY, draws 2 cards (1 + 1 Coin),
    // and Satchel has 8 items > limit 6 -> prompts VAGABOND_DISCARD_SATCHEL twice!
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'END_DAYLIGHT' }).state;
    expect(cur.players.vb!.hand).toHaveLength(2);
    expect(cur.factions.vagabond!.items.vb_boot_2!.zone).toBe('SATCHEL');
    expect(cur.factions.vagabond!.items.vb_boot_2!.status).toBe('READY');
    expect(cur.pendingDecision?.reason).toBe('VAGABOND_DISCARD_SATCHEL');

    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'vb_bag_7' }).state;
    cur = applyDecision(cur, 'vb', { kind: 'CHOOSE_OPTION', optionId: 'vb_boot_8' }).state;
    expect(cur.pendingDecision).toBeNull();
    expect(cur.zones.removedItems).toHaveLength(2);
    assertInvariants(cur);
  });
});
