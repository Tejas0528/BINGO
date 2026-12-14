import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type {
  GameMode,
  WinningPattern,
  RoomStatus,
  PublicPlayerInfo,
  PublicRoomState,
  PublicGameSession,
  PrivateBingoCard,
  CalledNumberEntry,
  WinnerAnnouncement,
  ChatMessage,
} from '../../../shared/src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_CANDIDATES = [
  path.join(__dirname, 'schema.sql'),
  path.resolve(__dirname, '../../../../server/src/db/schema.sql'),
  path.resolve(process.cwd(), 'src/db/schema.sql'),
  path.resolve(process.cwd(), 'server/src/db/schema.sql'),
];
const SCHEMA_PATH = SCHEMA_CANDIDATES.find((p) => fs.existsSync(p)) ?? SCHEMA_CANDIDATES[0];

export interface PlayerRecord {
  id: string;
  nickname: string;
  avatar: string;
  session_token: string;
  created_at: string;
}

export interface RoomRecord {
  id: string;
  code: string;
  host_id: string;
  status: RoomStatus;
  game_mode: GameMode;
  max_players: number;
  winning_patterns_json: string;
  call_interval_ms: number;
  last_activity_at: string;
  created_at: string;
}

export class BingoDatabase {
  public readonly db: DatabaseSync;

  constructor(dbPath?: string) {
    const resolvedPath = dbPath ?? path.join(process.cwd(), 'data', 'bingo-arena.db');
    if (resolvedPath !== ':memory:') {
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    }
    this.db = new DatabaseSync(resolvedPath);
    const schema = fs.readFileSync(SCHEMA_PATH, 'utf-8');
    this.db.exec(schema);
    this.ensureMigrations();
  }

  private ensureMigrations(): void {
    const addColumnIfMissing = (table: string, col: string, def: string) => {
      const cols = this.db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
      if (!cols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
      }
    };
    addColumnIfMissing('game_sessions', 'current_turn_player_id', 'TEXT');
    addColumnIfMissing('game_sessions', 'turn_started_at', 'TEXT');
    addColumnIfMissing('called_numbers', 'called_by_player_id', 'TEXT');
    addColumnIfMissing('called_numbers', 'called_by_nickname', 'TEXT');
  }

  close(): void {
    this.db.close();
  }

  nowIso(): string {
    return new Date().toISOString();
  }

  generateId(): string {
    return crypto.randomUUID();
  }

  generateToken(): string {
    return crypto.randomBytes(24).toString('hex');
  }

  generateRoomCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 25; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += alphabet[crypto.randomInt(0, alphabet.length)];
      }
      const existing = this.db
        .prepare('SELECT id FROM rooms WHERE code = ?')
        .get(code) as { id: string } | undefined;
      if (!existing) return code;
    }
    throw new Error('Failed to generate unique room code');
  }

  createPlayer(nickname: string, avatar: string): PlayerRecord {
    const record: PlayerRecord = {
      id: this.generateId(),
      nickname,
      avatar,
      session_token: this.generateToken(),
      created_at: this.nowIso(),
    };
    this.db
      .prepare(
        'INSERT INTO players (id, nickname, avatar, session_token, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      .run(record.id, record.nickname, record.avatar, record.session_token, record.created_at);
    return record;
  }

  getPlayerByToken(token: string): PlayerRecord | null {
    const row = this.db
      .prepare('SELECT id, nickname, avatar, session_token, created_at FROM players WHERE session_token = ?')
      .get(token) as PlayerRecord | undefined;
    return row ?? null;
  }

  getPlayerById(playerId: string): PlayerRecord | null {
    const row = this.db
      .prepare('SELECT id, nickname, avatar, session_token, created_at FROM players WHERE id = ?')
      .get(playerId) as PlayerRecord | undefined;
    return row ?? null;
  }

  createRoom(params: {
    hostId: string;
    gameMode: GameMode;
    maxPlayers: number;
    winningPatterns: WinningPattern[];
    callIntervalMs: number;
  }): RoomRecord {
    const now = this.nowIso();
    const record: RoomRecord = {
      id: this.generateId(),
      code: this.generateRoomCode(),
      host_id: params.hostId,
      status: 'lobby',
      game_mode: params.gameMode,
      max_players: params.maxPlayers,
      winning_patterns_json: JSON.stringify(params.winningPatterns),
      call_interval_ms: params.callIntervalMs,
      last_activity_at: now,
      created_at: now,
    };

    this.db
      .prepare(
        `INSERT INTO rooms (
          id, code, host_id, status, game_mode, max_players, winning_patterns_json,
          call_interval_ms, last_activity_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.id,
        record.code,
        record.host_id,
        record.status,
        record.game_mode,
        record.max_players,
        record.winning_patterns_json,
        record.call_interval_ms,
        record.last_activity_at,
        record.created_at
      );

    this.addRoomMember(record.id, params.hostId);
    return record;
  }

  getRoomByCode(code: string): RoomRecord | null {
    const row = this.db
      .prepare('SELECT * FROM rooms WHERE code = ?')
      .get(code) as RoomRecord | undefined;
    return row ?? null;
  }

  getRoomById(roomId: string): RoomRecord | null {
    const row = this.db
      .prepare('SELECT * FROM rooms WHERE id = ?')
      .get(roomId) as RoomRecord | undefined;
    return row ?? null;
  }

  touchRoomActivity(roomId: string): void {
    this.db
      .prepare('UPDATE rooms SET last_activity_at = ? WHERE id = ?')
      .run(this.nowIso(), roomId);
  }

  updateRoomSettings(
    roomId: string,
    updates: {
      gameMode?: GameMode;
      maxPlayers?: number;
      winningPatterns?: WinningPattern[];
      callIntervalMs?: number;
    }
  ): void {
    const current = this.getRoomById(roomId);
    if (!current) return;

    const nextMode = updates.gameMode ?? current.game_mode;
    const nextMax = updates.maxPlayers ?? current.max_players;
    const nextPatterns = updates.winningPatterns
      ? JSON.stringify(updates.winningPatterns)
      : current.winning_patterns_json;
    const nextInterval = updates.callIntervalMs ?? current.call_interval_ms;

    this.db
      .prepare(
        `UPDATE rooms
         SET game_mode = ?, max_players = ?, winning_patterns_json = ?, call_interval_ms = ?, last_activity_at = ?
         WHERE id = ?`
      )
      .run(nextMode, nextMax, nextPatterns, nextInterval, this.nowIso(), roomId);
  }

  setRoomStatus(roomId: string, status: RoomStatus): void {
    this.db
      .prepare('UPDATE rooms SET status = ?, last_activity_at = ? WHERE id = ?')
      .run(status, this.nowIso(), roomId);
  }

  setRoomHost(roomId: string, newHostId: string): void {
    this.db
      .prepare('UPDATE rooms SET host_id = ?, last_activity_at = ? WHERE id = ?')
      .run(newHostId, this.nowIso(), roomId);
  }

  addRoomMember(roomId: string, playerId: string): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO room_members (room_id, player_id, is_online, is_ready, joined_at)
         VALUES (?, ?, 1, 0, ?)`
      )
      .run(roomId, playerId, this.nowIso());
    this.touchRoomActivity(roomId);
  }

  removeRoomMember(roomId: string, playerId: string): void {
    this.db
      .prepare('DELETE FROM room_members WHERE room_id = ? AND player_id = ?')
      .run(roomId, playerId);
    this.db
      .prepare('DELETE FROM bingo_cards WHERE room_id = ? AND player_id = ?')
      .run(roomId, playerId);
    this.touchRoomActivity(roomId);
  }

  isRoomMember(roomId: string, playerId: string): boolean {
    const row = this.db
      .prepare('SELECT 1 AS ok FROM room_members WHERE room_id = ? AND player_id = ?')
      .get(roomId, playerId) as { ok: number } | undefined;
    return Boolean(row);
  }

  isNicknameTakenInRoom(roomId: string, nickname: string): boolean {
    const row = this.db
      .prepare(
        `SELECT 1 AS taken
         FROM room_members rm
         JOIN players p ON p.id = rm.player_id
         WHERE rm.room_id = ? AND LOWER(p.nickname) = LOWER(?)`
      )
      .get(roomId, nickname) as { taken: number } | undefined;
    return Boolean(row);
  }

  getRoomMemberCount(roomId: string): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM room_members WHERE room_id = ?')
      .get(roomId) as { cnt: number };
    return row.cnt;
  }

  setMemberOnline(roomId: string, playerId: string, isOnline: boolean): void {
    this.db
      .prepare('UPDATE room_members SET is_online = ? WHERE room_id = ? AND player_id = ?')
      .run(isOnline ? 1 : 0, roomId, playerId);
    this.touchRoomActivity(roomId);
  }

  setMemberReady(roomId: string, playerId: string, isReady: boolean): void {
    this.db
      .prepare('UPDATE room_members SET is_ready = ? WHERE room_id = ? AND player_id = ?')
      .run(isReady ? 1 : 0, roomId, playerId);
    this.touchRoomActivity(roomId);
  }

  resetAllMembersReady(roomId: string): void {
    this.db
      .prepare('UPDATE room_members SET is_ready = 0 WHERE room_id = ?')
      .run(roomId);
  }

  /**
   * STRICT PRIVACY: Returns public player metadata ONLY.
   * NEVER selects or exposes grid_json, marked_numbers_json, or card progress.
   */
  getPublicPlayers(roomId: string, hostId: string): PublicPlayerInfo[] {
    const rows = this.db
      .prepare(
        `SELECT
           p.id,
           p.nickname,
           p.avatar,
           rm.is_online,
           rm.is_ready,
           rm.joined_at,
           CASE WHEN bc.id IS NOT NULL THEN 1 ELSE 0 END AS has_card
         FROM room_members rm
         JOIN players p ON p.id = rm.player_id
         LEFT JOIN bingo_cards bc ON bc.room_id = rm.room_id AND bc.player_id = rm.player_id
         WHERE rm.room_id = ?
         ORDER BY rm.joined_at ASC`
      )
      .all(roomId) as Array<{
      id: string;
      nickname: string;
      avatar: string;
      is_online: number;
      is_ready: number;
      joined_at: string;
      has_card: number;
    }>;

    return rows.map((r) => ({
      id: r.id,
      nickname: r.nickname,
      avatar: r.avatar,
      isHost: r.id === hostId,
      isOnline: Boolean(r.is_online),
      isReady: Boolean(r.is_ready),
      hasCard: Boolean(r.has_card),
      joinedAt: r.joined_at,
    }));
  }

  /**
   * PRIVATE ONLY: Fetches a single player's own Bingo card.
   * Must ONLY be called after verifying the requester owns `playerId`.
   */
  getPrivateCard(roomId: string, playerId: string): PrivateBingoCard | null {
    const row = this.db
      .prepare(
        `SELECT id, player_id, game_mode, grid_json, marked_numbers_json, is_custom, updated_at
         FROM bingo_cards
         WHERE room_id = ? AND player_id = ?`
      )
      .get(roomId, playerId) as
      | {
          id: string;
          player_id: string;
          game_mode: GameMode;
          grid_json: string;
          marked_numbers_json: string;
          is_custom: number;
          updated_at: string;
        }
      | undefined;

    if (!row) return null;

    return {
      id: row.id,
      playerId: row.player_id,
      gameMode: row.game_mode,
      grid: JSON.parse(row.grid_json) as (number | null)[][],
      markedNumbers: JSON.parse(row.marked_numbers_json) as number[],
      isCustom: Boolean(row.is_custom),
      updatedAt: row.updated_at,
    };
  }

  getOtherCardSignatures(roomId: string, excludePlayerId: string): Set<string> {
    const rows = this.db
      .prepare('SELECT grid_signature FROM bingo_cards WHERE room_id = ? AND player_id != ?')
      .all(roomId, excludePlayerId) as Array<{ grid_signature: string }>;
    return new Set(rows.map((r) => r.grid_signature));
  }

  upsertPrivateCard(params: {
    roomId: string;
    playerId: string;
    gameMode: GameMode;
    grid: (number | null)[][];
    signature: string;
    isCustom: boolean;
    markedNumbers?: number[];
  }): PrivateBingoCard {
    const existing = this.getPrivateCard(params.roomId, params.playerId);
    const now = this.nowIso();
    const marked = params.markedNumbers ?? [];

    if (existing) {
      this.db
        .prepare(
          `UPDATE bingo_cards
           SET game_mode = ?, grid_json = ?, grid_signature = ?, marked_numbers_json = ?, is_custom = ?, updated_at = ?
           WHERE room_id = ? AND player_id = ?`
        )
        .run(
          params.gameMode,
          JSON.stringify(params.grid),
          params.signature,
          JSON.stringify(marked),
          params.isCustom ? 1 : 0,
          now,
          params.roomId,
          params.playerId
        );
      return {
        id: existing.id,
        playerId: params.playerId,
        gameMode: params.gameMode,
        grid: params.grid,
        markedNumbers: marked,
        isCustom: params.isCustom,
        updatedAt: now,
      };
    }

    const id = this.generateId();
    this.db
      .prepare(
        `INSERT INTO bingo_cards (
          id, room_id, player_id, game_mode, grid_json, grid_signature, marked_numbers_json, is_custom, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        params.roomId,
        params.playerId,
        params.gameMode,
        JSON.stringify(params.grid),
        params.signature,
        JSON.stringify(marked),
        params.isCustom ? 1 : 0,
        now
      );

    return {
      id,
      playerId: params.playerId,
      gameMode: params.gameMode,
      grid: params.grid,
      markedNumbers: marked,
      isCustom: params.isCustom,
      updatedAt: now,
    };
  }

  updateCardMarkedNumbers(roomId: string, playerId: string, markedNumbers: number[]): void {
    this.db
      .prepare(
        'UPDATE bingo_cards SET marked_numbers_json = ?, updated_at = ? WHERE room_id = ? AND player_id = ?'
      )
      .run(JSON.stringify(markedNumbers), this.nowIso(), roomId, playerId);
  }

  clearAllCardMarksInRoom(roomId: string): void {
    this.db
      .prepare("UPDATE bingo_cards SET marked_numbers_json = '[]', updated_at = ? WHERE room_id = ?")
      .run(this.nowIso(), roomId);
  }

  deleteAllCardsInRoom(roomId: string): void {
    this.db.prepare('DELETE FROM bingo_cards WHERE room_id = ?').run(roomId);
  }

  createGameSession(
    roomId: string,
    firstTurnPlayerId: string | null,
    turnDurationMs: number
  ): PublicGameSession {
    const prev = this.db
      .prepare('SELECT COALESCE(MAX(round_number), 0) AS max_round FROM game_sessions WHERE room_id = ?')
      .get(roomId) as { max_round: number };

    const id = this.generateId();
    const roundNumber = prev.max_round + 1;
    const startedAt = this.nowIso();
    const turnStartedAt = firstTurnPlayerId ? startedAt : null;

    this.db
      .prepare(
        `INSERT INTO game_sessions (
          id, room_id, round_number, status, started_at, current_turn_player_id, turn_started_at
        ) VALUES (?, ?, ?, 'playing', ?, ?, ?)`
      )
      .run(id, roomId, roundNumber, startedAt, firstTurnPlayerId, turnStartedAt);

    return {
      id,
      roundNumber,
      status: 'playing',
      startedAt,
      endedAt: null,
      currentTurnPlayerId: firstTurnPlayerId,
      turnStartedAt,
      turnDurationMs,
      calledNumbers: [],
      winner: null,
    };
  }

  setSessionTurn(sessionId: string, playerId: string | null): string | null {
    const turnStartedAt = playerId ? this.nowIso() : null;
    this.db
      .prepare(
        'UPDATE game_sessions SET current_turn_player_id = ?, turn_started_at = ? WHERE id = ?'
      )
      .run(playerId, turnStartedAt, sessionId);
    return turnStartedAt;
  }

  getLatestSession(roomId: string, turnDurationMs = 20000): PublicGameSession | null {
    const row = this.db
      .prepare(
        `SELECT gs.*, p.nickname AS winner_nickname, p.avatar AS winner_avatar
         FROM game_sessions gs
         LEFT JOIN players p ON p.id = gs.winner_id
         WHERE gs.room_id = ?
         ORDER BY gs.round_number DESC
         LIMIT 1`
      )
      .get(roomId) as
      | {
          id: string;
          room_id: string;
          round_number: number;
          status: 'playing' | 'finished';
          started_at: string;
          ended_at: string | null;
          winner_id: string | null;
          winning_pattern: WinningPattern | null;
          current_turn_player_id: string | null;
          turn_started_at: string | null;
          winner_nickname: string | null;
          winner_avatar: string | null;
        }
      | undefined;

    if (!row) return null;

    const calledNumbers = this.getCalledNumbers(row.id);

    let winner: WinnerAnnouncement | null = null;
    if (row.winner_id && row.winning_pattern && row.ended_at) {
      winner = {
        playerId: row.winner_id,
        nickname: row.winner_nickname ?? 'Winner',
        avatar: row.winner_avatar ?? 'royal-crown',
        pattern: row.winning_pattern,
        totalCalls: calledNumbers.length,
        wonAt: row.ended_at,
      };
    }

    return {
      id: row.id,
      roundNumber: row.round_number,
      status: row.status,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      currentTurnPlayerId: row.status === 'playing' ? row.current_turn_player_id : null,
      turnStartedAt: row.status === 'playing' ? row.turn_started_at : null,
      turnDurationMs,
      calledNumbers,
      winner,
    };
  }

  getCalledNumbers(sessionId: string): CalledNumberEntry[] {
    const rows = this.db
      .prepare(
        `SELECT number, call_order, called_at, called_by_player_id, called_by_nickname
         FROM called_numbers
         WHERE session_id = ?
         ORDER BY call_order ASC`
      )
      .all(sessionId) as Array<{
      number: number;
      call_order: number;
      called_at: string;
      called_by_player_id: string | null;
      called_by_nickname: string | null;
    }>;

    return rows.map((r) => ({
      number: r.number,
      callOrder: r.call_order,
      calledAt: r.called_at,
      calledByPlayerId: r.called_by_player_id,
      calledByNickname: r.called_by_nickname,
    }));
  }

  recordCalledNumber(
    sessionId: string,
    number: number,
    callOrder: number,
    calledBy?: { playerId: string; nickname: string }
  ): CalledNumberEntry {
    const id = this.generateId();
    const calledAt = this.nowIso();
    this.db
      .prepare(
        `INSERT INTO called_numbers (
          id, session_id, number, call_order, called_at, called_by_player_id, called_by_nickname
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        sessionId,
        number,
        callOrder,
        calledAt,
        calledBy?.playerId ?? null,
        calledBy?.nickname ?? null
      );
    return {
      number,
      callOrder,
      calledAt,
      calledByPlayerId: calledBy?.playerId ?? null,
      calledByNickname: calledBy?.nickname ?? null,
    };
  }

  recordClaim(params: {
    sessionId: string;
    roomId: string;
    playerId: string;
    isValid: boolean;
    matchedPattern: WinningPattern | null;
    reason?: string;
  }): void {
    this.db
      .prepare(
        `INSERT INTO winning_claims (id, session_id, room_id, player_id, is_valid, matched_pattern, reason, claimed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        this.generateId(),
        params.sessionId,
        params.roomId,
        params.playerId,
        params.isValid ? 1 : 0,
        params.matchedPattern,
        params.reason ?? null,
        this.nowIso()
      );
  }

  finishGameSession(sessionId: string, winnerId: string | null, winningPattern: WinningPattern | null): string {
    const endedAt = this.nowIso();
    this.db
      .prepare(
        `UPDATE game_sessions
         SET status = 'finished', ended_at = ?, winner_id = ?, winning_pattern = ?
         WHERE id = ?`
      )
      .run(endedAt, winnerId, winningPattern, sessionId);
    return endedAt;
  }

  addChatMessage(params: {
    roomId: string;
    playerId: string;
    nickname: string;
    avatar: string;
    message: string;
    isSystem?: boolean;
  }): ChatMessage {
    const entry: ChatMessage = {
      id: this.generateId(),
      playerId: params.playerId,
      nickname: params.nickname,
      avatar: params.avatar,
      message: params.message.slice(0, 300),
      sentAt: this.nowIso(),
      isSystem: Boolean(params.isSystem),
    };
    this.db
      .prepare(
        `INSERT INTO chat_messages (id, room_id, player_id, nickname, avatar, message, is_system, sent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.id,
        params.roomId,
        entry.playerId,
        entry.nickname,
        entry.avatar,
        entry.message,
        entry.isSystem ? 1 : 0,
        entry.sentAt
      );
    return entry;
  }

  getRecentChatMessages(roomId: string, limit = 50): ChatMessage[] {
    const rows = this.db
      .prepare(
        `SELECT id, player_id, nickname, avatar, message, is_system, sent_at
         FROM chat_messages
         WHERE room_id = ?
         ORDER BY sent_at DESC
         LIMIT ?`
      )
      .all(roomId, limit) as Array<{
      id: string;
      player_id: string;
      nickname: string;
      avatar: string;
      message: string;
      is_system: number;
      sent_at: string;
    }>;

    return rows.reverse().map((r) => ({
      id: r.id,
      playerId: r.player_id,
      nickname: r.nickname,
      avatar: r.avatar,
      message: r.message,
      sentAt: r.sent_at,
      isSystem: Boolean(r.is_system),
    }));
  }

  getPublicRoomState(roomId: string): PublicRoomState | null {
    const room = this.getRoomById(roomId);
    if (!room) return null;

    return {
      id: room.id,
      code: room.code,
      hostId: room.host_id,
      status: room.status,
      gameMode: room.game_mode,
      maxPlayers: room.max_players,
      winningPatterns: JSON.parse(room.winning_patterns_json) as WinningPattern[],
      callIntervalMs: room.call_interval_ms,
      players: this.getPublicPlayers(room.id, room.host_id),
      currentSession:
        room.status === 'lobby' ? null : this.getLatestSession(room.id, room.call_interval_ms),
      createdAt: room.created_at,
    };
  }

  cleanupInactiveRooms(maxInactiveMs: number): number {
    const cutoff = new Date(Date.now() - maxInactiveMs).toISOString();
    const res = this.db
      .prepare("DELETE FROM rooms WHERE last_activity_at < ? OR status = 'closed'")
      .run(cutoff);
    return Number(res.changes);
  }
}
