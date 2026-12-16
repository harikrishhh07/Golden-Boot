import { Router } from 'express';
import { z } from 'zod';
import {
  approveTutorOffer,
  issueApprovalToken,
  rejectTutorOffer,
} from '../agents/approvalGate.js';
import { runClassAssistant, type ClassAssistantOutput } from '../agents/classAssistant.js';
import type { AppEnv } from '../config/env.js';
import type { GoldenBootsDb } from '../db/index.js';
import { assertPlayerReadAccess, getActorContext } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';

const decisionBodySchema = z
  .object({
    approval_token: z.string().trim().min(10),
    correlation_id: z.string().trim().min(4).optional(),
  })
  .strict();

export function createOffersRouter(db: GoldenBootsDb, appEnv: AppEnv): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const actor = getActorContext(req);
      if (actor.role === 'tutor') {
        throw new HttpError(
          403,
          'FORBIDDEN_OFFERS_ACCESS',
          'Tutors are not authorized to browse match offers',
        );
      }

      const playerId = typeof req.query.playerId === 'string' ? req.query.playerId.trim() : '';
      if (playerId) {
        await assertPlayerReadAccess(db, actor, playerId, { allowAssignedTutor: false });
      }

      let offers = playerId
        ? await db.matchOffers.listByPlayerId(playerId)
        : await db.matchOffers.list();

      const [tutors, players] = await Promise.all([db.tutors.list(), db.players.list()]);
      const tutorMap = new Map(tutors.map((t) => [t.tutor_id, t.tutor_display_name]));
      const playerParentMap = new Map(players.map((p) => [p.player_id, p.parent_id]));

      if (actor.role === 'parent' && actor.actorId) {
        offers = offers.filter((o) => playerParentMap.get(o.player_id) === actor.actorId);
      }

      const enriched = offers.map((offer) => {
        const parentId = playerParentMap.get(offer.player_id);
        const approvalToken =
          offer.approval_status === 'PENDING_PARENT_APPROVAL' && parentId
            ? issueApprovalToken(appEnv, {
                offer_id: offer.offer_id,
                parent_id: parentId,
                player_id: offer.player_id,
                expires_at: offer.expires_at,
              })
            : null;
        return {
          ...offer,
          tutor_display_name: tutorMap.get(offer.tutor_id) ?? offer.tutor_id,
          approval_token: approvalToken,
        };
      });

      res.json({
        ok: true,
        data: enriched,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const actor = getActorContext(req);
      if (actor.role === 'tutor') {
        throw new HttpError(
          403,
          'FORBIDDEN_OFFERS_ACCESS',
          'Tutors are not authorized to access match offers',
        );
      }

      const offer = await db.matchOffers.getById(req.params.id);
      if (!offer) {
        throw new HttpError(404, 'OFFER_NOT_FOUND', `Offer "${req.params.id}" was not found`);
      }

      await assertPlayerReadAccess(db, actor, offer.player_id, { allowAssignedTutor: false });

      const [tutor, player] = await Promise.all([
        db.tutors.getById(offer.tutor_id),
        db.players.getById(offer.player_id),
      ]);

      const approvalToken =
        offer.approval_status === 'PENDING_PARENT_APPROVAL' && player
          ? issueApprovalToken(appEnv, {
              offer_id: offer.offer_id,
              parent_id: player.parent_id,
              player_id: offer.player_id,
              expires_at: offer.expires_at,
            })
          : null;

      res.json({
        ok: true,
        data: {
          ...offer,
          tutor_display_name: tutor?.tutor_display_name ?? offer.tutor_id,
          player_first_name: player?.first_name ?? offer.player_id,
          player_grade: player?.grade ?? null,
          approval_token: approvalToken,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/approve', async (req, res, next) => {
    try {
      const parsed = decisionBodySchema.parse(req.body ?? {});
      const result = await approveTutorOffer(db, appEnv, {
        offerId: req.params.id,
        approvalToken: parsed.approval_token,
        ...(parsed.correlation_id ? { correlationId: parsed.correlation_id } : {}),
      });

      let classAssistant: ClassAssistantOutput | null = null;
      let classAssistantError: string | null = null;
      try {
        classAssistant = await runClassAssistant(db, appEnv, {
          bookingId: result.booking.booking_id,
          action: 'CONFIRMATION',
          correlationId: result.bookingConfirmedEvent.correlation_id,
        });
      } catch (err) {
        classAssistantError = err instanceof Error ? err.message : 'Class Assistant delivery failed';
      }

      res.json({
        ok: true,
        data: {
          ...result,
          class_assistant: classAssistant,
          class_assistant_error: classAssistantError,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/reject', async (req, res, next) => {
    try {
      const parsed = decisionBodySchema.parse(req.body ?? {});
      const result = await rejectTutorOffer(db, appEnv, {
        offerId: req.params.id,
        approvalToken: parsed.approval_token,
        ...(parsed.correlation_id ? { correlationId: parsed.correlation_id } : {}),
      });

      res.json({
        ok: true,
        data: result,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
