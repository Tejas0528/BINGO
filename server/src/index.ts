import { createBingoApp } from './app.js';
import { startRoomCleanupJob } from './game/cleanup.js';

const PORT = Number(process.env.PORT ?? 3001);
const ctx = createBingoApp({ serveClient: true });
const cleanupTimer = startRoomCleanupJob(ctx.engine);

ctx.httpServer.listen(PORT, () => {
  console.log(`Bingo Arena server listening on http://localhost:${PORT}`);
});

const shutdown = async () => {
  clearInterval(cleanupTimer);
  await ctx.close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
