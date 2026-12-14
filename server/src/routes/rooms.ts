import { Router, type Request, type Response, type NextFunction } from 'express';
import { BingoEngine, GameError } from '../game/engine.js';

function getToken(req: Request): string {
  const header = req.header('x-player-token');
  if (header) return header.trim();
  const auth = req.header('authorization');
  if (auth?.startsWith('Bearer ')) return auth.slice(7).trim();
  return '';
}

export function createRoomsRouter(engine: BingoEngine): Router {
  const router = Router();

  router.post('/', (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = engine.createRoom(req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/join', (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = engine.joinRoom(req.body);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:code', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const snapshot = engine.getAuthenticatedSnapshot(String(req.params.code), token);
      res.json(snapshot);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:code/my-card', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const snapshot = engine.getAuthenticatedSnapshot(String(req.params.code), token);
      res.json({ card: snapshot.card });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:code/card/regenerate', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const card = engine.regenerateCard(String(req.params.code), token);
      res.json({ card });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:code/card', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const card = engine.saveCustomCard(String(req.params.code), token, req.body?.grid);
      res.json({ card });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:code/ready', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const room = engine.setReady(String(req.params.code), token, Boolean(req.body?.isReady));
      res.json({ room });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:code/settings', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const room = engine.updateRoomSettings(String(req.params.code), token, req.body ?? {});
      res.json({ room });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:code/kick', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const room = engine.kickPlayer(String(req.params.code), token, String(req.body?.playerId ?? ''));
      res.json({ room });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:code/leave', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      engine.leaveRoom(String(req.params.code), token);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:code/close', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      engine.closeRoom(String(req.params.code), token);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:code/start', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const room = engine.startGame(String(req.params.code), token);
      res.json({ room });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:code/choose', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const num = Number(req.body?.number);
      const result = engine.chooseNumber(String(req.params.code), token, num);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:code/mark', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const num = Number(req.body?.number);
      const card = engine.toggleMarkNumber(String(req.params.code), token, num);
      res.json({ card });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:code/claim', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const result = engine.claimBingo(String(req.params.code), token);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:code/play-again', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const room = engine.playAgain(String(req.params.code), token);
      res.json({ room });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:code/chat', (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = getToken(req);
      const message = engine.sendChatMessage(String(req.params.code), token, String(req.body?.message ?? ''));
      res.json({ message });
    } catch (err) {
      next(err);
    }
  });

  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof GameError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    res.status(500).json({ error: message });
  });

  return router;
}
