import { describe, expect, it } from 'vitest';
import {
  ALL_CLEARING_IDS,
  ALL_FOREST_IDS,
  areClearingsConnectedByPath,
  areLocationsAdjacentForVagabond,
  AUTUMN_MAP,
  BASE_DECK_CARDS,
  BASE_QUESTS,
  FACTION_REACH,
} from '../src/index.js';

describe('Autumn Map & Base Deck Catalogs', () => {
  it('defines 12 clearings with 4 FOX, 4 RABBIT, 4 MOUSE, 4 ruins, and 4 corners', () => {
    expect(ALL_CLEARING_IDS).toHaveLength(12);
    const suits = { FOX: 0, RABBIT: 0, MOUSE: 0 };
    let ruins = 0;
    let corners = 0;

    for (const cId of ALL_CLEARING_IDS) {
      const c = AUTUMN_MAP.clearings[cId];
      suits[c.suit] += 1;
      if (c.hasRuinSlot) ruins += 1;
      if (c.isCorner) {
        corners += 1;
        expect(c.oppositeCornerId).toBeDefined();
        expect(AUTUMN_MAP.clearings[c.oppositeCornerId!]?.oppositeCornerId).toBe(cId);
      }
    }

    expect(suits).toEqual({ FOX: 4, RABBIT: 4, MOUSE: 4 });
    expect(ruins).toBe(4);
    expect(corners).toBe(4);
  });

  it('has symmetric path and river edges', () => {
    for (const cId of ALL_CLEARING_IDS) {
      const c = AUTUMN_MAP.clearings[cId];
      for (const neighbor of c.paths) {
        expect(areClearingsConnectedByPath(cId, neighbor)).toBe(true);
        expect(areClearingsConnectedByPath(neighbor, cId)).toBe(true);
      }
      for (const riverNeighbor of c.rivers) {
        expect(AUTUMN_MAP.clearings[riverNeighbor].rivers).toContain(cId);
      }
    }
  });

  it('has 7 forests with symmetric forest-forest adjacencies', () => {
    expect(ALL_FOREST_IDS).toHaveLength(7);
    for (const fId of ALL_FOREST_IDS) {
      const f = AUTUMN_MAP.forests[fId];
      expect(f.adjacentClearings.length).toBeGreaterThanOrEqual(3);
      for (const adjF of f.adjacentForests) {
        expect(AUTUMN_MAP.forests[adjF].adjacentForests).toContain(fId);
        expect(areLocationsAdjacentForVagabond(fId, adjF)).toBe(true);
      }
      for (const adjC of f.adjacentClearings) {
        expect(areLocationsAdjacentForVagabond(fId, adjC)).toBe(true);
        expect(areLocationsAdjacentForVagabond(adjC, fId)).toBe(true);
      }
    }
  });

  it('defines all 54 Base Deck cards with exact suit counts (14 Bird, 14 Fox, 13 Mouse, 13 Rabbit)', () => {
    expect(BASE_DECK_CARDS).toHaveLength(54);
    const ids = new Set(BASE_DECK_CARDS.map((c) => c.id));
    expect(ids.size).toBe(54);

    const suitCounts = { BIRD: 0, FOX: 0, MOUSE: 0, RABBIT: 0 };
    const kindCounts = { AMBUSH: 0, DOMINANCE: 0, ITEM: 0, IMMEDIATE: 0, PERSISTENT: 0 };
    for (const c of BASE_DECK_CARDS) {
      suitCounts[c.suit] += 1;
      kindCounts[c.kind] += 1;
    }

    expect(suitCounts).toEqual({ BIRD: 14, FOX: 14, MOUSE: 13, RABBIT: 13 });
    expect(kindCounts).toEqual({
      AMBUSH: 5,
      DOMINANCE: 4,
      ITEM: 20,
      IMMEDIATE: 3,
      PERSISTENT: 22,
    });
  });

  it('defines 15 quests (5 per clearing suit) and faction reach values', () => {
    expect(BASE_QUESTS).toHaveLength(15);
    expect(FACTION_REACH).toEqual({
      MARQUISE: 10,
      EYRIE: 7,
      VAGABOND: 5,
      ALLIANCE: 3,
    });
  });
});
