import type pg from 'pg';

export async function ensureDatabaseSchema(pool: pg.Pool): Promise<void> {
  await pool.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      username TEXT NOT NULL UNIQUE,
      recovery_hash TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS games (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'LOBBY' CHECK (status IN ('LOBBY','IN_PROGRESS','FINISHED','ABORTED')),
      map_id TEXT NOT NULL DEFAULT 'AUTUMN',
      player_count SMALLINT NOT NULL CHECK (player_count BETWEEN 2 AND 4),
      allow_spectators BOOLEAN NOT NULL DEFAULT true,
      turn_timer_seconds SMALLINT,
      seed TEXT NOT NULL,
      engine_version SMALLINT NOT NULL DEFAULT 1,
      current_seq INTEGER NOT NULL DEFAULT 0,
      irreversible_seq INTEGER NOT NULL DEFAULT 0,
      state_json JSONB,
      winner_json JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS game_players (
      player_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(id),
      seat_index SMALLINT NOT NULL,
      faction TEXT CHECK (faction IN ('MARQUISE','EYRIE','ALLIANCE','VAGABOND')),
      is_bot BOOLEAN NOT NULL DEFAULT false,
      is_ready BOOLEAN NOT NULL DEFAULT false,
      is_host BOOLEAN NOT NULL DEFAULT false
    );

    CREATE UNIQUE INDEX IF NOT EXISTS uq_game_players_seat
      ON game_players (game_id, seat_index);

    CREATE UNIQUE INDEX IF NOT EXISTS uq_game_players_faction
      ON game_players (game_id, faction)
      WHERE faction IS NOT NULL;

    CREATE TABLE IF NOT EXISTS game_actions (
      id BIGSERIAL PRIMARY KEY,
      game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      actor_player_id UUID NOT NULL REFERENCES game_players(player_id),
      input_json JSONB NOT NULL,
      events_json JSONB NOT NULL,
      reveals_hidden_info BOOLEAN NOT NULL DEFAULT false,
      undone_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE UNIQUE INDEX IF NOT EXISTS uq_game_actions_active_seq
      ON game_actions (game_id, seq)
      WHERE undone_at IS NULL;

    CREATE TABLE IF NOT EXISTS game_snapshots (
      game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      state_json JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (game_id, seq)
    );
  `);
}
