import { Router } from 'express';
import type { AppEnv } from '../config/env.js';
import type { GoldenBootsDb } from '../db/index.js';
import { createAgentsRouter } from './agents.js';
import { createBookingsRouter } from './bookings.js';
import { createCoachAssessmentRouter } from './coachAssessment.js';
import { createFeedbackRouter } from './feedback.js';
import { createFootballRouter } from './football.js';
import { healthRouter } from './health.js';
import { createOffersRouter } from './offers.js';
import { createPlayersRouter } from './players.js';
import { createProgressRouter } from './progress.js';
import { createTutorsRouter } from './tutors.js';
import { createWebhooksRouter } from './webhooks.js';

export function createApiRouter(db: GoldenBootsDb, appEnv: AppEnv): Router {
  const router = Router();

  router.use('/health', healthRouter);
  router.use('/players', createPlayersRouter(db, appEnv));
  router.use('/tutors', createTutorsRouter(db));
  router.use('/offers', createOffersRouter(db, appEnv));
  router.use('/bookings', createBookingsRouter(db, appEnv));
  router.use('/feedback', createFeedbackRouter(db, appEnv));
  router.use('/progress', createProgressRouter(db));
  router.use('/football', createFootballRouter(db));
  router.use('/agents', createAgentsRouter(db, appEnv));
  router.use('/webhooks', createWebhooksRouter(db, appEnv));
  router.use('/coach-assessment', createCoachAssessmentRouter(db));

  return router;
}
