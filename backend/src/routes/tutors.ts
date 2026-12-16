import { Router } from 'express';
import type { GoldenBootsDb } from '../db/index.js';
import { getActorContext } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';

export function createTutorsRouter(db: GoldenBootsDb): Router {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const tutors = await db.tutors.listActive();
      const safeTutors = tutors.map((t) => ({
        tutor_id: t.tutor_id,
        tutor_display_name: t.tutor_display_name,
        subjects: t.subjects,
        grades_supported: t.grades_supported,
        active_status: t.active_status,
      }));

      res.json({
        ok: true,
        data: safeTutors,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:tutorId/dashboard', async (req, res, next) => {
    try {
      const tutorId = req.params.tutorId;
      const actor = getActorContext(req);

      if (actor.role === 'parent') {
        throw new HttpError(
          403,
          'FORBIDDEN_TUTOR_DASHBOARD',
          'Parents cannot access tutor-scoped dashboards',
        );
      }

      if (actor.role === 'tutor' && actor.actorId && actor.actorId !== tutorId) {
        throw new HttpError(
          403,
          'FORBIDDEN_TUTOR_DASHBOARD',
          'Tutor cannot access another tutor dashboard',
        );
      }

      const tutor = await db.tutors.getById(tutorId);
      if (!tutor) {
        throw new HttpError(404, 'TUTOR_NOT_FOUND', `Tutor "${tutorId}" was not found`);
      }

      const [tutorBookings, players, offers, allReports] = await Promise.all([
        db.bookings.listByTutorId(tutorId),
        db.players.list(),
        db.matchOffers.list(),
        db.progressReports.list(),
      ]);

      // Strictly only CONFIRMED, RESCHEDULED, or COMPLETED bookings (never pending/unapproved)
      const authorizedBookings = tutorBookings.filter(
        (b) =>
          b.booking_status === 'CONFIRMED' ||
          b.booking_status === 'RESCHEDULED' ||
          b.booking_status === 'COMPLETED',
      );

      const playerMap = new Map(players.map((p) => [p.player_id, p]));
      const offerMap = new Map(offers.map((o) => [o.offer_id, o]));
      const assignedPlayerIds = new Set(authorizedBookings.map((b) => b.player_id));

      const assignments = authorizedBookings.map((b) => {
        const player = playerMap.get(b.player_id);
        const offer = offerMap.get(b.offer_id);
        return {
          booking_id: b.booking_id,
          player_id: b.player_id,
          player_first_name: player?.first_name ?? b.player_id,
          player_grade: player?.grade ?? null,
          subject: offer?.subject ?? 'Academic Tutoring',
          start_at: b.start_at,
          end_at: b.end_at,
          booking_status: b.booking_status,
          communication_scope: 'Parent-mediated email only (parent copied)',
        };
      });

      const authorizedReports = allReports
        .filter((r) => assignedPlayerIds.has(r.player_id))
        .sort((a, b) => b.generated_at.localeCompare(a.generated_at));

      res.json({
        ok: true,
        data: {
          tutor: {
            tutor_id: tutor.tutor_id,
            tutor_display_name: tutor.tutor_display_name,
            subjects: tutor.subjects,
            grades_supported: tutor.grades_supported,
            active_status: tutor.active_status,
          },
          assignments,
          authorized_reports: authorizedReports,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
