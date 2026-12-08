import { describe, expect, it } from 'vitest';
import {
  applyDecision,
  buildHookRegistry,
  findMarquiseConnectedWood,
  pump,
} from '../src/index.js';
import { assertInvariants, createScenarioState } from '@root/testkit';

describe('Marquise de Cat Turn FSM', () => {
  it('places Wood in Birdsong (auto when plenty, prompt when woodSupply < sawmills)', () => {
    const state = createScenarioState({
      players: [
        { id: 'mq', faction: 'MARQUISE' },
        { id: 'ey', faction: 'EYRIE' },
      ],
      placements: [
        {
          clearingId: 'C1',
          buildings: [{ owner: 'mq', type: 'MARQUISE_SAWMILL' }],
          tokens: { MARQUISE_KEEP: 1, MARQUISE_WOOD: 4 },
        },
        {
          clearingId: 'C2',
          buildings: [{ owner: 'mq', type: 'MARQUISE_SAWMILL' }],
          tokens: { MARQUISE_WOOD: 3 },
        },
      ],
      execStack: [
        {
          kind: 'MARQUISE_BIRDSONG',
          playerId: 'mq',
          remainingSawmillClearings: ['C1', 'C2'],
        },
      ],
    });
    // 8 total wood - 7 on board = 1 in woodSupply, 2 Sawmills -> must choose!
    const r1 = pump(state);
    expect(r1.state.pendingDecision?.reason).toBe('MARQUISE_WOOD_PLACEMENT');
    const r2 = applyDecision(r1.state, 'mq', { kind: 'CHOOSE_LOCATION', locationId: 'C2' });
    expect(r2.state.pendingDecision).toBeNull();
    expect(r2.state.board.clearings.C2.tokens.MARQUISE_WOOD).toBe(4);
    expect(r2.state.factions.marquise!.woodSupply).toBe(0);
    assertInvariants(r2.state);
  });

  it('enforces BFS connected wood rule (blocked by enemy-ruled clearing) and scores Build VP', () => {
    // Path C1 -- C5 -- C2. Marquise rules C1 (wood=2) and C2 (empty slot), Eyrie rules C5 (wood=2 stranded)!
    const state = createScenarioState({
      players: [
        { id: 'mq', faction: 'MARQUISE' },
        { id: 'ey', faction: 'EYRIE' },
      ],
      placements: [
        { clearingId: 'C1', warriors: { MARQUISE: 2 }, tokens: { MARQUISE_KEEP: 1, MARQUISE_WOOD: 2 } },
        { clearingId: 'C5', warriors: { EYRIE: 2 }, tokens: { MARQUISE_WOOD: 2 } },
        { clearingId: 'C2', warriors: { MARQUISE: 2 }, tokens: { MARQUISE_WOOD: 1 } },
      ],
      execStack: [{ kind: 'MARQUISE_DAYLIGHT', playerId: 'mq', stage: 'ACTIONS' }],
    });

    const reg = buildHookRegistry(state);
    // From C2, Marquise only reaches C2 (1 wood) because C5 is ruled by Eyrie!
    expect(findMarquiseConnectedWood(state, 'C2', 'mq', reg)).toEqual({
      connectedClearings: ['C2'],
      totalWood: 1,
    });

    // Build 1st Sawmill in C2 (cost 0 wood, +0 VP), then 2nd Sawmill in C2 (cost 1 wood, +1 VP)
    let cur = pump(state).state;
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_OPTION', optionId: 'BUILD' }).state;
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_LOCATION', locationId: 'C2' }).state;
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_OPTION', optionId: 'MARQUISE_SAWMILL' }).state;
    expect(cur.players.mq!.vp).toBe(0);

    // 2nd Build: Sawmill column 2 costs 1 wood (+1 VP) -> spends C2's 1 wood
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_OPTION', optionId: 'BUILD' }).state;
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_LOCATION', locationId: 'C2' }).state;
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_OPTION', optionId: 'MARQUISE_SAWMILL' }).state;
    expect(cur.players.mq!.vp).toBe(1);
    expect(cur.board.clearings.C2.tokens.MARQUISE_WOOD).toBeUndefined();
    assertInvariants(cur);
  });

  it('supports March (2 moves), Recruit (once/turn), Overwork, Hawks for Hire (+1 action), and Evening draw', () => {
    const state = createScenarioState({
      players: [
        { id: 'mq', faction: 'MARQUISE', hand: ['ambush_bird_1', 'favor_fox_1'] },
        { id: 'ey', faction: 'EYRIE' },
      ],
      placements: [
        {
          clearingId: 'C1', // FOX
          warriors: { MARQUISE: 3 },
          buildings: [{ owner: 'mq', type: 'MARQUISE_SAWMILL' }],
          tokens: { MARQUISE_KEEP: 1 },
        },
        {
          clearingId: 'C5',
          buildings: [
            { owner: 'mq', type: 'MARQUISE_RECRUITER' },
            { owner: 'mq', type: 'MARQUISE_RECRUITER' },
          ],
        },
        {
          clearingId: 'C9',
          buildings: [{ owner: 'mq', type: 'MARQUISE_RECRUITER' }], // 3 recruiters total -> +1 draw bonus (2 cards)
        },
      ],
      execStack: [
        { kind: 'PHASE_DRIVER', phase: 'EVENING', stage: 'START' },
        { kind: 'PHASE_DRIVER', phase: 'DAYLIGHT', stage: 'START' },
      ],
    });

    let cur = pump(state).state;
    // Action 1: RECRUIT (+1 warrior in C5, C5, C9)
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_OPTION', optionId: 'RECRUIT' }).state;
    expect(cur.board.clearings.C5.warriors.MARQUISE).toBe(2);
    expect(cur.board.clearings.C9.warriors.MARQUISE).toBe(1);
    expect(cur.turn.flags.marquiseRecruitedThisTurn).toBe(true);

    // Action 2: MARCH (1st move C1 -> C5, skip 2nd move)
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_OPTION', optionId: 'MARCH' }).state;
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_MOVE', from: 'C1', to: 'C5', count: 2 }).state;
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_OPTION', optionId: 'DONE' }).state;
    expect(cur.board.clearings.C5.warriors.MARQUISE).toBe(4);

    // Action 3: OVERWORK in C1 using favor_fox_1 -> +1 wood in C1
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_OPTION', optionId: 'OVERWORK' }).state;
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_LOCATION', locationId: 'C1' }).state;
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_CARDS', cardIds: ['favor_fox_1'] }).state;
    expect(cur.board.clearings.C1.tokens.MARQUISE_WOOD).toBe(1);
    expect(cur.turn.flags.marquiseActionsRemaining).toBe(0);

    // Hawks for Hire: spend ambush_bird_1 for +1 action -> Recruit is NOT offered again (1/turn!)
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_OPTION', optionId: 'HAWKS:ambush_bird_1' }).state;
    expect(cur.turn.flags.marquiseActionsRemaining).toBe(1);
    if (cur.pendingDecision?.kind === 'CHOOSE_OPTION') {
      expect(cur.pendingDecision.options.some((o) => o.id === 'RECRUIT')).toBe(false);
    }

    // End Daylight -> Evening draws 1 + 1 (for 3 Recruiters) = 2 cards!
    cur = applyDecision(cur, 'mq', { kind: 'CHOOSE_OPTION', optionId: 'END_DAYLIGHT' }).state;
    expect(cur.pendingDecision).toBeNull();
    expect(cur.players.mq!.hand).toHaveLength(2);
    assertInvariants(cur);
  });
});
