import { Router } from 'express';
import type { GoldenBootsDb } from '../db/index.js';
import { assertPlayerReadAccess, getActorContext } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';

export function createFootballRouter(db: GoldenBootsDb): Router {
  const router = Router();

  router.get('/:playerId', async (req, res, next) => {
    try {
      const playerId = req.params.playerId;
      const actor = getActorContext(req);
      await assertPlayerReadAccess(db, actor, playerId, { allowAssignedTutor: false });

      const player = await db.players.getById(playerId);
      if (!player) {
        throw new HttpError(404, 'PLAYER_NOT_FOUND', `Player "${playerId}" was not found`);
      }

      const plans = await db.footballPlans.listByPlayerId(playerId);
      const sorted = [...plans].sort((a, b) =>
        b.generated_at.localeCompare(a.generated_at),
      );

      res.json({
        ok: true,
        data: sorted,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
