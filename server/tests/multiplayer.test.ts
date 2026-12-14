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

test('5x5 card validation enforces 25 unique numbers (1-75) with NO free space', () => {
  const validGrid = generateClassic5x5Grid();
  assert.equal(validGrid.length, 5);
  assert.equal(validGrid.flat().length, 25);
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

  // Out of range number (> 75) must be rejected
  const outOfRange = validGrid.map((r) => [...r]);
  outOfRange[4][4] = 88;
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
    // Reject capacity < 2 or > 15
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

    // Create private room with maxPlayers = 2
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

    // Cannot start with only 1 player
    const startWithOne = await apiJson<{ error: string }>(baseUrl, `/api/rooms/${code}/start`, {
      method: 'POST',
      token: created.data.playerToken,
    });
    assert.equal(startWithOne.status, 400);

    // Player 2 joins
    const joined2 = await apiJson<{
      room: PublicRoomState;
      playerId: string;
      playerToken: string;
    }>(baseUrl, '/api/rooms/join', {
      method: 'POST',
      body: { code, nickname: 'Bob', avatar: 'neon-fox' },
    });
    assert.equal(joined2.status, 200);

    // Player 3 rejected because room is full (2/2)
    const joined3 = await apiJson<{ error: string }>(baseUrl, '/api/rooms/join', {
      method: 'POST',
      body: { code, nickname: 'Charlie', avatar: 'astro-cat' },
    });
    assert.equal(joined3.status, 403);

    // Non-host cannot start game
    const bobStart = await apiJson<{ error: string }>(baseUrl, `/api/rooms/${code}/start`, {
      method: 'POST',
      token: joined2.data.playerToken,
    });
    assert.equal(bobStart.status, 403);

    // Increase maxPlayers to 3, mark both ready, start game, then verify late join blocked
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

    // Late join after start must be rejected
    const lateJoin = await apiJson<{ error: string }>(baseUrl, '/api/rooms/join', {
      method: 'POST',
      body: { code, nickname: 'LatePlayer', avatar: 'astro-cat' },
    });
    assert.equal(lateJoin.status, 403);
  } finally {
    await ctx.close();
  }
});

test('Multi-player simulation: strict card privacy, synchronized calls, server win validation & replay', async () => {
  const { ctx, baseUrl } = await startTestServer();
  const sockets: Socket[] = [];

  try {
    // 1. Alice creates room (manual callIntervalMs=0 for deterministic test draws)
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
        callIntervalMs: 0,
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

    // 3. Customize Bob's card manually with known row 0: [1, 2, 3, 4, 5]
    const bobCustomGrid = [
      [1, 2, 3, 4, 5],
      [11, 12, 13, 14, 15],
      [21, 22, 23, 24, 25],
      [31, 32, 33, 34, 35],
      [41, 42, 43, 44, 45],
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

    // 4. Connect all 3 players via Socket.IO and capture all incoming events
    const sockAlice = await connectSocket(baseUrl, code, alice.data.playerToken);
    const sockBob = await connectSocket(baseUrl, code, bob.data.playerToken);
    const sockCarol = await connectSocket(baseUrl, code, carol.data.playerToken);
    sockets.push(sockAlice, sockBob, sockCarol);

    const alicePayloads: unknown[] = [];
    const bobCalls: number[] = [];
    const carolCalls: number[] = [];
    const aliceCalls: number[] = [];
    let winnerBroadcastToCarol: WinnerAnnouncement | null = null;

    sockAlice.on('room:state', (p) => alicePayloads.push(p));
    sockAlice.on('card:private', (c: PrivateBingoCard) => {
      assert.equal(c.playerId, alice.data.playerId, 'Alice must only ever receive her own card');
    });
    sockBob.on('card:private', (c: PrivateBingoCard) => {
      assert.equal(c.playerId, bob.data.playerId, 'Bob must only ever receive his own card');
    });
    sockCarol.on('card:private', (c: PrivateBingoCard) => {
      assert.equal(c.playerId, carol.data.playerId, 'Carol must only ever receive her own card');
    });

    sockAlice.on('game:number_called', (e: CalledNumberEntry) => aliceCalls.push(e.number));
    sockBob.on('game:number_called', (e: CalledNumberEntry) => bobCalls.push(e.number));
    sockCarol.on('game:number_called', (e: CalledNumberEntry) => carolCalls.push(e.number));
    sockCarol.on('game:winner', (w: WinnerAnnouncement) => {
      winnerBroadcastToCarol = w;
    });

    // 5. Verify PRIVACY on public room snapshot: host Alice's snapshot must NEVER include Bob/Carol cards
    const aliceSnap = await apiJson<{ room: PublicRoomState; card: PrivateBingoCard }>(
      baseUrl,
      `/api/rooms/${code}`,
      { token: alice.data.playerToken }
    );
    const serializedRoom = JSON.stringify(aliceSnap.data.room);
    assert.equal(serializedRoom.includes('grid'), false, 'Public room JSON must never contain grid');
    assert.equal(
      serializedRoom.includes('markedNumbers'),
      false,
      'Public room JSON must never contain markedNumbers'
    );
    assert.equal(
      serializedRoom.includes(JSON.stringify(bobCustomGrid)),
      false,
      'Host snapshot must NEVER reveal Bob custom grid'
    );

    // 6. All 3 players mark Ready & Host starts the game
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

    // Modifying card after game start must be rejected
    const lateEdit = await apiJson<{ error: string }>(baseUrl, `/api/rooms/${code}/card/regenerate`, {
      method: 'POST',
      token: carol.data.playerToken,
    });
    assert.equal(lateEdit.status, 400);

    // Premature BINGO claim must be rejected
    const fakeClaim = await apiJson<{ accepted: boolean; reason?: string }>(
      baseUrl,
      `/api/rooms/${code}/claim`,
      { method: 'POST', token: bob.data.playerToken }
    );
    assert.equal(fakeClaim.data.accepted, false);

    // 7. Call numbers until Bob's row [1,2,3,4,5] has all 5 numbers called
    const targetRow = new Set([1, 2, 3, 4, 5]);
    const hitTarget = new Set<number>();
    let totalDrawn = 0;

    while (hitTarget.size < 5 && totalDrawn < 75) {
      const drawRes = await apiJson<{ called: CalledNumberEntry }>(
        baseUrl,
        `/api/rooms/${code}/draw`,
        { method: 'POST', token: alice.data.playerToken }
      );
      totalDrawn++;
      const num = drawRes.data.called.number;
      if (targetRow.has(num)) {
        hitTarget.add(num);
        const markRes = await apiJson<{ card: PrivateBingoCard }>(
          baseUrl,
          `/api/rooms/${code}/mark`,
          {
            method: 'POST',
            token: bob.data.playerToken,
            body: { number: num },
          }
        );
        assert.equal(markRes.status, 200);
      }
    }
    assert.equal(hitTarget.size, 5);

    // Wait briefly for all socket events to propagate
    await new Promise((r) => setTimeout(r, 80));

    // Verify all 3 players received the exact same numbers in the exact same order, with zero duplicates
    assert.equal(aliceCalls.length, totalDrawn);
    assert.deepEqual(bobCalls, aliceCalls);
    assert.deepEqual(carolCalls, aliceCalls);
    assert.equal(new Set(aliceCalls).size, aliceCalls.length, 'No duplicate called numbers allowed');

    // 8. Bob claims valid BINGO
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

    // Verify Carol received winner announcement WITHOUT Bob's card details
    assert.ok(winnerBroadcastToCarol);
    assert.equal(winnerBroadcastToCarol!.nickname, 'Bob');
    assert.equal(
      JSON.stringify(winnerBroadcastToCarol).includes('grid'),
      false,
      'Winner broadcast must NEVER reveal winner card'
    );

    // Also verify none of Alice's received room:state events leaked any card grids
    const allAliceSocketText = JSON.stringify(alicePayloads);
    assert.equal(allAliceSocketText.includes(JSON.stringify(bobCustomGrid)), false);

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
