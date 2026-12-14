import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  PublicRoomState,
  PrivateBingoCard,
  ChatMessage,
  CalledNumberEntry,
  WinnerAnnouncement,
} from '@bingo/shared';
import { api } from '@/lib/api';
import { createArenaSocket } from '@/lib/socket';
import { soundFX } from '@/lib/sound';

const SESSION_KEY_PREFIX = 'bingo_arena_session_';

interface StoredSession {
  roomCode: string;
  playerId: string;
  playerToken: string;
}

export function saveTabSession(session: StoredSession): void {
  sessionStorage.setItem(`${SESSION_KEY_PREFIX}${session.roomCode}`, JSON.stringify(session));
}

export function loadTabSession(roomCode: string): StoredSession | null {
  const raw = sessionStorage.getItem(`${SESSION_KEY_PREFIX}${roomCode.toUpperCase()}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export function clearTabSession(roomCode: string): void {
  sessionStorage.removeItem(`${SESSION_KEY_PREFIX}${roomCode.toUpperCase()}`);
}

interface GameContextValue {
  room: PublicRoomState | null;
  playerId: string | null;
  playerToken: string | null;
  card: PrivateBingoCard | null;
  chat: ChatMessage[];
  connected: boolean;
  loading: boolean;
  error: string | null;
  kickedReason: string | null;
  muted: boolean;
  toggleMute: () => void;
  setInitialSession: (data: {
    room: PublicRoomState;
    playerId: string;
    playerToken: string;
    card: PrivateBingoCard;
  }) => void;
  connectToRoom: (roomCode: string) => Promise<void>;
  disconnectRoom: () => void;
  setRoom: React.Dispatch<React.SetStateAction<PublicRoomState | null>>;
  setCard: React.Dispatch<React.SetStateAction<PrivateBingoCard | null>>;
  sendChat: (text: string) => void;
  chooseNumberViaSocket: (num: number) => Promise<void>;
  toggleMarkViaSocket: (num: number) => Promise<void>;
  claimBingo: () => Promise<{ accepted: boolean; winner?: WinnerAnnouncement; reason?: string }>;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [playerToken, setPlayerToken] = useState<string | null>(null);
  const [card, setCard] = useState<PrivateBingoCard | null>(null);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kickedReason, setKickedReason] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  const socketRef = useRef<Socket | null>(null);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundFX.muted = next;
      return next;
    });
  }, []);

  const disconnectRoom = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setConnected(false);
    setRoom(null);
    setCard(null);
    setChat([]);
    setPlayerId(null);
    setPlayerToken(null);
    setError(null);
    setKickedReason(null);
  }, []);

  const attachSocket = useCallback((roomCode: string, token: string) => {
    if (socketRef.current) {
      socketRef.current.disconnect();
    }

    const sock = createArenaSocket(roomCode, token);
    socketRef.current = sock;

    sock.on('connect', () => {
      setConnected(true);
      setError(null);
    });

    sock.on('disconnect', () => {
      setConnected(false);
    });

    sock.on('connect_error', (err) => {
      setConnected(false);
      setError(err.message);
    });

    sock.on('room:state', (nextRoom: PublicRoomState) => {
      setRoom(nextRoom);
    });

    sock.on('card:private', (nextCard: PrivateBingoCard) => {
      setCard(nextCard);
    });

    sock.on('chat:history', (history: ChatMessage[]) => {
      setChat(history);
    });

    sock.on('chat:message', (msg: ChatMessage) => {
      setChat((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });

    sock.on('game:number_called', (entry: CalledNumberEntry) => {
      soundFX.playNumberCalled();
      setRoom((prev) => {
        if (!prev || !prev.currentSession) return prev;
        const already = prev.currentSession.calledNumbers.some((c) => c.number === entry.number);
        if (already) return prev;
        return {
          ...prev,
          currentSession: {
            ...prev.currentSession,
            calledNumbers: [...prev.currentSession.calledNumbers, entry],
          },
        };
      });
    });

    sock.on('game:winner', (winner: WinnerAnnouncement) => {
      soundFX.playWinFanfare();
      setRoom((prev) => {
        if (!prev || !prev.currentSession) return prev;
        return {
          ...prev,
          status: 'finished',
          currentSession: {
            ...prev.currentSession,
            status: 'finished',
            endedAt: winner.wonAt,
            winner,
          },
        };
      });
    });

    sock.on('room:kicked', (payload: { reason?: string }) => {
      clearTabSession(roomCode);
      setKickedReason(payload.reason || 'You were removed from the room by the host.');
      sock.disconnect();
    });

    sock.on('room:closed', (payload: { reason?: string }) => {
      clearTabSession(roomCode);
      setKickedReason(payload.reason || 'This private room was closed by the host.');
      sock.disconnect();
    });
  }, []);

  const setInitialSession = useCallback(
    (data: {
      room: PublicRoomState;
      playerId: string;
      playerToken: string;
      card: PrivateBingoCard;
    }) => {
      saveTabSession({
        roomCode: data.room.code,
        playerId: data.playerId,
        playerToken: data.playerToken,
      });
      setRoom(data.room);
      setPlayerId(data.playerId);
      setPlayerToken(data.playerToken);
      setCard(data.card);
      setKickedReason(null);
      setError(null);
      attachSocket(data.room.code, data.playerToken);
    },
    [attachSocket]
  );

  const connectToRoom = useCallback(
    async (roomCode: string) => {
      const code = roomCode.toUpperCase();
      const stored = loadTabSession(code);
      if (!stored) {
        setError('No active session for this room. Join using the room code.');
        return;
      }
      setLoading(true);
      setError(null);
      setKickedReason(null);
      try {
        const snapshot = await api.getSnapshot(code, stored.playerToken);
        setRoom(snapshot.room);
        setPlayerId(snapshot.playerId);
        setPlayerToken(stored.playerToken);
        setCard(snapshot.card);
        setChat(snapshot.chat);
        attachSocket(code, stored.playerToken);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to connect to room');
      } finally {
        setLoading(false);
      }
    },
    [attachSocket]
  );

  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, []);

  const sendChat = useCallback(
    (text: string) => {
      if (!socketRef.current || !connected) return;
      socketRef.current.emit('chat:send', { message: text });
    },
    [connected]
  );

  const toggleMarkViaSocket = useCallback(
    async (num: number) => {
      if (!room || !playerToken) return;
      if (socketRef.current && connected) {
        await new Promise<void>((resolve, reject) => {
          socketRef.current!.emit(
            'game:mark',
            { number: num },
            (res: { ok?: boolean; card?: PrivateBingoCard; error?: string }) => {
              if (res?.ok && res.card) {
                setCard(res.card);
                soundFX.playMark(res.card.markedNumbers.includes(num));
                resolve();
              } else {
                soundFX.playError();
                reject(new Error(res?.error || 'Could not mark number'));
              }
            }
          );
        });
      } else {
        const res = await api.toggleMark(room.code, playerToken, num);
        setCard(res.card);
        soundFX.playMark(res.card.markedNumbers.includes(num));
      }
    },
    [room, playerToken, connected]
  );

  const chooseNumberViaSocket = useCallback(
    async (num: number) => {
      if (!room || !playerToken) return;
      if (socketRef.current && connected) {
        await new Promise<void>((resolve, reject) => {
          socketRef.current!.emit(
            'game:choose_number',
            { number: num },
            (res: {
              ok?: boolean;
              room?: PublicRoomState;
              card?: PrivateBingoCard | null;
              error?: string;
            }) => {
              if (res?.ok) {
                if (res.room) setRoom(res.room);
                if (res.card) setCard(res.card);
                soundFX.playMark(true);
                resolve();
              } else {
                soundFX.playError();
                reject(new Error(res?.error || 'Could not choose number'));
              }
            }
          );
        });
      } else {
        const res = await api.chooseNumber(room.code, playerToken, num);
        setRoom(res.room);
        if (res.card) setCard(res.card);
        soundFX.playMark(true);
      }
    },
    [room, playerToken, connected]
  );

  const claimBingo = useCallback(async () => {
    if (!room || !playerToken) {
      throw new Error('Not connected to a room');
    }
    const res = await api.claimBingo(room.code, playerToken);
    if (!res.accepted) {
      soundFX.playError();
    }
    return res;
  }, [room, playerToken]);

  return (
    <GameContext.Provider
      value={{
        room,
        playerId,
        playerToken,
        card,
        chat,
        connected,
        loading,
        error,
        kickedReason,
        muted,
        toggleMute,
        setInitialSession,
        connectToRoom,
        disconnectRoom,
        setRoom,
        setCard,
        sendChat,
        chooseNumberViaSocket,
        toggleMarkViaSocket,
        claimBingo,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}
