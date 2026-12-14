export type GameMode = 'classic_5x5' | 'bingo_90';

export type Pattern5x5 =
  | 'horizontal_line'
  | 'vertical_line'
  | 'diagonal_line'
  | 'four_corners'
  | 'full_house';

export type Pattern90 = 'one_line' | 'two_lines' | 'full_house';

export type WinningPattern = Pattern5x5 | Pattern90;

export type RoomStatus = 'lobby' | 'playing' | 'finished' | 'closed';

export const AVATAR_OPTIONS = [
  { id: 'cyber-wolf', label: 'Cyber Wolf', emoji: '🐺', color: 'from-indigo-500 to-purple-600' },
  { id: 'neon-fox', label: 'Neon Fox', emoji: '🦊', color: 'from-orange-500 to-pink-600' },
  { id: 'astro-cat', label: 'Astro Cat', emoji: '🐱', color: 'from-cyan-500 to-blue-600' },
  { id: 'pixel-dragon', label: 'Dragon', emoji: '🐲', color: 'from-emerald-500 to-teal-600' },
  { id: 'royal-crown', label: 'Royal', emoji: '👑', color: 'from-amber-400 to-orange-600' },
  { id: 'crimson-phoenix', label: 'Phoenix', emoji: '🔥', color: 'from-rose-500 to-red-600' },
  { id: 'shadow-owl', label: 'Owl', emoji: '🦉', color: 'from-violet-500 to-fuchsia-600' },
  { id: 'cosmic-panda', label: 'Panda', emoji: '🐼', color: 'from-slate-500 to-indigo-600' },
  { id: 'turbo-bolt', label: 'Volt', emoji: '⚡', color: 'from-yellow-400 to-amber-600' },
  { id: 'prism-gem', label: 'Prism', emoji: '💎', color: 'from-sky-400 to-indigo-600' },
  { id: 'lucky-clover', label: 'Clover', emoji: '🍀', color: 'from-green-500 to-emerald-700' },
  { id: 'star-knight', label: 'Star', emoji: '🌟', color: 'from-fuchsia-500 to-purple-700' },
] as const;

export const PATTERNS_5X5: { id: Pattern5x5; label: string; description: string }[] = [
  { id: 'horizontal_line', label: 'Horizontal Line', description: 'Complete any row of 5 numbers' },
  { id: 'vertical_line', label: 'Vertical Line', description: 'Complete any column of 5 numbers' },
  { id: 'diagonal_line', label: 'Diagonal Line', description: 'Complete either 5-number diagonal' },
  { id: 'four_corners', label: 'Four Corners', description: 'Mark all 4 outer corner numbers' },
  { id: 'full_house', label: 'Full House', description: 'Mark all 25 numbers on your card' },
];

export const PATTERNS_90: { id: Pattern90; label: string; description: string }[] = [
  { id: 'one_line', label: '1 Line', description: 'Complete all 5 numbers in any row' },
  { id: 'two_lines', label: '2 Lines', description: 'Complete any 2 full rows' },
  { id: 'full_house', label: 'Full House', description: 'Mark all 15 numbers on your ticket' },
];

export interface PublicPlayerInfo {
  id: string;
  nickname: string;
  avatar: string;
  isHost: boolean;
  isOnline: boolean;
  isReady: boolean;
  hasCard: boolean;
  joinedAt: string;
}

export interface CalledNumberEntry {
  number: number;
  callOrder: number;
  calledAt: string;
  calledByPlayerId?: string | null;
  calledByNickname?: string | null;
}

export interface WinnerAnnouncement {
  playerId: string;
  nickname: string;
  avatar: string;
  pattern: WinningPattern;
  totalCalls: number;
  wonAt: string;
}

export interface PublicGameSession {
  id: string;
  roundNumber: number;
  status: 'playing' | 'finished';
  startedAt: string;
  endedAt: string | null;
  currentTurnPlayerId: string | null;
  turnStartedAt: string | null;
  turnDurationMs: number;
  calledNumbers: CalledNumberEntry[];
  winner: WinnerAnnouncement | null;
}

export interface PublicRoomState {
  id: string;
  code: string;
  hostId: string;
  status: RoomStatus;
  gameMode: GameMode;
  maxPlayers: number;
  winningPatterns: WinningPattern[];
  callIntervalMs: number; // Turn time limit in ms (0 = unlimited, 15000, 20000, 30000)
  players: PublicPlayerInfo[];
  currentSession: PublicGameSession | null;
  createdAt: string;
}

export interface PrivateBingoCard {
  id: string;
  playerId: string;
  gameMode: GameMode;
  grid: (number | null)[][];
  markedNumbers: number[];
  isCustom: boolean;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  nickname: string;
  avatar: string;
  message: string;
  sentAt: string;
  isSystem?: boolean;
}

export interface CreateRoomRequest {
  nickname: string;
  avatar: string;
  maxPlayers: number;
  gameMode: GameMode;
  winningPatterns: WinningPattern[];
  callIntervalMs: number;
}

export interface JoinRoomRequest {
  code: string;
  nickname: string;
  avatar: string;
}

export interface RoomAuthResponse {
  room: PublicRoomState;
  playerId: string;
  playerToken: string;
  card: PrivateBingoCard;
}

export interface ClaimValidationResult {
  valid: boolean;
  matchedPattern: WinningPattern | null;
  reason?: string;
}
