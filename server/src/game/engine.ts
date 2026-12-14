import crypto from 'node:crypto';
import type { Server } from 'socket.io';
import {
  type GameMode,
  type WinningPattern,
  type PublicRoomState,
  type PrivateBingoCard,
  type RoomAuthResponse,
  type CalledNumberEntry,
  type WinnerAnnouncement,
  type ChatMessage,
  MIN_PLAYERS,
  MAX_PLAYERS,
  sanitizeNickname,
  isValidNickname,
  normalizeRoomCode,
  validateWinningPatterns,
  getDefaultPatternsForMode,
  generateGridForMode,
  validateCardGrid,
  gridSignature,
  getGridNumbers,
  getMaxBallForMode,
  validateBingoClaim,
} from '../../../shared/src/index.js';
import { BingoDatabase } from '../db/index.js';

export class GameError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'GameError';
  }
}

export class BingoEngine {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly claimLock = new Set<string>();
  private io: Server | null = null;

  constructor(public readonly db: BingoDatabase) {}

  attachIO(io: Server): void {
    this.io = io;
  }

  private roomChannel(roomId: string): string {
    return `room:${roomId}`;
  }

  private playerChannel(playerId: string): string {
    return `player:${playerId}`;
  }

  private emitRoomState(roomId: string): PublicRoomState | null {
    const state = this.db.getPublicRoomState(roomId);
    if (state && this.io) {
      this.io.to(this.roomChannel(roomId)).emit('room:state', state);
    }
    return state;
  }

  private emitPrivateCard(playerId: string, card: PrivateBingoCard): void {
    if (this.io) {
      this.io.to(this.playerChannel(playerId)).emit('card:private', card);
    }
  }

  private generateUniqueGrid(roomId: string, playerId: string, mode: GameMode): {
    grid: (number | null)[][];
    signature: string;
  } {
    const existingSignatures = this.db.getOtherCardSignatures(roomId, playerId);
    for (let attempt = 0; attempt < 50; attempt++) {
      const grid = generateGridForMode(mode);
      const sig = gridSignature(grid);
      if (!existingSignatures.has(sig)) {
        return { grid, signature: sig };
      }
    }
    const grid = generateGridForMode(mode);
    return { grid, signature: gridSignature(grid) };
  }

  createRoom(input: {
    nickname: string;
    avatar: string;
    maxPlayers: number;
    gameMode: GameMode;
    winningPatterns: WinningPattern[];
    callIntervalMs?: number;
  }): RoomAuthResponse {
    if (!isValidNickname(input.nickname)) {
      throw new GameError(400, 'Nickname must be between 2 and 20 characters.');
    }
    const nickname = sanitizeNickname(input.nickname);
    const avatar = input.avatar || 'cyber-wolf';
    const maxPlayers = Number(input.maxPlayers);
    if (!Number.isInteger(maxPlayers) || maxPlayers < MIN_PLAYERS || maxPlayers > MAX_PLAYERS) {
      throw new GameError(400, `Max players must be between ${MIN_PLAYERS} and ${MAX_PLAYERS}.`);
    }
    const gameMode: GameMode = input.gameMode === 'bingo_90' ? 'bingo_90' : 'classic_5x5';
    const winningPatterns = validateWinningPatterns(gameMode, input.winningPatterns);
    const callIntervalMs = [0, 15000, 20000, 30000].includes(Number(input.callIntervalMs))
      ? Number(input.callIntervalMs)
      : 20000;

    const host = this.db.createPlayer(nickname, avatar);
    const room = this.db.createRoom({
      hostId: host.id,
      gameMode,
      maxPlayers,
      winningPatterns,
      callIntervalMs,
    });

    const { grid, signature } = this.generateUniqueGrid(room.id, host.id, gameMode);
    const card = this.db.upsertPrivateCard({
      roomId: room.id,
      playerId: host.id,
      gameMode,
      grid,
      signature,
      isCustom: false,
    });

    this.db.addChatMessage({
      roomId: room.id,
      playerId: host.id,
      nickname: 'Arena System',
      avatar: 'royal-crown',
      message: `${nickname} created the private room.`,
      isSystem: true,
    });

    const publicRoom = this.db.getPublicRoomState(room.id)!;
    return {
      room: publicRoom,
      playerId: host.id,
      playerToken: host.session_token,
      card,
    };
  }

  joinRoom(input: { code: string; nickname: string; avatar: string }): RoomAuthResponse {
    const code = normalizeRoomCode(input.code);
    if (!code || code.length < 4) {
      throw new GameError(400, 'Please enter a valid private room code.');
    }
    if (!isValidNickname(input.nickname)) {
      throw new GameError(400, 'Nickname must be between 2 and 20 characters.');
    }
    const nickname = sanitizeNickname(input.nickname);
    const avatar = input.avatar || 'neon-fox';

    const room = this.db.getRoomByCode(code);
    if (!room || room.status === 'closed') {
      throw new GameError(404, 'Room not found. Check the private room code and try again.');
    }
    if (room.status !== 'lobby') {
      throw new GameError(403, 'This game has already started. Late joining is not allowed.');
    }

    const currentCount = this.db.getRoomMemberCount(room.id);
    if (currentCount >= room.max_players) {
      throw new GameError(403, 'This room is full.');
    }

    if (this.db.isNicknameTakenInRoom(room.id, nickname)) {
      throw new GameError(409, 'That nickname is already taken in this room. Choose another one.');
    }

    const player = this.db.createPlayer(nickname, avatar);
    this.db.addRoomMember(room.id, player.id);

    const { grid, signature } = this.generateUniqueGrid(room.id, player.id, room.game_mode);
    const card = this.db.upsertPrivateCard({
      roomId: room.id,
      playerId: player.id,
      gameMode: room.game_mode,
      grid,
      signature,
      isCustom: false,
    });

    const sysMsg = this.db.addChatMessage({
      roomId: room.id,
      playerId: player.id,
      nickname: 'Arena System',
      avatar: 'royal-crown',
      message: `${nickname} joined the room.`,
      isSystem: true,
    });
    if (this.io) {
      this.io.to(this.roomChannel(room.id)).emit('chat:message', sysMsg);
    }

    const publicRoom = this.emitRoomState(room.id)!;
    return {
      room: publicRoom,
      playerId: player.id,
      playerToken: player.session_token,
      card,
    };
  }

  authenticateMember(code: string, playerToken: string): {
    room: ReturnType<BingoDatabase['getRoomByCode']> & {};
    player: ReturnType<BingoDatabase['getPlayerByToken']> & {};
  } {
    if (!playerToken) {
      throw new GameError(401, 'Missing player session token.');
    }
    const player = this.db.getPlayerByToken(playerToken);
    if (!player) {
      throw new GameError(401, 'Invalid or expired player session.');
    }
    const room = this.db.getRoomByCode(normalizeRoomCode(code));
    if (!room || room.status === 'closed') {
      throw new GameError(404, 'Room not found or closed.');
    }
    if (!this.db.isRoomMember(room.id, player.id)) {
      throw new GameError(403, 'Unauthorized: you are not a member of this private room.');
    }
    return { room, player };
  }

  getAuthenticatedSnapshot(code: string, playerToken: string): {
    room: PublicRoomState;
    playerId: string;
    card: PrivateBingoCard;
    chat: ChatMessage[];
  } {
    const { room, player } = this.authenticateMember(code, playerToken);
    let card = this.db.getPrivateCard(room.id, player.id);
    if (!card) {
      const { grid, signature } = this.generateUniqueGrid(room.id, player.id, room.game_mode);
      card = this.db.upsertPrivateCard({
        roomId: room.id,
        playerId: player.id,
        gameMode: room.game_mode,
        grid,
        signature,
        isCustom: false,
      });
    }
    const publicRoom = this.db.getPublicRoomState(room.id)!;
    const chat = this.db.getRecentChatMessages(room.id);
    return {
      room: publicRoom,
      playerId: player.id,
      card,
      chat,
    };
  }

  regenerateCard(code: string, playerToken: string): PrivateBingoCard {
    const { room, player } = this.authenticateMember(code, playerToken);
    if (room.status !== 'lobby') {
      throw new GameError(400, 'Cards cannot be changed once the game has started.');
    }
    const { grid, signature } = this.generateUniqueGrid(room.id, player.id, room.game_mode);
    const card = this.db.upsertPrivateCard({
      roomId: room.id,
      playerId: player.id,
      gameMode: room.game_mode,
      grid,
      signature,
      isCustom: false,
      markedNumbers: [],
    });
    this.emitPrivateCard(player.id, card);
    this.emitRoomState(room.id);
    return card;
  }

  saveCustomCard(
    code: string,
    playerToken: string,
    grid: (number | null)[][]
  ): PrivateBingoCard {
    const { room, player } = this.authenticateMember(code, playerToken);
    if (room.status !== 'lobby') {
      throw new GameError(400, 'Cards cannot be modified after the game has started.');
    }

    const validation = validateCardGrid(room.game_mode, grid);
    if (!validation.valid) {
      throw new GameError(400, validation.errors[0] ?? 'Invalid Bingo card.');
    }

    const signature = gridSignature(grid);
    const otherSignatures = this.db.getOtherCardSignatures(room.id, player.id);
    if (otherSignatures.has(signature)) {
      throw new GameError(
        409,
        'Your card arrangement matches another player in the room. Rearrange a few numbers to keep your card unique.'
      );
    }

    const card = this.db.upsertPrivateCard({
      roomId: room.id,
      playerId: player.id,
      gameMode: room.game_mode,
      grid,
      signature,
      isCustom: true,
      markedNumbers: [],
    });
    this.emitPrivateCard(player.id, card);
    this.emitRoomState(room.id);
    return card;
  }

  setReady(code: string, playerToken: string, isReady: boolean): PublicRoomState {
    const { room, player } = this.authenticateMember(code, playerToken);
    if (room.status !== 'lobby') {
      throw new GameError(400, 'Cannot change readiness after game start.');
    }
    if (isReady) {
      const card = this.db.getPrivateCard(room.id, player.id);
      if (!card || !validateCardGrid(room.game_mode, card.grid).valid) {
        throw new GameError(400, 'Please complete a valid Bingo card before marking Ready.');
      }
    }
    this.db.setMemberReady(room.id, player.id, isReady);
    return this.emitRoomState(room.id)!;
  }

  updateRoomSettings(
    code: string,
    playerToken: string,
    updates: {
      maxPlayers?: number;
      gameMode?: GameMode;
      winningPatterns?: WinningPattern[];
      callIntervalMs?: number;
    }
  ): PublicRoomState {
    const { room, player } = this.authenticateMember(code, playerToken);
    if (room.host_id !== player.id) {
      throw new GameError(403, 'Only the host can change room settings.');
    }
    if (room.status !== 'lobby') {
      throw new GameError(400, 'Settings can only be changed in the lobby before starting.');
    }

    const memberCount = this.db.getRoomMemberCount(room.id);
    let nextMax = room.max_players;
    if (updates.maxPlayers !== undefined) {
      const m = Number(updates.maxPlayers);
      if (!Number.isInteger(m) || m < MIN_PLAYERS || m > MAX_PLAYERS) {
        throw new GameError(400, `Max players must be between ${MIN_PLAYERS} and ${MAX_PLAYERS}.`);
      }
      if (m < memberCount) {
        throw new GameError(400, `Capacity cannot be less than current players (${memberCount}).`);
      }
      nextMax = m;
    }

    const nextMode: GameMode =
      updates.gameMode === 'bingo_90' || updates.gameMode === 'classic_5x5'
        ? updates.gameMode
        : room.game_mode;

    const modeChanged = nextMode !== room.game_mode;

    let nextPatterns: WinningPattern[];
    if (updates.winningPatterns !== undefined) {
      nextPatterns = validateWinningPatterns(nextMode, updates.winningPatterns);
    } else if (modeChanged) {
      nextPatterns = getDefaultPatternsForMode(nextMode);
    } else {
      nextPatterns = JSON.parse(room.winning_patterns_json) as WinningPattern[];
    }

    const nextInterval =
      updates.callIntervalMs !== undefined &&
      [0, 15000, 20000, 30000].includes(Number(updates.callIntervalMs))
        ? Number(updates.callIntervalMs)
        : room.call_interval_ms;

    this.db.updateRoomSettings(room.id, {
      gameMode: nextMode,
      maxPlayers: nextMax,
      winningPatterns: nextPatterns,
      callIntervalMs: nextInterval,
    });

    if (modeChanged) {
      this.db.deleteAllCardsInRoom(room.id);
      this.db.resetAllMembersReady(room.id);
      const players = this.db.getPublicPlayers(room.id, room.host_id);
      for (const p of players) {
        const { grid, signature } = this.generateUniqueGrid(room.id, p.id, nextMode);
        const card = this.db.upsertPrivateCard({
          roomId: room.id,
          playerId: p.id,
          gameMode: nextMode,
          grid,
          signature,
          isCustom: false,
        });
        this.emitPrivateCard(p.id, card);
      }
    }

    return this.emitRoomState(room.id)!;
  }

  kickPlayer(code: string, playerToken: string, targetPlayerId: string): PublicRoomState {
    const { room, player } = this.authenticateMember(code, playerToken);
    if (room.host_id !== player.id) {
      throw new GameError(403, 'Only the host can remove players.');
    }
    if (room.status !== 'lobby') {
      throw new GameError(400, 'Players can only be removed before the game starts.');
    }
    if (targetPlayerId === player.id) {
      throw new GameError(400, 'Host cannot remove themselves. Use Close Room instead.');
    }
    if (!this.db.isRoomMember(room.id, targetPlayerId)) {
      throw new GameError(404, 'Player not found in this room.');
    }

    const target = this.db.getPlayerById(targetPlayerId);
    this.db.removeRoomMember(room.id, targetPlayerId);

    if (this.io) {
      this.io.to(this.playerChannel(targetPlayerId)).emit('room:kicked', {
        roomCode: room.code,
        reason: 'You were removed from the room by the host.',
      });
    }

    if (target) {
      const msg = this.db.addChatMessage({
        roomId: room.id,
        playerId: player.id,
        nickname: 'Arena System',
        avatar: 'royal-crown',
        message: `${target.nickname} was removed by the host.`,
        isSystem: true,
      });
      this.io?.to(this.roomChannel(room.id)).emit('chat:message', msg);
    }

    return this.emitRoomState(room.id)!;
  }

  closeRoom(code: string, playerToken: string): void {
    const { room, player } = this.authenticateMember(code, playerToken);
    if (room.host_id !== player.id) {
      throw new GameError(403, 'Only the host can close the room.');
    }
    this.stopCallerTimer(room.id);
    this.db.setRoomStatus(room.id, 'closed');
    if (this.io) {
      this.io.to(this.roomChannel(room.id)).emit('room:closed', {
        roomCode: room.code,
        reason: 'The host closed the room.',
      });
    }
  }

  leaveRoom(code: string, playerToken: string): void {
    const { room, player } = this.authenticateMember(code, playerToken);
    this.db.removeRoomMember(room.id, player.id);

    const remaining = this.db.getPublicPlayers(room.id, room.host_id);
    if (remaining.length === 0) {
      this.stopCallerTimer(room.id);
      this.db.setRoomStatus(room.id, 'closed');
      return;
    }

    if (room.host_id === player.id) {
      const nextHost = remaining.find((p) => p.isOnline) ?? remaining[0];
      this.db.setRoomHost(room.id, nextHost.id);
      const msg = this.db.addChatMessage({
        roomId: room.id,
        playerId: nextHost.id,
        nickname: 'Arena System',
        avatar: 'royal-crown',
        message: `${player.nickname} left. ${nextHost.nickname} is now the host.`,
        isSystem: true,
      });
      this.io?.to(this.roomChannel(room.id)).emit('chat:message', msg);
    } else {
      const msg = this.db.addChatMessage({
        roomId: room.id,
        playerId: player.id,
        nickname: 'Arena System',
        avatar: 'royal-crown',
        message: `${player.nickname} left the room.`,
        isSystem: true,
      });
      this.io?.to(this.roomChannel(room.id)).emit('chat:message', msg);
    }

    // If the leaving player held the active turn, pass turn to the next remaining player
    if (room.status === 'playing') {
      const session = this.db.getLatestSession(room.id, room.call_interval_ms);
      if (session && session.status === 'playing' && session.currentTurnPlayerId === player.id) {
        const nextTurn = remaining.find((p) => p.isOnline) ?? remaining[0];
        this.db.setSessionTurn(session.id, nextTurn.id);
        if (room.call_interval_ms > 0) {
          this.scheduleTurnTimer(room.id, room.call_interval_ms);
        }
      }
    }

    this.emitRoomState(room.id);
  }

  startGame(code: string, playerToken: string): PublicRoomState {
    const { room, player } = this.authenticateMember(code, playerToken);
    if (room.host_id !== player.id) {
      throw new GameError(403, 'Only the host can start the game.');
    }
    if (room.status !== 'lobby') {
      throw new GameError(400, 'Game is already in progress or finished.');
    }

    const players = this.db.getPublicPlayers(room.id, room.host_id);
    if (players.length < MIN_PLAYERS) {
      throw new GameError(400, `At least ${MIN_PLAYERS} players are required to start.`);
    }

    const readyCount = players.filter((p) => p.isReady).length;
    if (readyCount < MIN_PLAYERS) {
      throw new GameError(400, `At least ${MIN_PLAYERS} players must be marked Ready to start.`);
    }

    const patterns = JSON.parse(room.winning_patterns_json) as WinningPattern[];
    if (patterns.length === 0) {
      throw new GameError(400, 'Select at least one winning pattern before starting.');
    }

    // Ensure every member has a valid card and zero marks before game locks
    this.db.clearAllCardMarksInRoom(room.id);
    for (const member of players) {
      const existing = this.db.getPrivateCard(room.id, member.id);
      if (!existing || !validateCardGrid(room.game_mode, existing.grid).valid) {
        const { grid, signature } = this.generateUniqueGrid(room.id, member.id, room.game_mode);
        const card = this.db.upsertPrivateCard({
          roomId: room.id,
          playerId: member.id,
          gameMode: room.game_mode,
          grid,
          signature,
          isCustom: false,
          markedNumbers: [],
        });
        this.emitPrivateCard(member.id, card);
      } else {
        this.emitPrivateCard(member.id, { ...existing, markedNumbers: [] });
      }
    }

    this.db.setRoomStatus(room.id, 'playing');
    const firstTurnPlayer = players.find((p) => p.isOnline) ?? players[0];
    this.db.createGameSession(room.id, firstTurnPlayer.id, room.call_interval_ms);

    const sysMsg = this.db.addChatMessage({
      roomId: room.id,
      playerId: player.id,
      nickname: 'Arena System',
      avatar: 'royal-crown',
      message: `Game started! Cards are locked. ${firstTurnPlayer.nickname} chooses the first number!`,
      isSystem: true,
    });
    this.io?.to(this.roomChannel(room.id)).emit('chat:message', sysMsg);

    const state = this.emitRoomState(room.id)!;

    if (room.call_interval_ms > 0) {
      this.scheduleTurnTimer(room.id, room.call_interval_ms);
    }

    return state;
  }

  private getNextTurnPlayerId(
    roomId: string,
    hostId: string,
    currentPlayerId: string | null
  ): string | null {
    const players = this.db.getPublicPlayers(roomId, hostId);
    if (players.length === 0) return null;
    const idx = currentPlayerId ? players.findIndex((p) => p.id === currentPlayerId) : -1;
    for (let step = 1; step <= players.length; step++) {
      const candidate = players[(idx + step + players.length) % players.length];
      if (candidate.isOnline) return candidate.id;
    }
    return players[(idx + 1 + players.length) % players.length].id;
  }

  private scheduleTurnTimer(roomId: string, durationMs: number): void {
    this.stopCallerTimer(roomId);
    if (durationMs <= 0) return;
    const timer = setTimeout(() => {
      try {
        this.advanceTurnOnTimeout(roomId);
      } catch {
        this.stopCallerTimer(roomId);
      }
    }, durationMs);
    this.timers.set(roomId, timer);
  }

  private advanceTurnOnTimeout(roomId: string): void {
    const room = this.db.getRoomById(roomId);
    if (!room || room.status !== 'playing') {
      this.stopCallerTimer(roomId);
      return;
    }
    const session = this.db.getLatestSession(roomId, room.call_interval_ms);
    if (!session || session.status !== 'playing') {
      this.stopCallerTimer(roomId);
      return;
    }

    const maxBall = getMaxBallForMode(room.game_mode);
    if (session.calledNumbers.length >= maxBall) {
      this.db.setSessionTurn(session.id, null);
      this.stopCallerTimer(roomId);
      this.emitRoomState(roomId);
      return;
    }

    const players = this.db.getPublicPlayers(roomId, room.host_id);
    const prevPlayer = players.find((p) => p.id === session.currentTurnPlayerId);
    const nextPlayerId = this.getNextTurnPlayerId(roomId, room.host_id, session.currentTurnPlayerId);
    const nextPlayer = players.find((p) => p.id === nextPlayerId);

    this.db.setSessionTurn(session.id, nextPlayerId);

    if (nextPlayer && prevPlayer && nextPlayer.id !== prevPlayer.id) {
      const msg = this.db.addChatMessage({
        roomId,
        playerId: nextPlayer.id,
        nickname: 'Arena System',
        avatar: 'royal-crown',
        message: `Time's up for ${prevPlayer.nickname}! Turn moved to ${nextPlayer.nickname}.`,
        isSystem: true,
      });
      this.io?.to(this.roomChannel(roomId)).emit('chat:message', msg);
    }

    this.emitRoomState(roomId);
    if (room.call_interval_ms > 0 && nextPlayerId) {
      this.scheduleTurnTimer(roomId, room.call_interval_ms);
    }
  }

  stopCallerTimer(roomId: string): void {
    const existing = this.timers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      clearInterval(existing);
      this.timers.delete(roomId);
    }
  }

  stopAllTimers(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
      clearInterval(timer);
    }
    this.timers.clear();
  }

  chooseNumber(
    code: string,
    playerToken: string,
    number: number
  ): { called: CalledNumberEntry; room: PublicRoomState; card: PrivateBingoCard | null } {
    const { room, player } = this.authenticateMember(code, playerToken);
    if (room.status !== 'playing') {
      throw new GameError(400, 'Numbers can only be chosen while a game is playing.');
    }
    const session = this.db.getLatestSession(room.id, room.call_interval_ms);
    if (!session || session.status !== 'playing') {
      throw new GameError(400, 'No active game session.');
    }

    if (session.currentTurnPlayerId !== player.id) {
      const players = this.db.getPublicPlayers(room.id, room.host_id);
      const currentName =
        players.find((p) => p.id === session.currentTurnPlayerId)?.nickname ?? 'another player';
      throw new GameError(403, `Wait for your turn! Currently ${currentName}'s turn.`);
    }

    const maxBall = getMaxBallForMode(room.game_mode);
    if (!Number.isInteger(number) || number < 1 || number > maxBall) {
      throw new GameError(400, `Choose a valid number between 1 and ${maxBall}.`);
    }

    if (session.calledNumbers.some((c) => c.number === number)) {
      throw new GameError(409, `Number ${number} has already been chosen.`);
    }

    const callOrder = session.calledNumbers.length + 1;
    const called = this.db.recordCalledNumber(session.id, number, callOrder, {
      playerId: player.id,
      nickname: player.nickname,
    });
    this.db.touchRoomActivity(room.id);

    // Automatically mark the chosen number on the chooser's own private card
    let updatedCard = this.db.getPrivateCard(room.id, player.id);
    if (updatedCard) {
      const cardNums = new Set(getGridNumbers(updatedCard.grid));
      if (cardNums.has(number) && !updatedCard.markedNumbers.includes(number)) {
        const nextMarks = [...updatedCard.markedNumbers, number];
        this.db.updateCardMarkedNumbers(room.id, player.id, nextMarks);
        updatedCard = {
          ...updatedCard,
          markedNumbers: nextMarks,
          updatedAt: this.db.nowIso(),
        };
        this.emitPrivateCard(player.id, updatedCard);
      }
    }

    // Immediately advance to next member unless all numbers are exhausted
    const allCalled = callOrder >= maxBall;
    const nextTurnPlayerId = allCalled
      ? null
      : this.getNextTurnPlayerId(room.id, room.host_id, player.id);
    this.db.setSessionTurn(session.id, nextTurnPlayerId);

    if (this.io) {
      this.io.to(this.roomChannel(room.id)).emit('game:number_called', called);
    }

    const nextRoomState = this.emitRoomState(room.id)!;

    if (!allCalled && room.call_interval_ms > 0 && nextTurnPlayerId) {
      this.scheduleTurnTimer(room.id, room.call_interval_ms);
    } else {
      this.stopCallerTimer(room.id);
    }

    return { called, room: nextRoomState, card: updatedCard };
  }

  toggleMarkNumber(
    code: string,
    playerToken: string,
    number: number
  ): PrivateBingoCard {
    const { room, player } = this.authenticateMember(code, playerToken);
    if (room.status !== 'playing') {
      throw new GameError(400, 'Numbers can only be marked during active gameplay.');
    }
    const session = this.db.getLatestSession(room.id);
    if (!session || session.status !== 'playing') {
      throw new GameError(400, 'No active game session.');
    }

    const card = this.db.getPrivateCard(room.id, player.id);
    if (!card) {
      throw new GameError(404, 'Your Bingo card was not found.');
    }

    const cardNumbers = new Set(getGridNumbers(card.grid));
    if (!cardNumbers.has(number)) {
      throw new GameError(400, `Number ${number} is not on your Bingo card.`);
    }

    const calledSet = new Set(session.calledNumbers.map((c) => c.number));
    if (!calledSet.has(number)) {
      throw new GameError(400, `Number ${number} has not been called yet.`);
    }

    const markedSet = new Set(card.markedNumbers);
    if (markedSet.has(number)) {
      markedSet.delete(number);
    } else {
      markedSet.add(number);
    }

    const updatedMarks = Array.from(markedSet);
    this.db.updateCardMarkedNumbers(room.id, player.id, updatedMarks);

    const updatedCard: PrivateBingoCard = {
      ...card,
      markedNumbers: updatedMarks,
      updatedAt: this.db.nowIso(),
    };
    this.emitPrivateCard(player.id, updatedCard);
    return updatedCard;
  }

  claimBingo(
    code: string,
    playerToken: string
  ): {
    accepted: boolean;
    winner?: WinnerAnnouncement;
    reason?: string;
  } {
    const { room, player } = this.authenticateMember(code, playerToken);
    if (room.status !== 'playing') {
      throw new GameError(400, 'Game is not currently active.');
    }

    if (this.claimLock.has(room.id)) {
      return {
        accepted: false,
        reason: 'Another Bingo claim is currently being verified.',
      };
    }

    this.claimLock.add(room.id);
    try {
      const freshRoom = this.db.getRoomById(room.id);
      const session = this.db.getLatestSession(room.id);
      if (!freshRoom || freshRoom.status !== 'playing' || !session || session.status !== 'playing') {
        return {
          accepted: false,
          reason: 'This round has already concluded.',
        };
      }

      const card = this.db.getPrivateCard(room.id, player.id);
      if (!card) {
        throw new GameError(404, 'Card not found.');
      }

      const allowedPatterns = JSON.parse(freshRoom.winning_patterns_json) as WinningPattern[];
      const calledNumbers = session.calledNumbers.map((c) => c.number);

      const verification = validateBingoClaim(
        freshRoom.game_mode,
        card.grid,
        card.markedNumbers,
        calledNumbers,
        allowedPatterns
      );

      this.db.recordClaim({
        sessionId: session.id,
        roomId: room.id,
        playerId: player.id,
        isValid: verification.valid,
        matchedPattern: verification.matchedPattern,
        reason: verification.reason,
      });

      if (!verification.valid || !verification.matchedPattern) {
        return {
          accepted: false,
          reason: verification.reason ?? 'Invalid BINGO claim.',
        };
      }

      // Valid winner! Stop timer, lock session, broadcast ONLY public winner details.
      this.stopCallerTimer(room.id);
      const wonAt = this.db.finishGameSession(session.id, player.id, verification.matchedPattern);
      this.db.setRoomStatus(room.id, 'finished');

      const winner: WinnerAnnouncement = {
        playerId: player.id,
        nickname: player.nickname,
        avatar: player.avatar,
        pattern: verification.matchedPattern,
        totalCalls: calledNumbers.length,
        wonAt,
      };

      const sysMsg = this.db.addChatMessage({
        roomId: room.id,
        playerId: player.id,
        nickname: 'Arena System',
        avatar: 'royal-crown',
        message: `🏆 ${player.nickname} won with ${verification.matchedPattern.replace(/_/g, ' ')}!`,
        isSystem: true,
      });

      if (this.io) {
        this.io.to(this.roomChannel(room.id)).emit('chat:message', sysMsg);
        this.io.to(this.roomChannel(room.id)).emit('game:winner', winner);
      }
      this.emitRoomState(room.id);

      return { accepted: true, winner };
    } finally {
      this.claimLock.delete(room.id);
    }
  }

  playAgain(code: string, playerToken: string): PublicRoomState {
    const { room, player } = this.authenticateMember(code, playerToken);
    if (room.host_id !== player.id) {
      throw new GameError(403, 'Only the host can start a replay round.');
    }
    if (room.status !== 'finished') {
      throw new GameError(400, 'Play Again is available after a round finishes.');
    }

    this.stopCallerTimer(room.id);
    this.db.clearAllCardMarksInRoom(room.id);
    this.db.resetAllMembersReady(room.id);
    this.db.setRoomStatus(room.id, 'lobby');

    const players = this.db.getPublicPlayers(room.id, room.host_id);
    for (const p of players) {
      const card = this.db.getPrivateCard(room.id, p.id);
      if (card) {
        this.emitPrivateCard(p.id, { ...card, markedNumbers: [] });
      }
    }

    const sysMsg = this.db.addChatMessage({
      roomId: room.id,
      playerId: player.id,
      nickname: 'Arena System',
      avatar: 'royal-crown',
      message: `${player.nickname} opened the lobby for a new round!`,
      isSystem: true,
    });
    this.io?.to(this.roomChannel(room.id)).emit('chat:message', sysMsg);

    return this.emitRoomState(room.id)!;
  }

  sendChatMessage(code: string, playerToken: string, text: string): ChatMessage {
    const { room, player } = this.authenticateMember(code, playerToken);
    const clean = text.trim();
    if (!clean) {
      throw new GameError(400, 'Message cannot be empty.');
    }
    const msg = this.db.addChatMessage({
      roomId: room.id,
      playerId: player.id,
      nickname: player.nickname,
      avatar: player.avatar,
      message: clean,
      isSystem: false,
    });
    if (this.io) {
      this.io.to(this.roomChannel(room.id)).emit('chat:message', msg);
    }
    return msg;
  }
}
