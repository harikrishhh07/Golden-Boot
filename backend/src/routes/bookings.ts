import { Router } from 'express';
import { z } from 'zod';
import { cancelBooking, rescheduleBooking } from '../agents/classAssistant.js';
import type { AppEnv } from '../config/env.js';
import { isoTimestampSchema, type GoldenBootsDb } from '../db/index.js';
import { getActorContext } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';

const rescheduleSchema = z
  .object({
    new_start_at: isoTimestampSchema,
    new_end_at: isoTimestampSchema,
    timezone: z.string().trim().min(1).default('UTC'),
  })
  .strict();

const cancelSchema = z
  .object({
    timezone: z.string().trim().min(1).default('UTC'),
  })
  .strict();

export function createBookingsRouter(db: GoldenBootsDb, appEnv: AppEnv): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const actor = getActorContext(req);
      const playerId = typeof req.query.playerId === 'string' ? req.query.playerId.trim() : '';
      const tutorId = typeof req.query.tutorId === 'string' ? req.query.tutorId.trim() : '';

      let bookings = await db.bookings.list();
      if (playerId) {
        bookings = bookings.filter((b) => b.player_id === playerId);
      }
      if (tutorId) {
        bookings = bookings.filter((b) => b.tutor_id === tutorId);
      }

      const [tutors, players] = await Promise.all([db.tutors.list(), db.players.list()]);
      const tutorMap = new Map(tutors.map((t) => [t.tutor_id, t.tutor_display_name]));
      const playerMap = new Map(
        players.map((p) => [
          p.player_id,
          { first_name: p.first_name, grade: p.grade, parent_id: p.parent_id },
        ]),
      );

      if (actor.role === 'tutor') {
        if (!actor.actorId) {
          throw new HttpError(403, 'FORBIDDEN_BOOKING_ACCESS', 'Tutor ID is required');
        }
        bookings = bookings.filter(
          (b) =>
            b.tutor_id === actor.actorId &&
            (b.booking_status === 'CONFIRMED' ||
              b.booking_status === 'RESCHEDULED' ||
              b.booking_status === 'COMPLETED'),
        );
      } else if (actor.role === 'parent' && actor.actorId) {
        bookings = bookings.filter(
          (b) => playerMap.get(b.player_id)?.parent_id === actor.actorId,
        );
      }

      const enriched = bookings.map((b) => {
        const playerInfo = playerMap.get(b.player_id);
        return {
          ...b,
          tutor_display_name: tutorMap.get(b.tutor_id) ?? b.tutor_id,
          player_first_name: playerInfo?.first_name ?? b.player_id,
          player_grade: playerInfo?.grade ?? null,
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

  router.post('/:id/reschedule', async (req, res, next) => {
    try {
      const parsed = rescheduleSchema.parse(req.body ?? {});
      const result = await rescheduleBooking(db, appEnv, {
        bookingId: req.params.id,
        newStartAt: parsed.new_start_at,
        newEndAt: parsed.new_end_at,
        timezone: parsed.timezone,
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

  router.post('/:id/cancel', async (req, res, next) => {
    try {
      const parsed = cancelSchema.parse(req.body ?? {});
      const result = await cancelBooking(db, appEnv, {
        bookingId: req.params.id,
        timezone: parsed.timezone,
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
