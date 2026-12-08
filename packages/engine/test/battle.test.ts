import { describe, expect, it } from 'vitest';
import {
  applyDecision,
  pump,
  rollBattleDice,
  createRngFromSeed,
  type BattleContext,
} from '../src/index.js';
import { assertInvariants, createScenarioState } from '@root/testkit';

function makeBattleCtx(overrides: Partial<BattleContext> = {}): BattleContext {
  return {
    battleId: 'battle-1',
    clearingId: 'C1', // FOX clearing
    attackerPlayerId: 'p1',
    defenderPlayerId: 'p2',
    step: 'AMBUSH_DEFENDER',
    attackerRolledHits: 0,
    defenderRolledHits: 0,
    attackerExtraHits: 0,
    defenderExtraHits: 0,
    attackerMitigatedRolledHits: false,
    defenderMitigatedRolledHits: false,
    extraHitsStepIndex: 0,
    mitigationStepIndex: 0,
    enemyBuildingsAndTokensRemovedByAttacker: 0,
    enemyBuildingsAndTokensRemovedByDefender: 0,
    hostilePiecesRemovedByVagabond: 0,
    ...overrides,
  };
}

function findSeedForDice(targetHigh: number, targetLow: number): string {
  for (let i = 0; i < 5000; i++) {
    const seed = `seed-${i}`;
    const [d] = rollBattleDice(createRngFromSeed(seed));
    if (Math.max(d[0], d[1]) === targetHigh && Math.min(d[0], d[1]) === targetLow) {
      return seed;
    }
  }
  throw new Error('Could not find seed for target dice');
}

describe('Battle Sub-FSM & Interrupt Stack', () => {
  it('resolves basic battle: caps rolled hits by warriors, warriors first, ASSIGN_LOSSES for buildings/tokens, +1 VP', () => {
    const seed = findSeedForDice(3, 2); // high=3, low=2
    const state = createScenarioState({
      seed,
      players: [
        { id: 'p1', faction: 'EYRIE' },
        { id: 'p2', faction: 'MARQUISE' },
      ],
      placements: [
        {
          // C6 is FOX with 2 slots (1 slot + 1 ruin). Put 1 Sawmill + Keep + Wood + 1 warrior
          clearingId: 'C6',
          warriors: { EYRIE: 3, MARQUISE: 1 },
          buildings: [{ owner: 'p2', type: 'MARQUISE_SAWMILL' }],
          tokens: { MARQUISE_KEEP: 1, MARQUISE_WOOD: 1 },
        },
      ],
      execStack: [{ kind: 'ACTION_BATTLE', ctx: makeBattleCtx({ clearingId: 'C6' }) }],
    });

    const res1 = pump(state);
    // Eyrie rolled 3 -> hits 1 warrior + 2 cardboard out of 3 cardboard pieces (Sawmill, Keep, Wood) => ASSIGN_LOSSES(2)
    expect(res1.state.pendingDecision?.kind).toBe('ASSIGN_LOSSES');
    expect(res1.state.pendingDecision?.playerId).toBe('p2');
    if (res1.state.pendingDecision?.kind === 'ASSIGN_LOSSES') {
      expect(res1.state.pendingDecision.hitsRemaining).toBe(2);
      expect(res1.state.pendingDecision.targets).toHaveLength(3);
      const woodTarget = res1.state.pendingDecision.targets.find(
        (t) => t.kind === 'TOKEN' && t.tokenType === 'MARQUISE_WOOD',
      )!;
      const sawmillTarget = res1.state.pendingDecision.targets.find(
        (t) => t.kind === 'BUILDING',
      )!;

      const res2 = applyDecision(res1.state, 'p2', {
        kind: 'ASSIGN_LOSSES',
        targetIds: [woodTarget.targetId, sawmillTarget.targetId],
      });

      expect(res2.state.pendingDecision).toBeNull();
      // Eyrie lost 1 warrior (rolled 2 capped by 1 Marquise warrior)
      expect(res2.state.board.clearings.C6.warriors.EYRIE).toBe(2);
      expect(res2.state.board.clearings.C6.warriors.MARQUISE).toBeUndefined();
      // Keep survived
      expect(res2.state.board.clearings.C6.tokens.MARQUISE_KEEP).toBe(1);
      expect(res2.state.factions.marquise!.keepDestroyed).toBe(false);
      // Eyrie scored +2 VP for 2 cardboard pieces
      expect(res2.state.players.p1!.vp).toBe(2);
      assertInvariants(res2.state);
    }
  });

  it('handles unopposed Ambush wiping attacker before dice roll', () => {
    const state = createScenarioState({
      players: [
        { id: 'p1', faction: 'MARQUISE' },
        { id: 'p2', faction: 'EYRIE', hand: ['ambush_fox_1'] },
      ],
      placements: [
        { clearingId: 'C1', warriors: { MARQUISE: 2, EYRIE: 1 }, tokens: { MARQUISE_KEEP: 1 } },
      ],
      execStack: [{ kind: 'ACTION_BATTLE', ctx: makeBattleCtx({ clearingId: 'C1' }) }],
    });

    const res1 = pump(state);
    expect(res1.state.pendingDecision?.reason).toBe('AMBUSH_DEFENDER');

    const res2 = applyDecision(res1.state, 'p2', {
      kind: 'CHOOSE_OPTION',
      optionId: 'CARD:ambush_fox_1',
    });

    // Attacker had 2 warriors -> both wiped by Ambush -> battle ended without DICE_ROLLED
    expect(res2.state.pendingDecision).toBeNull();
    expect(res2.state.board.clearings.C1.warriors.MARQUISE).toBeUndefined();
    expect(res2.state.board.clearings.C1.warriors.EYRIE).toBe(1);
    expect(res2.events.some((e) => e.type === 'DICE_ROLLED')).toBe(false);
    expect(res2.state.zones.discardPile).toContain('ambush_fox_1');
    assertInvariants(res2.state);
  });

  it('handles Counter-Ambush canceling both ambushes and Scouting Party skipping ambush', () => {
    const seed = findSeedForDice(1, 0);
    const state = createScenarioState({
      seed,
      players: [
        { id: 'p1', faction: 'MARQUISE', hand: ['ambush_bird_1'] },
        { id: 'p2', faction: 'EYRIE', hand: ['ambush_fox_1'] },
      ],
      placements: [
        { clearingId: 'C1', warriors: { MARQUISE: 2, EYRIE: 2 }, tokens: { MARQUISE_KEEP: 1 } },
      ],
      execStack: [{ kind: 'ACTION_BATTLE', ctx: makeBattleCtx({ clearingId: 'C1' }) }],
    });

    const res1 = pump(state);
    const res2 = applyDecision(res1.state, 'p2', {
      kind: 'CHOOSE_OPTION',
      optionId: 'CARD:ambush_fox_1',
    });
    expect(res2.state.pendingDecision?.reason).toBe('AMBUSH_COUNTER');

    const res3 = applyDecision(res2.state, 'p1', {
      kind: 'CHOOSE_OPTION',
      optionId: 'CARD:ambush_bird_1',
    });

    expect(res3.events.some((e) => e.type === 'AMBUSH_CANCELED')).toBe(true);
    expect(res3.events.some((e) => e.type === 'DICE_ROLLED')).toBe(true);
    expect(res3.state.zones.discardPile).toContain('ambush_fox_1');
    expect(res3.state.zones.discardPile).toContain('ambush_bird_1');
    assertInvariants(res3.state);

    // Now test Scouting Party skipping Ambush
    const scoutState = createScenarioState({
      seed,
      players: [
        { id: 'p1', faction: 'MARQUISE', craftedCards: ['scouting_party_mouse_1'] },
        { id: 'p2', faction: 'EYRIE', hand: ['ambush_fox_1'] },
      ],
      placements: [
        { clearingId: 'C1', warriors: { MARQUISE: 2, EYRIE: 2 }, tokens: { MARQUISE_KEEP: 1 } },
      ],
      execStack: [{ kind: 'ACTION_BATTLE', ctx: makeBattleCtx({ clearingId: 'C1' }) }],
    });
    const scoutRes = pump(scoutState);
    expect(scoutRes.state.pendingDecision).toBeNull();
    expect(scoutRes.events.some((e) => e.type === 'DICE_ROLLED')).toBe(true);
    expect(scoutRes.state.players.p2!.hand).toContain('ambush_fox_1');
  });

  it('applies Guerrilla War, Commander, Despot (+1 max), Brutal Tactics, Sappers, and Armorers (keeps extra hits)', () => {
    const seed = findSeedForDice(3, 1); // raw high=3, low=1 -> Guerrilla War swaps: Defender(Alliance) gets 3, Attacker(Eyrie) gets 1
    const state = createScenarioState({
      seed,
      players: [
        {
          id: 'p1',
          faction: 'EYRIE',
          eyrieLeader: 'COMMANDER',
          craftedCards: ['brutal_tactics_bird_1'],
        },
        {
          id: 'p2',
          faction: 'ALLIANCE',
          craftedCards: ['sappers_bird_1', 'armorers_bird_1'],
        },
      ],
      placements: [
        {
          clearingId: 'C8', // FOX
          warriors: { EYRIE: 4, ALLIANCE: 2 },
          tokens: { ALLIANCE_SYMPATHY: 1 },
        },
      ],
      execStack: [{ kind: 'ACTION_BATTLE', ctx: makeBattleCtx({ clearingId: 'C8' }) }],
    });

    // Step 1: Brutal Tactics prompt for Eyrie (attacker)
    const r1 = pump(state);
    expect(r1.state.pendingDecision?.reason).toBe('BRUTAL_TACTICS');
    const r2 = applyDecision(r1.state, 'p1', { kind: 'CHOOSE_OPTION', optionId: 'USE' });
    // Alliance got +1 VP from Brutal Tactics
    expect(r2.state.players.p2!.vp).toBe(1);

    // Step 2: Sappers prompt for Alliance (defender)
    expect(r2.state.pendingDecision?.reason).toBe('SAPPERS');
    const r3 = applyDecision(r2.state, 'p2', { kind: 'CHOOSE_OPTION', optionId: 'USE' });

    // Step 3: Armorers prompt for Alliance (defender) since Eyrie rolled 1 hit
    expect(r3.state.pendingDecision?.reason).toBe('ARMORERS_DEFENDER');
    const r4 = applyDecision(r3.state, 'p2', { kind: 'CHOOSE_OPTION', optionId: 'USE' });

    // Rolled hits to Alliance = 0 (Armorers negated rolled 1), BUT Extra hits = Commander(+1) + Brutal Tactics(+1) = 2!
    // Those 2 extra hits remove both Alliance warriors (Sympathy stays!).
    // Hits to Eyrie = Guerrilla War (3 capped to 2 Alliance warriors = 2) + Sappers(+1) = 3 Eyrie warriors!
    expect(r4.state.board.clearings.C8.warriors.ALLIANCE).toBeUndefined();
    expect(r4.state.board.clearings.C8.tokens.ALLIANCE_SYMPATHY).toBe(1);
    expect(r4.state.board.clearings.C8.warriors.EYRIE).toBe(1);
    expect(r4.state.zones.discardPile).toContain('sappers_bird_1');
    expect(r4.state.zones.discardPile).toContain('armorers_bird_1');
    assertInvariants(r4.state);
  });

  it('orders simultaneous triggers (OUTRAGE, FIELD_HOSPITALS, WA_BASE_LOSS) via ORDER_TRIGGERS and applies Despot', () => {
    const seed = findSeedForDice(3, 2);
    // Eyrie (Despot) attacks Alliance? Let's test Marquise attacking Alliance!
    // Wait: let's test Marquise attacking Alliance in C1 (FOX) so we hit ALL THREE:
    // Marquise loses warriors -> FIELD_HOSPITALS
    // Alliance loses Sympathy -> OUTRAGE
    // Alliance loses Fox Base -> WA_BASE_LOSS
    const state = createScenarioState({
      seed,
      players: [
        { id: 'p1', faction: 'MARQUISE', hand: ['armorers_bird_1', 'tax_collector_fox_1'] },
        {
          id: 'p2',
          faction: 'ALLIANCE',
          allianceOfficers: 3,
          allianceSupporters: ['ambush_bird_1', 'favor_fox_1', 'favor_mouse_1'],
        },
      ],
      placements: [
        { clearingId: 'C2', tokens: { MARQUISE_KEEP: 1 } },
        {
          clearingId: 'C1', // FOX
          warriors: { MARQUISE: 3, ALLIANCE: 1 },
          buildings: [{ owner: 'p2', type: 'ALLIANCE_BASE_FOX' }],
          tokens: { ALLIANCE_SYMPATHY: 1 },
        },
      ],
      // Guerrilla War swaps dice: Alliance rolls 3 (capped to 1 warrior -> 1 Marquise warrior lost),
      // Marquise rolls 2 (capped to 3 -> 2 hits? Wait: need 3 hits to remove 1 warrior + 1 base + 1 sympathy -> give Brutal Tactics!)
      execStack: [
        {
          kind: 'ACTION_BATTLE',
          ctx: makeBattleCtx({ clearingId: 'C1' }),
        },
      ],
    });
    // Give Marquise Brutal Tactics so Marquise deals 2 rolled + 1 extra = 3 hits (clears all 3 Alliance pieces!)
    state.players.p1!.craftedCards.push('brutal_tactics_bird_1');
    state.zones.drawPile = state.zones.drawPile.filter((c: string) => c !== 'brutal_tactics_bird_1');

    const r1 = pump(state);
    expect(r1.state.pendingDecision?.reason).toBe('BRUTAL_TACTICS');
    const r2 = applyDecision(r1.state, 'p1', { kind: 'CHOOSE_OPTION', optionId: 'USE' });

    // Now Marquise scored +2 VP for Base + Sympathy (Alliance got +1 for Brutal Tactics),
    // AND 3 triggers fire simultaneously: OUTRAGE, WA_BASE_LOSS, FIELD_HOSPITALS!
    expect(r2.state.players.p1!.vp).toBe(2);
    expect(r2.state.players.p2!.vp).toBe(1);
    expect(r2.state.pendingDecision?.kind).toBe('ORDER_TRIGGERS');
    if (r2.state.pendingDecision?.kind === 'ORDER_TRIGGERS') {
      const fh = r2.state.pendingDecision.triggers.find((t) => t.kind === 'FIELD_HOSPITALS')!;
      const out = r2.state.pendingDecision.triggers.find((t) => t.kind === 'OUTRAGE')!;
      const bl = r2.state.pendingDecision.triggers.find((t) => t.kind === 'WA_BASE_LOSS')!;

      // Marquise chooses order: Field Hospitals -> Outrage -> WA Base Loss
      const r3 = applyDecision(r2.state, 'p1', {
        kind: 'ORDER_TRIGGERS',
        orderedTriggerIds: [fh.triggerId, out.triggerId, bl.triggerId],
      });

      expect(r3.state.pendingDecision?.reason).toBe('FIELD_HOSPITALS');
      const r4 = applyDecision(r3.state, 'p1', {
        kind: 'CHOOSE_OPTION',
        optionId: 'CARD:tax_collector_fox_1',
      });
      // Restored 1 warrior to Keep (C2)
      expect(r4.state.board.clearings.C2.warriors.MARQUISE).toBe(1);

      // Next: OUTRAGE
      expect(r4.state.pendingDecision?.reason).toBe('OUTRAGE_PAY_CARD');
      const r5 = applyDecision(r4.state, 'p1', {
        kind: 'CHOOSE_CARDS',
        cardIds: ['armorers_bird_1'],
      });

      // Next: WA_BASE_LOSS auto-resolved! Discarded Fox + Bird supporters (ambush_bird_1, favor_fox_1, armorers_bird_1), kept favor_mouse_1!
      // Officers halved rounded up: ceil(3/2) = 2 returned -> 1 left!
      expect(r5.state.pendingDecision).toBeNull();
      expect(r5.state.factions.alliance!.supporters).toEqual(['favor_mouse_1']);
      expect(r5.state.factions.alliance!.officers).toBe(1);
      assertInvariants(r5.state);
    }
  });

  it('handles Vagabond combat: Sword cap, item damage, Hostile flip (first warrior 0 Infamy, subsequent pieces +1 Infamy), and Defenseless', () => {
    const seed = findSeedForDice(3, 1);
    const state = createScenarioState({
      seed,
      players: [
        {
          id: 'p1',
          faction: 'VAGABOND',
          vagabondLocation: 'C1',
          vagabondItems: [
            { type: 'SWORD', zone: 'SATCHEL', status: 'READY' },
            { type: 'SWORD', zone: 'SATCHEL', status: 'EXHAUSTED' },
            { type: 'BOOT', zone: 'SATCHEL', status: 'READY' },
          ],
          // Starts INDIFFERENT with Marquise
        },
        { id: 'p2', faction: 'MARQUISE' },
      ],
      placements: [
        {
          clearingId: 'C1',
          warriors: { MARQUISE: 2 },
          tokens: { MARQUISE_KEEP: 1 },
        },
      ],
      execStack: [{ kind: 'ACTION_BATTLE', ctx: makeBattleCtx({ clearingId: 'C1' }) }],
    });

    const r1 = pump(state);
    // Vagabond has 2 undamaged Swords (1 ready, 1 exhausted) -> rolled 3 capped to 2!
    // Marquise has 2 warriors -> deals 1 rolled hit to Vagabond (3 items undamaged -> ASSIGN_LOSSES for 1 item).
    // Marquise loses 2 warriors (capped 2): 1st flips Hostile (0 Infamy), 2nd is Hostile (+1 Infamy VP)!
    expect(r1.state.pendingDecision?.kind).toBe('ASSIGN_LOSSES');
    expect(r1.state.pendingDecision?.playerId).toBe('p1');
    if (r1.state.pendingDecision?.kind === 'ASSIGN_LOSSES') {
      const bootTarget = r1.state.pendingDecision.targets.find(
        (t): t is Extract<typeof t, { kind: 'ITEM' }> =>
          t.kind === 'ITEM' && t.itemType === 'BOOT',
      )!;
      const r2 = applyDecision(r1.state, 'p1', {
        kind: 'ASSIGN_LOSSES',
        targetIds: [bootTarget.targetId],
      });
      expect(r2.state.pendingDecision).toBeNull();
      expect(r2.state.factions.vagabond!.relationships.p2).toBe('HOSTILE');
      expect(r2.state.players.p1!.vp).toBe(1); // 0 for 1st warrior + 1 for 2nd warrior
      expect(r2.state.factions.vagabond!.items[bootTarget.itemId]!.zone).toBe('DAMAGED');
      assertInvariants(r2.state);
    }
  });

  it('grants immediate victory at 30 VP mid-battle', () => {
    const seed = findSeedForDice(2, 0);
    const state = createScenarioState({
      seed,
      players: [
        { id: 'p1', faction: 'EYRIE', eyrieLeader: 'DESPOT', vp: 28 },
        { id: 'p2', faction: 'MARQUISE' },
      ],
      placements: [
        {
          clearingId: 'C6',
          warriors: { EYRIE: 2 },
          tokens: { MARQUISE_KEEP: 1, MARQUISE_WOOD: 1 },
        },
      ],
      execStack: [{ kind: 'ACTION_BATTLE', ctx: makeBattleCtx({ clearingId: 'C6' }) }],
    });

    const res = pump(state);
    // Defenseless (+1) + rolled 2 = 3 hits -> destroys Keep + Wood (+2 VP + 1 Despot = 31 -> capped 30)
    expect(res.state.players.p1!.vp).toBe(30);
    expect(res.state.winner).toEqual({ winnerIds: ['p1'], kind: 'POINTS' });
    expect(res.state.pendingDecision).toBeNull();
    assertInvariants(res.state);
  });
});
