import { describe, expect, it } from 'vitest';
import {
  projectState,
  pump,
  redactEvent,
  type DomainEvent,
} from '../src/index.js';
import { createScenarioState } from '@root/testkit';

describe('State Projection & Event Redaction (Players & Spectators)', () => {
  it('hides private hands, supporters, drawPile, ruins, and questDeck from rivals and spectators', () => {
    const state = createScenarioState({
      players: [
        { id: 'p1', faction: 'MARQUISE', hand: ['armorers_bird_1', 'favor_fox_1'] },
        {
          id: 'p2',
          faction: 'ALLIANCE',
          hand: ['sappers_bird_1'],
          allianceSupporters: ['ambush_bird_1', 'tax_collector_fox_1'],
        },
        { id: 'p3', faction: 'VAGABOND' },
      ],
      placements: [
        { clearingId: 'C1', warriors: { MARQUISE: 2 }, tokens: { MARQUISE_KEEP: 1 } },
        { clearingId: 'C5', tokens: { ALLIANCE_SYMPATHY: 1 } },
      ],
      execStack: [{ kind: 'ACTION_MOVE', playerId: 'p1', from: 'C1', to: 'C5', count: 1 }],
    });

    const pumped = pump(state).state; // pendingDecision for p1 (OUTRAGE_PAY_CARD)

    // View for p1 (Marquise)
    const viewP1 = projectState(pumped, 'p1');
    expect(viewP1.players.p1!.hand).toEqual(['armorers_bird_1', 'favor_fox_1']);
    expect(viewP1.players.p2!.hand).toBeUndefined();
    expect(viewP1.players.p2!.handCount).toBe(1);
    expect(viewP1.factions.alliance!.supporters).toBeUndefined();
    expect(viewP1.factions.alliance!.supportersCount).toBe(2);
    expect(viewP1.pendingDecision?.kind).toBe('CHOOSE_CARDS');
    expect(viewP1.board.clearings.C6.slots[1]).toEqual({ kind: 'RUIN' });

    // View for p2 (Alliance)
    const viewP2 = projectState(pumped, 'p2');
    expect(viewP2.players.p1!.hand).toBeUndefined();
    expect(viewP2.players.p2!.hand).toEqual(['sappers_bird_1']);
    expect(viewP2.factions.alliance!.supporters).toEqual([
      'ambush_bird_1',
      'tax_collector_fox_1',
    ]);
    expect(viewP2.pendingDecision).toEqual({
      kind: 'REDACTED',
      playerId: 'p1',
      reason: 'OUTRAGE_PAY_CARD',
    });

    // View for Spectator (viewerId = null)
    const viewSpec = projectState(pumped, null);
    expect(viewSpec.viewerId).toBeNull();
    expect(viewSpec.players.p1!.hand).toBeUndefined();
    expect(viewSpec.players.p2!.hand).toBeUndefined();
    expect(viewSpec.factions.alliance!.supporters).toBeUndefined();
    expect(viewSpec.pendingDecision?.kind).toBe('REDACTED');
  });

  it('redacts CARDS_DRAWN, HAND_REVEALED, and OUTRAGE_CARD_GIVEN appropriately', () => {
    const drawEvt: DomainEvent = {
      seq: 1,
      type: 'CARDS_DRAWN',
      revealsHiddenInfo: true,
      playerId: 'p1',
      destination: 'HAND',
      cardIds: ['favor_fox_1', 'armorers_bird_1'],
      deckReshuffled: false,
    };

    expect(redactEvent(drawEvt, 'p1')).toMatchObject({
      count: 2,
      cardIds: ['favor_fox_1', 'armorers_bird_1'],
    });
    expect(redactEvent(drawEvt, 'p2')).not.toHaveProperty('cardIds');
    expect(redactEvent(drawEvt, null)).not.toHaveProperty('cardIds');

    const revealEvt: DomainEvent = {
      seq: 2,
      type: 'HAND_REVEALED',
      revealsHiddenInfo: true,
      ownerId: 'p1',
      viewerTargetId: 'p2',
      cardIds: ['favor_fox_1'],
    };

    expect(redactEvent(revealEvt, 'p1')).toHaveProperty('cardIds');
    expect(redactEvent(revealEvt, 'p2')).toHaveProperty('cardIds');
    expect(redactEvent(revealEvt, 'p3')).not.toHaveProperty('cardIds');
    expect(redactEvent(revealEvt, null)).not.toHaveProperty('cardIds');

    const outrageEvt: DomainEvent = {
      seq: 3,
      type: 'OUTRAGE_CARD_GIVEN',
      revealsHiddenInfo: false,
      fromPlayerId: 'p1',
      alliancePlayerId: 'p2',
      clearingId: 'C5',
      cardId: 'armorers_bird_1',
      discardedForLimit: false,
    };

    expect(redactEvent(outrageEvt, 'p1')).toHaveProperty('cardId', 'armorers_bird_1');
    expect(redactEvent(outrageEvt, 'p2')).toHaveProperty('cardId', 'armorers_bird_1');
    expect(redactEvent(outrageEvt, 'p3')).not.toHaveProperty('cardId');
    expect(redactEvent(outrageEvt, null)).not.toHaveProperty('cardId');

    const mobEvt: DomainEvent = {
      seq: 4,
      type: 'WA_MOBILIZED',
      revealsHiddenInfo: false,
      alliancePlayerId: 'p2',
      cardId: 'sappers_bird_1',
    };
    expect(redactEvent(mobEvt, 'p2')).toHaveProperty('cardId', 'sappers_bird_1');
    expect(redactEvent(mobEvt, 'p1')).not.toHaveProperty('cardId');
    expect(redactEvent(mobEvt, null)).not.toHaveProperty('cardId');

    const aidEvt: DomainEvent = {
      seq: 5,
      type: 'VAGABOND_AIDED',
      revealsHiddenInfo: false,
      vagabondPlayerId: 'p3',
      targetPlayerId: 'p1',
      cardId: 'favor_fox_1',
    };
    expect(redactEvent(aidEvt, 'p3')).toHaveProperty('cardId', 'favor_fox_1');
    expect(redactEvent(aidEvt, 'p1')).toHaveProperty('cardId', 'favor_fox_1');
    expect(redactEvent(aidEvt, 'p2')).not.toHaveProperty('cardId');
    expect(redactEvent(aidEvt, null)).not.toHaveProperty('cardId');
  });
});
