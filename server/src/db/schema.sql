PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,
  avatar TEXT NOT NULL,
  session_token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  host_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('lobby', 'playing', 'finished', 'closed')),
  game_mode TEXT NOT NULL CHECK (game_mode IN ('classic_5x5', 'bingo_90')),
  max_players INTEGER NOT NULL CHECK (max_players >= 2 AND max_players <= 15),
  winning_patterns_json TEXT NOT NULL,
  call_interval_ms INTEGER NOT NULL DEFAULT 20000,
  last_activity_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS room_members (
  room_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  is_online INTEGER NOT NULL DEFAULT 1,
  is_ready INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (room_id, player_id),
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS game_sessions (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  round_number INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('playing', 'finished')),
  started_at TEXT NOT NULL,
  ended_at TEXT,
  winner_id TEXT,
  winning_pattern TEXT,
  current_turn_player_id TEXT,
  turn_started_at TEXT,
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (winner_id) REFERENCES players(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS bingo_cards (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  game_mode TEXT NOT NULL CHECK (game_mode IN ('classic_5x5', 'bingo_90')),
  grid_json TEXT NOT NULL,
  grid_signature TEXT NOT NULL,
  marked_numbers_json TEXT NOT NULL DEFAULT '[]',
  is_custom INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  UNIQUE (room_id, player_id),
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS called_numbers (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  call_order INTEGER NOT NULL,
  called_at TEXT NOT NULL,
  called_by_player_id TEXT,
  called_by_nickname TEXT,
  UNIQUE (session_id, number),
  UNIQUE (session_id, call_order),
  FOREIGN KEY (session_id) REFERENCES game_sessions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS winning_claims (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  room_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  is_valid INTEGER NOT NULL,
  matched_pattern TEXT,
  reason TEXT,
  claimed_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES game_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  nickname TEXT NOT NULL,
  avatar TEXT NOT NULL,
  message TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 0,
  sent_at TEXT NOT NULL,
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_rooms_code ON rooms(code);
CREATE INDEX IF NOT EXISTS idx_room_members_room ON room_members(room_id);
CREATE INDEX IF NOT EXISTS idx_game_sessions_room ON game_sessions(room_id);
CREATE INDEX IF NOT EXISTS idx_called_numbers_session ON called_numbers(session_id);
CREATE INDEX IF NOT EXISTS idx_bingo_cards_room_player ON bingo_cards(room_id, player_id);
