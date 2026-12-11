import { describe, expect, it } from 'vitest';
import type { RedactedEvent } from '@root/engine';
import type { ServerMessage } from '@root/shared';
import { LocalHotSeatTransport } from '../src/localHotSeatTransport.js';
import { extractPlaybackUpdates, hasBlockingBeat, type PlaybackBeat } from '../src/ui/playback.js';

function getInitialView() {
  const transport = new LocalHotSeatTransport(
    {
      gameId: 'pb-test',
      seed: 'pb-seed',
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

describe('extractPlaybackUpdates chronological transition ordering', () => {
  it('emits EYRIE_LEADER_CHOSEN (with Viziers) before TURN_STARTED and uses Amanecer from PHASE_CHANGED', () => {
    const view = getInitialView();
    const events: RedactedEvent[] = [
      {
        seq: 5,
        type: 'EYRIE_LEADER_CHOSEN',
        revealsHiddenInfo: false,
        playerId: 'p2',
        leaderId: 'CHARISMATIC',
      },
      {
        seq: 5,
        type: 'TURN_STARTED',
        revealsHiddenInfo: false,
        playerId: 'p1',
        roundNumber: 1,
      },
      {
        seq: 5,
        type: 'PHASE_CHANGED',
        revealsHiddenInfo: false,
        playerId: 'p1',
        phase: 'BIRDSONG',
      },
    ];

    const { beats } = extractPlaybackUpdates(view, events, null, false);
    expect(beats.length).toBe(2);
    expect(beats[0]!.tier).toBe('T1');
    expect(beats[1]!.tier).toBe('T1');
    if (beats[0]!.tier === 'T1' && beats[1]!.tier === 'T1') {
      expect(beats[0]!.title).toContain('Carismático');
      expect(beats[0]!.subtitle).toContain('Visires Leales: Reclutar · Combatir');
      expect(beats[1]!.title).toContain('Turno de Marquesado Gatuno');
      expect(beats[1]!.subtitle).toContain('Amanecer');
    }
  });

  it('flushes pre-turn T4 deltas before TURN_STARTED and post-turn T4 deltas after TURN_STARTED', () => {
    const view = getInitialView();
    const events: RedactedEvent[] = [
      {
        seq: 6,
        type: 'BUILDING_PLACED',
        revealsHiddenInfo: false,
        playerId: 'p2',
        clearingId: 'C3',
        buildingType: 'EYRIE_ROOST',
        slotIndex: 0,
      },
      {
        seq: 6,
        type: 'TURN_STARTED',
        revealsHiddenInfo: false,
        playerId: 'p1',
        roundNumber: 2,
      },
      {
        seq: 6,
        type: 'PHASE_CHANGED',
        revealsHiddenInfo: false,
        playerId: 'p1',
        phase: 'BIRDSONG',
      },
      {
        seq: 6,
        type: 'TOKEN_PLACED',
        revealsHiddenInfo: false,
        playerId: 'p1',
        clearingId: 'C1',
        tokenType: 'MARQUISE_WOOD',
        count: 1,
      },
    ];

    const { beats } = extractPlaybackUpdates(view, events, null, false);
    expect(beats.map((b) => b.tier)).toEqual(['T4', 'T1', 'T4']);
    if (beats[0]!.tier === 'T4' && beats[1]!.tier === 'T1' && beats[2]!.tier === 'T4') {
      expect(beats[0]!.deltas[0]!.clearingId).toBe('C3');
      expect(beats[1]!.title).toContain('Turno de Marquesado Gatuno');
      expect(beats[2]!.deltas[0]!.clearingId).toBe('C1');
    }
  });

  it('emits EYRIE_TURMOIL and CARD_CRAFTED strictly before TURN_STARTED', () => {
    const view = getInitialView();
    const events: RedactedEvent[] = [
      {
        seq: 9,
        type: 'CARD_CRAFTED',
        revealsHiddenInfo: false,
        playerId: 'p2',
        cardId: 'item_sword_fox_1',
        itemId: 'sword_1',
        vpGained: 2,
      },
      {
        seq: 9,
        type: 'EYRIE_TURMOIL',
        revealsHiddenInfo: false,
        playerId: 'p2',
        birdCount: 2,
        vpLost: 2,
        purgedCardIds: ['ambush_bird_1'],
      },
      {
        seq: 9,
        type: 'TURN_STARTED',
        revealsHiddenInfo: false,
        playerId: 'p1',
        roundNumber: 3,
      },
      {
        seq: 9,
        type: 'PHASE_CHANGED',
        revealsHiddenInfo: false,
        playerId: 'p1',
        phase: 'BIRDSONG',
      },
    ];

    const { beats } = extractPlaybackUpdates(view, events, null, false);
    expect(beats.map((b) => b.tier)).toEqual(['T2', 'T1', 'T1']);
    if (beats[0]!.tier === 'T2' && beats[1]!.tier === 'T1' && beats[2]!.tier === 'T1') {
      expect(beats[0]!.cardId).toBe('item_sword_fox_1');
      expect(beats[1]!.title).toContain('Crisis del Nido');
      expect(beats[2]!.title).toContain('Turno de Marquesado Gatuno');
    }
  });

  it('emits T2 beats for CARD_DISCARDED and CARDS_DRAWN (HAND) in chronological order relative to TURN_STARTED', () => {
    const view = getInitialView();
    const events: RedactedEvent[] = [
      {
        seq: 11,
        type: 'CARD_DISCARDED',
        revealsHiddenInfo: false,
        playerId: 'p2',
        cardId: 'item_tea_fox_1',
        from: 'HAND',
      },
      {
        seq: 11,
        type: 'CARDS_DRAWN',
        revealsHiddenInfo: true,
        playerId: 'p2',
        destination: 'HAND',
        count: 1,
        cardIds: ['armorers_bird_1'],
        deckReshuffled: false,
      },
      {
        seq: 11,
        type: 'TURN_STARTED',
        revealsHiddenInfo: false,
        playerId: 'p1',
        roundNumber: 4,
      },
      {
        seq: 11,
        type: 'PHASE_CHANGED',
        revealsHiddenInfo: false,
        playerId: 'p1',
        phase: 'BIRDSONG',
      },
    ];

    const { beats } = extractPlaybackUpdates(view, events, null, false);
    expect(beats.map((b) => b.tier)).toEqual(['T2', 'T2', 'T1']);
    if (beats[0]!.tier === 'T2' && beats[1]!.tier === 'T2' && beats[2]!.tier === 'T1') {
      expect(beats[0]!.tag).toBe('DESCARTE');
      expect(beats[0]!.cardId).toBe('item_tea_fox_1');
      expect(beats[1]!.tag).toBe('ROBO');
      expect(beats[1]!.cardId).toBe('armorers_bird_1');
      expect(beats[2]!.title).toContain('Turno de Marquesado Gatuno');
    }
  });

  it('flushes Marquise final placement, Eyrie auto-placement, and emits T1 transition before SETUP_EYRIE_LEADER', () => {
    const view = getInitialView();
    view.pendingDecision = {
      kind: 'CHOOSE_OPTION',
      playerId: 'p2',
      reason: 'SETUP_EYRIE_LEADER',
      options: [{ id: 'CHARISMATIC', label: 'Charismatic' }],
    };

    const events: RedactedEvent[] = [
      {
        seq: 4,
        type: 'BUILDING_PLACED',
        revealsHiddenInfo: false,
        playerId: 'p1',
        clearingId: 'C1',
        buildingType: 'MARQUISE_RECRUITER',
        slotIndex: 0,
      },
      {
        seq: 4,
        type: 'SETUP_STEP_COMPLETED',
        revealsHiddenInfo: false,
        playerId: 'p1',
        faction: 'MARQUISE',
        detail: 'SETUP_COMPLETE',
      },
      {
        seq: 4,
        type: 'BUILDING_PLACED',
        revealsHiddenInfo: false,
        playerId: 'p2',
        clearingId: 'C3',
        buildingType: 'EYRIE_ROOST',
        slotIndex: 0,
      },
      {
        seq: 4,
        type: 'WARRIORS_PLACED',
        revealsHiddenInfo: false,
        playerId: 'p2',
        clearingId: 'C3',
        count: 6,
        source: 'PLACE',
      },
    ];

    const { beats } = extractPlaybackUpdates(view, events, null, false, {
      deciderId: 'p1',
      reason: 'SETUP_MARQUISE_BUILDING',
    });

    expect(beats.map((b) => b.tier)).toEqual(['T4', 'T4', 'T1']);
    expect(hasBlockingBeat(beats[0]!, beats.slice(1))).toBe(true);
    if (beats[2]!.tier === 'T1') {
      expect(beats[2]!.faction).toBe('EYRIE');
      expect(beats[2]!.title).toBe('Preparación: El Nido de Águilas');
    }
  });

  it('emits EYRIE_LEADER_CHOSEN and T1 Vagabond transition when Alliance auto-setup precedes SETUP_VAGABOND_CHARACTER', () => {
    const transport = new LocalHotSeatTransport(
      {
        gameId: 'pb-test-4p',
        seed: 'pb-seed-4p',
        players: [
          { id: 'p1', faction: 'MARQUISE' },
          { id: 'p2', faction: 'EYRIE' },
          { id: 'p3', faction: 'ALLIANCE' },
          { id: 'p4', faction: 'VAGABOND' },
        ],
      },
      null,
    );
    const messages: ServerMessage[] = [];
    transport.subscribe((m) => messages.push(m))();
    const initial = messages[0]!;
    if (initial.type !== 'STATE_SYNC') throw new Error('Expected STATE_SYNC');

    const view = initial.view;
    view.pendingDecision = {
      kind: 'CHOOSE_OPTION',
      playerId: 'p4',
      reason: 'SETUP_VAGABOND_CHARACTER',
      options: [{ id: 'THIEF', label: 'Thief' }],
    };

    const events: RedactedEvent[] = [
      {
        seq: 5,
        type: 'EYRIE_LEADER_CHOSEN',
        revealsHiddenInfo: false,
        playerId: 'p2',
        leaderId: 'DESPOT',
      },
      {
        seq: 5,
        type: 'SETUP_STEP_COMPLETED',
        revealsHiddenInfo: false,
        playerId: 'p2',
        faction: 'EYRIE',
        detail: 'LEADER_DESPOT',
      },
      {
        seq: 5,
        type: 'CARDS_DRAWN',
        revealsHiddenInfo: true,
        playerId: 'p3',
        destination: 'SUPPORTERS',
        count: 3,
        deckReshuffled: false,
      },
      {
        seq: 5,
        type: 'SETUP_STEP_COMPLETED',
        revealsHiddenInfo: false,
        playerId: 'p3',
        faction: 'ALLIANCE',
        detail: 'DREW_3_SUPPORTERS',
      },
    ];

    const { beats } = extractPlaybackUpdates(view, events, null, false, {
      deciderId: 'p2',
      reason: 'SETUP_EYRIE_LEADER',
    });

    expect(beats.map((b) => b.tier)).toEqual(['T1', 'T1']);
    if (beats[0]!.tier === 'T1' && beats[1]!.tier === 'T1') {
      expect(beats[0]!.title).toContain('Déspota');
      expect(beats[1]!.title).toBe('Preparación: El Vagabundo');
      expect(beats[1]!.subtitle).toContain('Alianza preparó 3 Partidarios');
    }
  });

  it('emits character T1 beat with characterId between SETUP_VAGABOND_CHARACTER and SETUP_VAGABOND_FOREST', () => {
    const transport = new LocalHotSeatTransport(
      {
        gameId: 'pb-test-vb',
        seed: 'pb-seed-vb',
        players: [
          { id: 'p1', faction: 'MARQUISE' },
          { id: 'p2', faction: 'VAGABOND' },
        ],
      },
      null,
    );
    const messages: ServerMessage[] = [];
    transport.subscribe((m) => messages.push(m))();
    const initial = messages[0]!;
    if (initial.type !== 'STATE_SYNC') throw new Error('Expected STATE_SYNC');

    const view = initial.view;
    view.factions.vagabond!.character = 'RANGER';
    view.pendingDecision = {
      kind: 'CHOOSE_LOCATION',
      playerId: 'p2',
      reason: 'SETUP_VAGABOND_FOREST',
      locationIds: ['F1', 'F2'],
    };

    const { beats } = extractPlaybackUpdates(view, [], null, false, {
      deciderId: 'p2',
      reason: 'SETUP_VAGABOND_CHARACTER',
    });

    expect(beats.map((b) => b.tier)).toEqual(['T1']);
    if (beats[0]!.tier === 'T1') {
      expect(beats[0]!.faction).toBe('VAGABOND');
      expect(beats[0]!.characterId).toBe('RANGER');
      expect(beats[0]!.title).toBe('Personaje: Montaraz');
    }
  });
});

describe('hasBlockingBeat decision bar gating', () => {
  const t1: PlaybackBeat = {
    id: 'b-t1',
    tier: 'T1',
    faction: 'MARQUISE',
    title: 'Turno',
    subtitle: 'Amanecer',
    durationMs: 1700,
  };
  const t2: PlaybackBeat = {
    id: 'b-t2',
    tier: 'T2',
    faction: 'EYRIE',
    cardId: 'item_tea_fox_1',
    tag: 'DESCARTE',
    subtitle: 'Descartó Té',
    durationMs: 1850,
  };
  const t3: PlaybackBeat = {
    id: 'b-t3',
    tier: 'T3',
    kind: 'MOVE',
    faction: 'MARQUISE',
    from: 'C1',
    to: 'C2',
    count: 2,
    durationMs: 720,
  };
  const t4: PlaybackBeat = {
    id: 'b-t4',
    tier: 'T4',
    deltas: [],
    durationMs: 1050,
  };

  it('blocks when activeBeat is T1 or T2', () => {
    expect(hasBlockingBeat(t1, [])).toBe(true);
    expect(hasBlockingBeat(t2, [])).toBe(true);
  });

  it('blocks when a T1 or T2 beat is still pending in playbackQueue', () => {
    expect(hasBlockingBeat(t4, [t2, t1])).toBe(true);
    expect(hasBlockingBeat(t3, [t1])).toBe(true);
  });

  it('does not block when only T3/T4 or no beats remain', () => {
    expect(hasBlockingBeat(null, [])).toBe(false);
    expect(hasBlockingBeat(t3, [t4])).toBe(false);
    expect(hasBlockingBeat(t4, [])).toBe(false);
  });
});
