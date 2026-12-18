import { Router } from 'express';
import { z } from 'zod';
import { issueApprovalToken } from '../agents/approvalGate.js';
import { runClassAssistant } from '../agents/classAssistant.js';
import { runFootballCoach } from '../agents/footballCoach.js';
import { runProfileAgent } from '../agents/profileAgent.js';
import { runTutorMatchAgent } from '../agents/tutorMatchAgent.js';
import type { AppEnv } from '../config/env.js';
import type { GoldenBootsDb } from '../db/index.js';
import { runWithAgentLogging } from '../events/agentLogger.js';
import { createEventEnvelope } from '../events/envelope.js';
import { dispatchEventToN8n } from '../events/n8nClient.js';

const connectivityRequestSchema = z
  .object({
    player_id: z.string().trim().min(3).default('PLR-SYN-001'),
    target: z.enum(['n8n', 'local']).default('n8n'),
  })
  .strict();

const profileAgentTriggerSchema = z
  .object({
    player_id: z.string().trim().min(3),
    correlation_id: z.string().trim().min(4).optional(),
    event_id: z.string().trim().min(4).optional(),
  })
  .strict();

const tutorMatchTriggerSchema = z
  .object({
    player_id: z.string().trim().min(3),
    preferred_subject: z.string().trim().min(1).optional(),
    correlation_id: z.string().trim().min(4).optional(),
    event_id: z.string().trim().min(4).optional(),
  })
  .strict();

const classAssistantTriggerSchema = z
  .object({
    booking_id: z.string().trim().min(3),
    action: z
      .enum(['CONFIRMATION', 'RESCHEDULE', 'CANCEL', 'SEND_FEEDBACK_LINK'])
      .default('CONFIRMATION'),
    timezone: z.string().trim().min(1).default('UTC'),
    correlation_id: z.string().trim().min(4).optional(),
    event_id: z.string().trim().min(4).optional(),
  })
  .strict();

const footballCoachTriggerSchema = z
  .object({
    player_id: z.string().trim().min(3),
    week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    parent_goals: z.string().trim().max(400).optional(),
    correlation_id: z.string().trim().min(4).optional(),
    event_id: z.string().trim().min(4).optional(),
  })
  .strict();

type ConnectivityOutcome =
  | { mode: 'n8n'; n8nStatus: number; n8nBody: unknown }
  | { mode: 'local'; verified: boolean };

const FIVE_NAMED_AGENTS = [
  'Profile Agent',
  'Tutor Match Agent',
  'Class Assistant',
  'Progress Agent',
  'Football Coach',
  'Coach Agent',
  'Performance Agent',
] as const;

export function createAgentsRouter(db: GoldenBootsDb, appEnv: AppEnv): Router {
  const router = Router();

  router.get('/status', async (_req, res, next) => {
    try {
      const allLogs = await db.agentLogs.list();
      const sorted = [...allLogs].sort((a, b) => b.started_at.localeCompare(a.started_at));

      const agents = FIVE_NAMED_AGENTS.map((agentName) => {
        const latest = sorted.find((log) => log.agent_name === agentName);
        if (!latest) {
          return {
            agent_name: agentName,
            status: 'NEVER_RUN' as const,
            last_run_at: null,
            trigger_event: null,
            player_id: null,
            correlation_id: null,
            output_ref: null,
            error_summary: '',
          };
        }
        return {
          agent_name: agentName,
          status: latest.status,
          last_run_at: latest.completed_at || latest.started_at,
          trigger_event: latest.event_name,
          player_id: latest.player_id,
          correlation_id: latest.correlation_id,
          output_ref: latest.output_ref,
          error_summary: latest.error_summary,
        };
      });

      res.json({
        ok: true,
        data: {
          agents,
          total_logs: sorted.length,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/logs', async (req, res, next) => {
    try {
      const playerId = typeof req.query.playerId === 'string' ? req.query.playerId.trim() : '';
      const agentName = typeof req.query.agentName === 'string' ? req.query.agentName.trim() : '';

      let logs = playerId
        ? await db.agentLogs.listByPlayerId(playerId)
        : await db.agentLogs.list();

      if (agentName) {
        logs = logs.filter((log) => log.agent_name === agentName);
      }

      const sorted = [...logs].sort((a, b) => b.started_at.localeCompare(a.started_at));

      res.json({
        ok: true,
        data: sorted,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/profile', async (req, res, next) => {
    try {
      const parsed = profileAgentTriggerSchema.parse(req.body ?? {});
      const result = await runProfileAgent(db, appEnv, {
        playerId: parsed.player_id,
        ...(parsed.correlation_id ? { correlationId: parsed.correlation_id } : {}),
        ...(parsed.event_id ? { eventId: parsed.event_id } : {}),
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

  router.post('/tutor-match', async (req, res, next) => {
    try {
      const parsed = tutorMatchTriggerSchema.parse(req.body ?? {});
      const result = await runTutorMatchAgent(db, appEnv, {
        playerId: parsed.player_id,
        ...(parsed.preferred_subject ? { preferredSubject: parsed.preferred_subject } : {}),
        ...(parsed.correlation_id ? { correlationId: parsed.correlation_id } : {}),
        ...(parsed.event_id ? { eventId: parsed.event_id } : {}),
      });

      let approvalToken: string | null = null;
      let tutorDisplayName: string | null = null;
      if (result.offer && result.offer.approval_status === 'PENDING_PARENT_APPROVAL') {
        const [player, tutor] = await Promise.all([
          db.players.getById(result.offer.player_id),
          db.tutors.getById(result.offer.tutor_id),
        ]);
        if (player) {
          approvalToken = issueApprovalToken(appEnv, {
            offer_id: result.offer.offer_id,
            parent_id: player.parent_id,
            player_id: player.player_id,
            expires_at: result.offer.expires_at,
          });
        }
        tutorDisplayName = tutor?.tutor_display_name ?? result.offer.tutor_id;
      }

      res.json({
        ok: true,
        data: {
          ...result,
          approval_token: approvalToken,
          tutor_display_name: tutorDisplayName,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/class-assistant', async (req, res, next) => {
    try {
      const parsed = classAssistantTriggerSchema.parse(req.body ?? {});
      const result = await runClassAssistant(db, appEnv, {
        bookingId: parsed.booking_id,
        action: parsed.action,
        timezone: parsed.timezone,
        ...(parsed.correlation_id ? { correlationId: parsed.correlation_id } : {}),
        ...(parsed.event_id ? { eventId: parsed.event_id } : {}),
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

  router.post('/football-coach', async (req, res, next) => {
    try {
      const parsed = footballCoachTriggerSchema.parse(req.body ?? {});
      const result = await runFootballCoach(db, appEnv, {
        playerId: parsed.player_id,
        ...(parsed.week_start ? { weekStart: parsed.week_start } : {}),
        ...(parsed.parent_goals ? { parentGoals: parsed.parent_goals } : {}),
        ...(parsed.correlation_id ? { correlationId: parsed.correlation_id } : {}),
        ...(parsed.event_id ? { eventId: parsed.event_id } : {}),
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

  router.post('/connectivity-test', async (req, res, next) => {
    try {
      const parsed = connectivityRequestSchema.parse(req.body ?? {});
      const envelope = createEventEnvelope({
        eventName: 'CONNECTIVITY_TEST',
        playerId: parsed.player_id,
        payload: {
          synthetic: true,
          target: parsed.target,
          initiatedBy: 'golden-boots-api',
        },
      });

      const outcome = await runWithAgentLogging<ConnectivityOutcome>(
        db,
        'Connectivity Test',
        envelope,
        async () => {
          if (parsed.target === 'n8n') {
            const n8nResult = await dispatchEventToN8n(
              appEnv,
              '/webhook/golden-boots/connectivity-test',
              envelope,
            );
            return {
              result: { mode: 'n8n' as const, n8nStatus: n8nResult.status, n8nBody: n8nResult.body },
              outputRef: `n8n:${String(n8nResult.status)}`,
            };
          }

          return {
            result: { mode: 'local' as const, verified: true },
            outputRef: 'local-pipeline',
          };
        },
      );

      res.json({
        ok: true,
        data: {
          envelope,
          execution: outcome.log,
          outcome: outcome.result,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
