import test from 'node:test';
import assert from 'node:assert/strict';
import { io as ioClient, type Socket } from 'socket.io-client';
import { createBingoApp } from '../src/app.js';
import {
  validateCardGrid,
  validateBingoClaim,
  generateClassic5x5Grid,
  generateBingo90Grid,
  type PublicRoomState,
  type PrivateBingoCard,
  type CalledNumberEntry,
  type WinnerAnnouncement,
} from '../../shared/src/index.js';

async function startTestServer() {
  const ctx = createBingoApp({ dbPath: ':memory:', serveClient: false });
  await new Promise<void>((resolve) => {
    ctx.httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = ctx.httpServer.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return { ctx, baseUrl };
}

async function apiJson<T>(
  baseUrl: string,
  path: string,
  options: { method?: string; body?: unknown; token?: string } = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers['X-Player-Token'] = options.token;
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

function connectSocket(baseUrl: string, roomCode: string, playerToken: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const sock = ioClient(baseUrl, {
      auth: { roomCode, playerToken },
      transports: ['websocket'],
      reconnection: false,
    });
    sock.once('connect', () => resolve(sock));
    sock.once('connect_error', (err) => reject(err));
  });
}

test('5x5 card validation enforces 25 unique numbers (1-25) with NO free space', () => {
  const validGrid = generateClassic5x5Grid();
  assert.equal(validGrid.length, 5);
  const flat = validGrid.flat();
  assert.equal(flat.length, 25);
  assert.ok(flat.every((n) => n >= 1 && n <= 25));
  assert.equal(new Set(flat).size, 25);
  assert.equal(validateCardGrid('classic_5x5', validGrid).valid, true);

  // Center null (FREE space) must be rejected
  const withFreeSpace: (number | null)[][] = validGrid.map((r) => [...r]);
  withFreeSpace[2][2] = null;
  const freeResult = validateCardGrid('classic_5x5', withFreeSpace);
  assert.equal(freeResult.valid, false);

  // Duplicate number must be rejected
  const withDuplicate = validGrid.map((r) => [...r]);
  withDuplicate[0][1] = withDuplicate[0][0];
  const dupResult = validateCardGrid('classic_5x5', withDuplicate);
  assert.equal(dupResult.valid, false);
  assert.ok(dupResult.duplicateValues.includes(withDuplicate[0][0]));

  // Out of range number (> 25) must be rejected
  const outOfRange = validGrid.map((r) => [...r]);
  outOfRange[4][4] = 26;
  assert.equal(validateCardGrid('classic_5x5', outOfRange).valid, false);
});

test('Winning pattern validation verifies all 5x5 patterns and 90-ball patterns', () => {
  const grid = [
    [1, 2, 3, 4, 5],
    [6, 7, 8, 9, 10],
    [11, 12, 13, 14, 15],
    [16, 17, 18, 19, 20],
    [21, 22, 23, 24, 25],
  ];

  // Uncalled number cannot count even if marked
  assert.equal(
    validateBingoClaim('classic_5x5', grid, [1, 2, 3, 4, 5], [1, 2, 3, 4], ['horizontal_line']).valid,
    false
  );

  // Horizontal line valid
  assert.equal(
    validateBingoClaim('classic_5x5', grid, [1, 2, 3, 4, 5], [1, 2, 3, 4, 5], ['horizontal_line']).matchedPattern,
    'horizontal_line'
  );

  // Vertical line valid
  assert.equal(
    validateBingoClaim('classic_5x5', grid, [3, 8, 13, 18, 23], [3, 8, 13, 18, 23], ['vertical_line']).matchedPattern,
    'vertical_line'
  );

  // Diagonal line valid
  assert.equal(
    validateBingoClaim('classic_5x5', grid, [1, 7, 13, 19, 25], [1, 7, 13, 19, 25], ['diagonal_line']).matchedPattern,
    'diagonal_line'
  );

  // Four corners valid
  assert.equal(
    validateBingoClaim('classic_5x5', grid, [1, 5, 21, 25], [1, 5, 21, 25], ['four_corners']).matchedPattern,
    'four_corners'
  );

  // Full house valid
  const all25 = grid.flat();
  assert.equal(
    validateBingoClaim('classic_5x5', grid, all25, all25, ['full_house']).matchedPattern,
    'full_house'
  );

  // 90-ball ticket 1-line check
  const ticket90 = generateBingo90Grid();
  const row0Nums = ticket90[0].filter((n): n is number => n !== null);
  assert.equal(row0Nums.length, 5);
  assert.equal(
    validateBingoClaim('bingo_90', ticket90, row0Nums, row0Nums, ['one_line']).matchedPattern,
    'one_line'
  );
});

test('Private rooms enforce capacity limits (2-15), no late joining, and host-only controls', async () => {
  const { ctx, baseUrl } = await startTestServer();
  try {
    const tooSmall = await apiJson<{ error: string }>(baseUrl, '/api/rooms', {
      method: 'POST',
      body: {
        nickname: 'Host',
        avatar: 'cyber-wolf',
        maxPlayers: 1,
        gameMode: 'classic_5x5',
        winningPatterns: ['horizontal_line'],
        callIntervalMs: 0,
      },
    });
    assert.equal(tooSmall.status, 400);

    const tooLarge = await apiJson<{ error: string }>(baseUrl, '/api/rooms', {
      method: 'POST',
      body: {
        nickname: 'Host',
        avatar: 'cyber-wolf',
        maxPlayers: 16,
        gameMode: 'classic_5x5',
        winningPatterns: ['horizontal_line'],
        callIntervalMs: 0,
      },
    });
    assert.equal(tooLarge.status, 400);

    const created = await apiJson<{
      room: PublicRoomState;
      playerId: string;
      playerToken: string;
      card: PrivateBingoCard;
    }>(baseUrl, '/api/rooms', {
      method: 'POST',
      body: {
        nickname: 'Alice',
        avatar: 'cyber-wolf',
        maxPlayers: 2,
        gameMode: 'classic_5x5',
        winningPatterns: ['horizontal_line'],
        callIntervalMs: 0,
      },
    });
    assert.equal(created.status, 201);
    const code = created.data.room.code;

    const startWithOne = await apiJson<{ error: string }>(baseUrl, `/api/rooms/${code}/start`, {
      method: 'POST',
      token: created.data.playerToken,
    });
    assert.equal(startWithOne.status, 400);

    const joined2 = await apiJson<{
      room: PublicRoomState;
      playerId: string;
      playerToken: string;
    }>(baseUrl, '/api/rooms/join', {
      method: 'POST',
      body: { code, nickname: 'Bob', avatar: 'neon-fox' },
    });
    assert.equal(joined2.status, 200);

    const joined3 = await apiJson<{ error: string }>(baseUrl, '/api/rooms/join', {
      method: 'POST',
      body: { code, nickname: 'Charlie', avatar: 'astro-cat' },
    });
    assert.equal(joined3.status, 403);

    const bobStart = await apiJson<{ error: string }>(baseUrl, `/api/rooms/${code}/start`, {
      method: 'POST',
      token: joined2.data.playerToken,
    });
    assert.equal(bobStart.status, 403);

    await apiJson(baseUrl, `/api/rooms/${code}/settings`, {
      method: 'PATCH',
      token: created.data.playerToken,
      body: { maxPlayers: 3 },
    });
    await apiJson(baseUrl, `/api/rooms/${code}/ready`, {
      method: 'POST',
      token: created.data.playerToken,
      body: { isReady: true },
    });
    await apiJson(baseUrl, `/api/rooms/${code}/ready`, {
      method: 'POST',
      token: joined2.data.playerToken,
      body: { isReady: true },
    });

    const started = await apiJson<{ room: PublicRoomState }>(baseUrl, `/api/rooms/${code}/start`, {
      method: 'POST',
      token: created.data.playerToken,
    });
    assert.equal(started.status, 200);
    assert.equal(started.data.room.status, 'playing');

    const lateJoin = await apiJson<{ error: string }>(baseUrl, '/api/rooms/join', {
      method: 'POST',
      body: { code, nickname: 'LatePlayer', avatar: 'astro-cat' },
    });
    assert.equal(lateJoin.status, 403);
  } finally {
    await ctx.close();
  }
});

test('Multi-player simulation: 1-25 turn-based manual choosing, turn rotation, privacy & server win validation', async () => {
  const { ctx, baseUrl } = await startTestServer();
  const sockets: Socket[] = [];

  try {
    // 1. Alice creates room with 20s turn timer
    const alice = await apiJson<{
      room: PublicRoomState;
      playerId: string;
      playerToken: string;
      card: PrivateBingoCard;
    }>(baseUrl, '/api/rooms', {
      method: 'POST',
      body: {
        nickname: 'Alice',
        avatar: 'cyber-wolf',
        maxPlayers: 5,
        gameMode: 'classic_5x5',
        winningPatterns: ['horizontal_line'],
        callIntervalMs: 20000,
      },
    });
    const code = alice.data.room.code;

    // 2. Bob and Carol join
    const bob = await apiJson<{
      room: PublicRoomState;
      playerId: string;
      playerToken: string;
      card: PrivateBingoCard;
    }>(baseUrl, '/api/rooms/join', {
      method: 'POST',
      body: { code, nickname: 'Bob', avatar: 'neon-fox' },
    });

    const carol = await apiJson<{
      room: PublicRoomState;
      playerId: string;
      playerToken: string;
      card: PrivateBingoCard;
    }>(baseUrl, '/api/rooms/join', {
      method: 'POST',
      body: { code, nickname: 'Carol', avatar: 'astro-cat' },
    });

    // 3. Customize Bob's 1-25 card manually with row 0 = [1, 2, 3, 4, 5]
    const bobCustomGrid = [
      [1, 2, 3, 4, 5],
      [6, 7, 8, 9, 10],
      [11, 12, 13, 14, 15],
      [16, 17, 18, 19, 20],
      [21, 22, 23, 24, 25],
    ];
    const savedBob = await apiJson<{ card: PrivateBingoCard }>(
      baseUrl,
      `/api/rooms/${code}/card`,
      {
        method: 'PUT',
        token: bob.data.playerToken,
        body: { grid: bobCustomGrid },
      }
    );
    assert.equal(savedBob.status, 200);

    // 4. Connect all 3 players via Socket.IO
    const sockAlice = await connectSocket(baseUrl, code, alice.data.playerToken);
    const sockBob = await connectSocket(baseUrl, code, bob.data.playerToken);
    const sockCarol = await connectSocket(baseUrl, code, carol.data.playerToken);
    sockets.push(sockAlice, sockBob, sockCarol);

    const alicePayloads: unknown[] = [];
    const aliceCalls: number[] = [];
    const bobCalls: number[] = [];
    const carolCalls: number[] = [];
    let winnerBroadcastToCarol: WinnerAnnouncement | null = null;

    sockAlice.on('room:state', (p) => alicePayloads.push(p));
    sockAlice.on('card:private', (c: PrivateBingoCard) => {
      assert.equal(c.playerId, alice.data.playerId);
    });
    sockBob.on('card:private', (c: PrivateBingoCard) => {
      assert.equal(c.playerId, bob.data.playerId);
    });
    sockCarol.on('card:private', (c: PrivateBingoCard) => {
      assert.equal(c.playerId, carol.data.playerId);
    });

    sockAlice.on('game:number_called', (e: CalledNumberEntry) => aliceCalls.push(e.number));
    sockBob.on('game:number_called', (e: CalledNumberEntry) => bobCalls.push(e.number));
    sockCarol.on('game:number_called', (e: CalledNumberEntry) => carolCalls.push(e.number));
    sockCarol.on('game:winner', (w: WinnerAnnouncement) => {
      winnerBroadcastToCarol = w;
    });

    // 5. Verify PRIVACY on public room snapshot
    const aliceSnap = await apiJson<{ room: PublicRoomState; card: PrivateBingoCard }>(
      baseUrl,
      `/api/rooms/${code}`,
      { token: alice.data.playerToken }
    );
    const serializedRoom = JSON.stringify(aliceSnap.data.room);
    assert.equal(serializedRoom.includes('grid'), false);
    assert.equal(serializedRoom.includes('markedNumbers'), false);
    assert.equal(serializedRoom.includes(JSON.stringify(bobCustomGrid)), false);

    // 6. All 3 mark Ready & Host starts the game
    for (const p of [alice, bob, carol]) {
      await apiJson(baseUrl, `/api/rooms/${code}/ready`, {
        method: 'POST',
        token: p.data.playerToken,
        body: { isReady: true },
      });
    }

    const startRes = await apiJson<{ room: PublicRoomState }>(baseUrl, `/api/rooms/${code}/start`, {
      method: 'POST',
      token: alice.data.playerToken,
    });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.data.room.currentSession?.currentTurnPlayerId, alice.data.playerId);

    // Out-of-turn choice by Bob must be rejected (403)
    const outOfTurn = await apiJson<{ error: string }>(baseUrl, `/api/rooms/${code}/choose`, {
      method: 'POST',
      token: bob.data.playerToken,
      body: { number: 1 },
    });
    assert.equal(outOfTurn.status, 403);

    // Out-of-range choice (26) must be rejected (400)
    const outOfRange = await apiJson<{ error: string }>(baseUrl, `/api/rooms/${code}/choose`, {
      method: 'POST',
      token: alice.data.playerToken,
      body: { number: 26 },
    });
    assert.equal(outOfRange.status, 400);

    // 7. Turn-based choosing: Alice -> 1, Bob -> 2, Carol -> 3, Alice -> 4, Bob -> 5
    const turns = [
      { player: alice, num: 1, nextId: bob.data.playerId },
      { player: bob, num: 2, nextId: carol.data.playerId },
      { player: carol, num: 3, nextId: alice.data.playerId },
      { player: alice, num: 4, nextId: bob.data.playerId },
      { player: bob, num: 5, nextId: carol.data.playerId },
    ];

    for (const t of turns) {
      const res = await apiJson<{
        called: CalledNumberEntry;
        room: PublicRoomState;
      }>(baseUrl, `/api/rooms/${code}/choose`, {
        method: 'POST',
        token: t.player.data.playerToken,
        body: { number: t.num },
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.called.number, t.num);
      assert.equal(res.data.called.calledByPlayerId, t.player.data.playerId);
      assert.equal(res.data.room.currentSession?.currentTurnPlayerId, t.nextId);
    }

    // Duplicate number choice by Carol (trying 1 again) must be rejected (409)
    const dupChoice = await apiJson<{ error: string }>(baseUrl, `/api/rooms/${code}/choose`, {
      method: 'POST',
      token: carol.data.playerToken,
      body: { number: 1 },
    });
    assert.equal(dupChoice.status, 409);

    // Wait briefly for all socket events to propagate
    await new Promise((r) => setTimeout(r, 80));

    // Verify all 3 players received [1, 2, 3, 4, 5] in exact sync
    assert.deepEqual(aliceCalls, [1, 2, 3, 4, 5]);
    assert.deepEqual(bobCalls, [1, 2, 3, 4, 5]);
    assert.deepEqual(carolCalls, [1, 2, 3, 4, 5]);

    // Bob marks numbers 1, 3, 4 on his card (2 and 5 were auto-marked when Bob chose them!)
    for (const n of [1, 3, 4]) {
      const markRes = await apiJson<{ card: PrivateBingoCard }>(
        baseUrl,
        `/api/rooms/${code}/mark`,
        {
          method: 'POST',
          token: bob.data.playerToken,
          body: { number: n },
        }
      );
      assert.equal(markRes.status, 200);
    }

    // 8. Bob claims valid BINGO (horizontal row 0: [1,2,3,4,5])
    const winClaim = await apiJson<{ accepted: boolean; winner?: WinnerAnnouncement }>(
      baseUrl,
      `/api/rooms/${code}/claim`,
      { method: 'POST', token: bob.data.playerToken }
    );
    assert.equal(winClaim.status, 200);
    assert.equal(winClaim.data.accepted, true);
    assert.equal(winClaim.data.winner?.playerId, bob.data.playerId);
    assert.equal(winClaim.data.winner?.pattern, 'horizontal_line');

    await new Promise((r) => setTimeout(r, 80));

    assert.ok(winnerBroadcastToCarol);
    assert.equal(winnerBroadcastToCarol!.nickname, 'Bob');
    assert.equal(JSON.stringify(winnerBroadcastToCarol).includes('grid'), false);
    assert.equal(JSON.stringify(alicePayloads).includes(JSON.stringify(bobCustomGrid)), false);

    // 9. Host clicks Play Again -> room returns to lobby cleanly
    const replay = await apiJson<{ room: PublicRoomState }>(
      baseUrl,
      `/api/rooms/${code}/play-again`,
      { method: 'POST', token: alice.data.playerToken }
    );
    assert.equal(replay.status, 200);
    assert.equal(replay.data.room.status, 'lobby');
    assert.equal(replay.data.room.players.every((p) => !p.isReady), true);
  } finally {
    for (const s of sockets) s.disconnect();
    await ctx.close();
  }
});
