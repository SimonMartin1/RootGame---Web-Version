import { describe, expect, it } from 'vitest';
import type { PlayerView } from '@root/engine';
import type { ServerMessage } from '@root/shared';
import { LocalHotSeatTransport } from '../src/localHotSeatTransport.js';
import { computeHandCardEligibility } from '../src/ui/cardEligibility.js';

function getInitialView(): PlayerView {
  const transport = new LocalHotSeatTransport(
    {
      gameId: 'elig-test',
      seed: 'elig-seed',
      players: [
        { id: 'p1', faction: 'MARQUISE' },
        { id: 'p2', faction: 'EYRIE' },
      ],
    },
    null,
  );
  const messages: ServerMessage[] = [];
  const unsub = transport.subscribe((m) => messages.push(m));
  unsub();
  const initial = messages[0]!;
  if (initial.type !== 'STATE_SYNC') {
    throw new Error('Expected STATE_SYNC');
  }
  return initial.view;
}

describe('computeHandCardEligibility', () => {
  it('marks only cards in CHOOSE_CARDS pool as eligible for the active viewer', () => {
    const base = getInitialView();
    const view: PlayerView = {
      ...base,
      viewerId: 'p2',
      pendingDecision: {
        kind: 'CHOOSE_CARDS',
        playerId: 'p2',
        reason: 'EYRIE_DECREE_CARD',
        pool: ['item_sword_fox_1', 'sapper_rabbit_1'],
        min: 0,
        max: 1,
      },
    };

    const res = computeHandCardEligibility(view);
    expect(res.isCardDecision).toBe(true);
    expect([...res.eligibleIds]).toEqual(['item_sword_fox_1', 'sapper_rabbit_1']);
    expect(res.directOptionByCardId.size).toBe(0);
  });

  it('extracts CARD: and CRAFT: option IDs for direct card clicks in CHOOSE_OPTION', () => {
    const base = getInitialView();
    const view: PlayerView = {
      ...base,
      viewerId: 'p1',
      pendingDecision: {
        kind: 'CHOOSE_OPTION',
        playerId: 'p1',
        reason: 'CRAFT_SELECT_CARD',
        options: [
          { id: 'CRAFT:item_tea_fox_1', label: 'Craft Tea' },
          { id: 'PASS', label: 'Pass' },
        ],
      },
    };

    const craftRes = computeHandCardEligibility(view);
    expect(craftRes.isCardDecision).toBe(true);
    expect(craftRes.eligibleIds.has('item_tea_fox_1')).toBe(true);
    expect(craftRes.directOptionByCardId.get('item_tea_fox_1')).toBe('CRAFT:item_tea_fox_1');

    const ambushView: PlayerView = {
      ...base,
      viewerId: 'p1',
      pendingDecision: {
        kind: 'CHOOSE_OPTION',
        playerId: 'p1',
        reason: 'AMBUSH_DEFENDER',
        options: [
          { id: 'CARD:ambush_fox_1', label: 'Play Ambush' },
          { id: 'PASS', label: 'Decline' },
        ],
      },
    };

    const ambushRes = computeHandCardEligibility(ambushView);
    expect(ambushRes.isCardDecision).toBe(true);
    expect(ambushRes.directOptionByCardId.get('ambush_fox_1')).toBe('CARD:ambush_fox_1');
  });

  it('returns inactive eligibility for rival turns and non-card decisions', () => {
    const base = getInitialView();
    const rivalView: PlayerView = {
      ...base,
      viewerId: 'p1',
      pendingDecision: {
        kind: 'CHOOSE_CARDS',
        playerId: 'p2',
        reason: 'EYRIE_DECREE_CARD',
        pool: ['item_sword_fox_1'],
        min: 1,
        max: 1,
      },
    };
    expect(computeHandCardEligibility(rivalView).isCardDecision).toBe(false);

    const locView: PlayerView = {
      ...base,
      viewerId: 'p1',
      pendingDecision: {
        kind: 'CHOOSE_LOCATION',
        playerId: 'p1',
        reason: 'SETUP_MARQUISE_CORNER',
        locationIds: ['C1', 'C2', 'C3', 'C4'],
      },
    };
    expect(computeHandCardEligibility(locView).isCardDecision).toBe(false);
    expect(computeHandCardEligibility(null).isCardDecision).toBe(false);
  });
});
