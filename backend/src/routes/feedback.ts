import { Router } from 'express';
import {
  runProgressAgent,
  submitBookingFeedback,
} from '../agents/progressAgent.js';
import type { AppEnv } from '../config/env.js';
import type { GoldenBootsDb } from '../db/index.js';

export function createFeedbackRouter(db: GoldenBootsDb, appEnv: AppEnv): Router {
  const router = Router();

  router.post('/', async (req, res, next) => {
    try {
      const { feedback, booking } = await submitBookingFeedback(db, req.body);
      const progressResult = await runProgressAgent(db, appEnv, {
        feedbackId: feedback.feedback_id,
      });

      res.status(201).json({
        ok: true,
        data: {
          feedback,
          booking,
          progress_agent: progressResult,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
