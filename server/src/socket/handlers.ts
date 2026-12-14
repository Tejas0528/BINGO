import type { Server, Socket } from 'socket.io';
import { BingoEngine, GameError } from '../game/engine.js';

interface SocketAuth {
  roomCode?: string;
  playerToken?: string;
}

export function registerSocketHandlers(io: Server, engine: BingoEngine): void {
  const activeSocketByPlayer = new Map<string, string>();

  io.use((socket, next) => {
    try {
      const auth = (socket.handshake.auth ?? {}) as SocketAuth;
      const roomCode = String(auth.roomCode ?? '');
      const playerToken = String(auth.playerToken ?? '');
      const { room, player } = engine.authenticateMember(roomCode, playerToken);
      socket.data.roomCode = room.code;
      socket.data.roomId = room.id;
      socket.data.playerId = player.id;
      socket.data.playerToken = playerToken;
      next();
    } catch (err) {
      const message = err instanceof GameError ? err.message : 'Unauthorized socket connection';
      next(new Error(message));
    }
  });

  io.on('connection', (socket: Socket) => {
    const roomId = socket.data.roomId as string;
    const roomCode = socket.data.roomCode as string;
    const playerId = socket.data.playerId as string;
    const playerToken = socket.data.playerToken as string;

    // Prevent duplicate concurrent sessions for the same player token
    const previousSocketId = activeSocketByPlayer.get(playerId);
    if (previousSocketId && previousSocketId !== socket.id) {
      const prevSocket = io.sockets.sockets.get(previousSocketId);
      if (prevSocket) {
        prevSocket.emit('session:replaced', {
          reason: 'Connected from a newer session.',
        });
        prevSocket.disconnect(true);
      }
    }
    activeSocketByPlayer.set(playerId, socket.id);

    socket.join(`room:${roomId}`);
    socket.join(`player:${playerId}`);

    engine.db.setMemberOnline(roomId, playerId, true);
    const snapshot = engine.getAuthenticatedSnapshot(roomCode, playerToken);

    // Send private card ONLY to this individual socket
    socket.emit('card:private', snapshot.card);
    socket.emit('chat:history', snapshot.chat);
    // Broadcast sanitized public state to room
    io.to(`room:${roomId}`).emit('room:state', snapshot.room);

    socket.on('player:ready', (payload: { isReady?: boolean }, ack?: (res: unknown) => void) => {
      try {
        const room = engine.setReady(roomCode, playerToken, Boolean(payload?.isReady));
        ack?.({ ok: true, room });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Failed to update ready' });
      }
    });

    socket.on('game:mark', (payload: { number?: number }, ack?: (res: unknown) => void) => {
      try {
        const card = engine.toggleMarkNumber(roomCode, playerToken, Number(payload?.number));
        ack?.({ ok: true, card });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Cannot mark number' });
      }
    });

    socket.on('game:claim_bingo', (_payload: unknown, ack?: (res: unknown) => void) => {
      try {
        const result = engine.claimBingo(roomCode, playerToken);
        ack?.({ ok: true, ...result });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Claim failed' });
      }
    });

    socket.on(
      'game:choose_number',
      (payload: { number?: number }, ack?: (res: unknown) => void) => {
        try {
          const result = engine.chooseNumber(roomCode, playerToken, Number(payload?.number));
          ack?.({ ok: true, ...result });
        } catch (err) {
          ack?.({
            ok: false,
            error: err instanceof Error ? err.message : 'Cannot choose number',
          });
        }
      }
    );

    socket.on('chat:send', (payload: { message?: string }, ack?: (res: unknown) => void) => {
      try {
        const message = engine.sendChatMessage(roomCode, playerToken, String(payload?.message ?? ''));
        ack?.({ ok: true, message });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Message failed' });
      }
    });

    socket.on('disconnect', () => {
      if (activeSocketByPlayer.get(playerId) === socket.id) {
        activeSocketByPlayer.delete(playerId);
        if (engine.db.isRoomMember(roomId, playerId)) {
          engine.db.setMemberOnline(roomId, playerId, false);
          const room = engine.db.getPublicRoomState(roomId);
          if (room && room.status !== 'closed') {
            io.to(`room:${roomId}`).emit('room:state', room);
          }
        }
      }
    });
  });
}
