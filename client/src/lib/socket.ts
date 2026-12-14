import { io, type Socket } from 'socket.io-client';

export function createArenaSocket(roomCode: string, playerToken: string): Socket {
  return io('/', {
    auth: { roomCode, playerToken },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 15,
    reconnectionDelay: 1000,
  });
}
