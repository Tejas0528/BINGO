import express from 'express';
import cors from 'cors';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { BingoDatabase } from './db/index.js';
import { BingoEngine } from './game/engine.js';
import { createRoomsRouter } from './routes/rooms.js';
import { registerSocketHandlers } from './socket/handlers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface BingoAppContext {
  app: express.Express;
  httpServer: http.Server;
  io: Server;
  db: BingoDatabase;
  engine: BingoEngine;
  close: () => Promise<void>;
}

export function createBingoApp(options?: { dbPath?: string; serveClient?: boolean }): BingoAppContext {
  const db = new BingoDatabase(options?.dbPath);
  const engine = new BingoEngine(db);

  const app = express();
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'bingo-arena' });
  });

  app.use('/api/rooms', createRoomsRouter(engine));

  // Serve built client assets when running in production / single-server mode
  const clientCandidates = [
    path.resolve(__dirname, '../../client/dist'),
    path.resolve(__dirname, '../../../../client/dist'),
    path.resolve(process.cwd(), 'client/dist'),
  ];
  const clientDist = clientCandidates.find((p) => fs.existsSync(p));
  if (options?.serveClient !== false && clientDist) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: true, credentials: true },
  });

  engine.attachIO(io);
  registerSocketHandlers(io, engine);

  const close = async () => {
    engine.stopAllTimers();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    if (httpServer.listening) {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
    db.close();
  };

  return { app, httpServer, io, db, engine, close };
}
