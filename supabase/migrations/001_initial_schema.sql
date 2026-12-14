-- Bingo Arena: Supabase PostgreSQL Schema with strict Row Level Security (RLS)
-- Guarantees that private Bingo cards are readable and writable ONLY by their owning player.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL CHECK (char_length(nickname) BETWEEN 2 AND 20),
  avatar TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  host_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('lobby', 'playing', 'finished', 'closed')),
  game_mode TEXT NOT NULL CHECK (game_mode IN ('classic_5x5', 'bingo_90')),
  max_players INTEGER NOT NULL CHECK (max_players BETWEEN 2 AND 15),
  winning_patterns JSONB NOT NULL,
  call_interval_ms INTEGER NOT NULL DEFAULT 5000,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE room_members (
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  is_online BOOLEAN NOT NULL DEFAULT true,
  is_ready BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, player_id)
);

CREATE TABLE game_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('playing', 'finished')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  winner_id UUID REFERENCES players(id) ON DELETE SET NULL,
  winning_pattern TEXT
);

CREATE TABLE bingo_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  game_mode TEXT NOT NULL CHECK (game_mode IN ('classic_5x5', 'bingo_90')),
  grid JSONB NOT NULL,
  grid_signature TEXT NOT NULL,
  marked_numbers JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_custom BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (room_id, player_id)
);

CREATE TABLE called_numbers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  call_order INTEGER NOT NULL,
  called_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, number),
  UNIQUE (session_id, call_order)
);

CREATE TABLE winning_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  is_valid BOOLEAN NOT NULL,
  matched_pattern TEXT,
  reason TEXT,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE bingo_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE called_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE winning_claims ENABLE ROW LEVEL SECURITY;

-- Critical Privacy Policy: Players can ONLY read/update their own bingo_cards!
-- Not even the room host can query another player's card.
CREATE POLICY "bingo_cards_owner_select" ON bingo_cards
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM players p
      WHERE p.id = bingo_cards.player_id
        AND p.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "bingo_cards_owner_upsert" ON bingo_cards
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM players p
      WHERE p.id = bingo_cards.player_id
        AND p.auth_user_id = auth.uid()
    )
  );

-- Room members can only see rooms they belong to (no public room directory!)
CREATE POLICY "rooms_member_select" ON rooms
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM room_members rm
      JOIN players p ON p.id = rm.player_id
      WHERE rm.room_id = rooms.id
        AND p.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "room_members_member_select" ON room_members
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM room_members self_rm
      JOIN players p ON p.id = self_rm.player_id
      WHERE self_rm.room_id = room_members.room_id
        AND p.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "called_numbers_member_select" ON called_numbers
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM game_sessions gs
      JOIN room_members rm ON rm.room_id = gs.room_id
      JOIN players p ON p.id = rm.player_id
      WHERE gs.id = called_numbers.session_id
        AND p.auth_user_id = auth.uid()
    )
  );
