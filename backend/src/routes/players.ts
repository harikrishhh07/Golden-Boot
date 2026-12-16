import { Router } from 'express';
import { registerParentAndPlayer, runProfileAgent } from '../agents/profileAgent.js';
import type { AppEnv } from '../config/env.js';
import type { GoldenBootsDb } from '../db/index.js';
import { assertPlayerReadAccess, getActorContext } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';

export function createPlayersRouter(db: GoldenBootsDb, appEnv: AppEnv): Router {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const players = await db.players.list();
      res.json({
        ok: true,
        data: players,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const playerId = req.params.id;
      const actor = getActorContext(req);
      await assertPlayerReadAccess(db, actor, playerId, { allowAssignedTutor: true });

      const player = await db.players.getById(playerId);
      if (!player) {
        throw new HttpError(404, 'PLAYER_NOT_FOUND', `Player "${playerId}" was not found`);
      }

      if (actor.role === 'tutor') {
        res.json({
          ok: true,
          data: {
            player: {
              player_id: player.player_id,
              first_name: player.first_name,
              grade: player.grade,
              weak_subjects: player.weak_subjects,
            },
            parent: null,
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const parent = await db.parents.getById(player.parent_id);

      res.json({
        ok: true,
        data: {
          player,
          parent: parent
            ? {
                parent_id: parent.parent_id,
                parent_name: parent.parent_name,
                consent_timestamp: parent.consent_timestamp,
                consent_version: parent.consent_version,
                account_status: parent.account_status,
              }
            : null,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const { parent, player } = await registerParentAndPlayer(db, req.body);
      const profileResult = await runProfileAgent(db, appEnv, {
        playerId: player.player_id,
      });

      res.status(201).json({
        ok: true,
        data: {
          parent: {
            parent_id: parent.parent_id,
            parent_name: parent.parent_name,
            consent_timestamp: parent.consent_timestamp,
            consent_version: parent.consent_version,
            account_status: parent.account_status,
          },
          player: profileResult.player,
          profile_agent: profileResult.output ?? null,
          emitted_event: profileResult.emittedEvent ?? null,
          execution_id: profileResult.executionId,
          n8n_dispatched: profileResult.n8nDispatched,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
