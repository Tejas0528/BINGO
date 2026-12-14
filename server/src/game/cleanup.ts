import type { BingoEngine } from './engine.js';

const DEFAULT_INACTIVITY_MS = 2 * 60 * 60 * 1000; // 2 hours
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000; // every 10 minutes

export function startRoomCleanupJob(
  engine: BingoEngine,
  maxInactiveMs = DEFAULT_INACTIVITY_MS
): NodeJS.Timeout {
  return setInterval(() => {
    try {
      engine.db.cleanupInactiveRooms(maxInactiveMs);
    } catch {
      // Non-fatal cleanup error
    }
  }, CLEANUP_INTERVAL_MS);
}
