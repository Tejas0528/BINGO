import type {
  CreateRoomRequest,
  JoinRoomRequest,
  RoomAuthResponse,
  PublicRoomState,
  PrivateBingoCard,
  ChatMessage,
  GameMode,
  WinningPattern,
  WinnerAnnouncement,
  CalledNumberEntry,
} from '@bingo/shared';

async function request<T>(
  url: string,
  options: RequestInit & { token?: string } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.token) {
    headers['X-Player-Token'] = options.token;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  createRoom(payload: CreateRoomRequest): Promise<RoomAuthResponse> {
    return request('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  joinRoom(payload: JoinRoomRequest): Promise<RoomAuthResponse> {
    return request('/api/rooms/join', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getSnapshot(
    code: string,
    token: string
  ): Promise<{
    room: PublicRoomState;
    playerId: string;
    card: PrivateBingoCard;
    chat: ChatMessage[];
  }> {
    return request(`/api/rooms/${encodeURIComponent(code)}`, { token });
  },

  regenerateCard(code: string, token: string): Promise<{ card: PrivateBingoCard }> {
    return request(`/api/rooms/${encodeURIComponent(code)}/card/regenerate`, {
      method: 'POST',
      token,
    });
  },

  saveCustomCard(
    code: string,
    token: string,
    grid: (number | null)[][]
  ): Promise<{ card: PrivateBingoCard }> {
    return request(`/api/rooms/${encodeURIComponent(code)}/card`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ grid }),
    });
  },

  setReady(code: string, token: string, isReady: boolean): Promise<{ room: PublicRoomState }> {
    return request(`/api/rooms/${encodeURIComponent(code)}/ready`, {
      method: 'POST',
      token,
      body: JSON.stringify({ isReady }),
    });
  },

  updateSettings(
    code: string,
    token: string,
    updates: {
      maxPlayers?: number;
      gameMode?: GameMode;
      winningPatterns?: WinningPattern[];
      callIntervalMs?: number;
    }
  ): Promise<{ room: PublicRoomState }> {
    return request(`/api/rooms/${encodeURIComponent(code)}/settings`, {
      method: 'PATCH',
      token,
      body: JSON.stringify(updates),
    });
  },

  kickPlayer(code: string, token: string, playerId: string): Promise<{ room: PublicRoomState }> {
    return request(`/api/rooms/${encodeURIComponent(code)}/kick`, {
      method: 'POST',
      token,
      body: JSON.stringify({ playerId }),
    });
  },

  leaveRoom(code: string, token: string): Promise<{ ok: boolean }> {
    return request(`/api/rooms/${encodeURIComponent(code)}/leave`, {
      method: 'POST',
      token,
    });
  },

  closeRoom(code: string, token: string): Promise<{ ok: boolean }> {
    return request(`/api/rooms/${encodeURIComponent(code)}/close`, {
      method: 'POST',
      token,
    });
  },

  startGame(code: string, token: string): Promise<{ room: PublicRoomState }> {
    return request(`/api/rooms/${encodeURIComponent(code)}/start`, {
      method: 'POST',
      token,
    });
  },

  chooseNumber(
    code: string,
    token: string,
    number: number
  ): Promise<{ called: CalledNumberEntry; room: PublicRoomState; card: PrivateBingoCard | null }> {
    return request(`/api/rooms/${encodeURIComponent(code)}/choose`, {
      method: 'POST',
      token,
      body: JSON.stringify({ number }),
    });
  },

  toggleMark(code: string, token: string, number: number): Promise<{ card: PrivateBingoCard }> {
    return request(`/api/rooms/${encodeURIComponent(code)}/mark`, {
      method: 'POST',
      token,
      body: JSON.stringify({ number }),
    });
  },

  claimBingo(
    code: string,
    token: string
  ): Promise<{ accepted: boolean; winner?: WinnerAnnouncement; reason?: string }> {
    return request(`/api/rooms/${encodeURIComponent(code)}/claim`, {
      method: 'POST',
      token,
    });
  },

  playAgain(code: string, token: string): Promise<{ room: PublicRoomState }> {
    return request(`/api/rooms/${encodeURIComponent(code)}/play-again`, {
      method: 'POST',
      token,
    });
  },
};
