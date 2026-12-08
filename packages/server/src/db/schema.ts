import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { DecisionInput, DomainEvent, GameState, VictoryResult } from '@root/engine';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  username: text('username').notNull().unique(),
  recoveryHash: text('recovery_hash'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const games = pgTable('games', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(),
  status: text('status', { enum: ['LOBBY', 'IN_PROGRESS', 'FINISHED', 'ABORTED'] })
    .notNull()
    .default('LOBBY'),
  mapId: text('map_id').notNull().default('AUTUMN'),
  playerCount: smallint('player_count').notNull(),
  allowSpectators: boolean('allow_spectators').notNull().default(true),
  turnTimerSeconds: smallint('turn_timer_seconds'),
  seed: text('seed').notNull(),
  engineVersion: smallint('engine_version').notNull().default(1),
  currentSeq: integer('current_seq').notNull().default(0),
  irreversibleSeq: integer('irreversible_seq').notNull().default(0),
  stateJson: jsonb('state_json').$type<GameState | null>(),
  winnerJson: jsonb('winner_json').$type<VictoryResult | null>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const gamePlayers = pgTable(
  'game_players',
  {
    playerId: uuid('player_id').primaryKey().defaultRandom(),
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id),
    seatIndex: smallint('seat_index').notNull(),
    faction: text('faction', { enum: ['MARQUISE', 'EYRIE', 'ALLIANCE', 'VAGABOND'] }),
    isBot: boolean('is_bot').notNull().default(false),
    isReady: boolean('is_ready').notNull().default(false),
    isHost: boolean('is_host').notNull().default(false),
  },
  (table) => [
    uniqueIndex('uq_game_players_seat').on(table.gameId, table.seatIndex),
    uniqueIndex('uq_game_players_faction')
      .on(table.gameId, table.faction)
      .where(sql`${table.faction} IS NOT NULL`),
  ],
);

export const gameActions = pgTable(
  'game_actions',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    actorPlayerId: uuid('actor_player_id')
      .notNull()
      .references(() => gamePlayers.playerId),
    inputJson: jsonb('input_json').$type<DecisionInput>().notNull(),
    eventsJson: jsonb('events_json').$type<DomainEvent[]>().notNull(),
    revealsHiddenInfo: boolean('reveals_hidden_info').notNull().default(false),
    undoneAt: timestamp('undone_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_game_actions_active_seq')
      .on(table.gameId, table.seq)
      .where(sql`${table.undoneAt} IS NULL`),
  ],
);

export const gameSnapshots = pgTable(
  'game_snapshots',
  {
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    stateJson: jsonb('state_json').$type<GameState>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.gameId, table.seq] })],
);
