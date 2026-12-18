/**
 * Coach Assessment routes
 *
 * POST /api/coach-assessment/submission
 *   Called by Code.gs onAssessmentSubmit via UrlFetchApp after each form response.
 *   Accepts the full form values, persists them to in-memory store, and returns
 *   a structured acknowledgement the Apps Script logs.
 *
 * GET  /api/coach-assessment/submissions
 *   Returns all stored submissions for the dashboard.
 *
 * GET  /api/coach-assessment/players
 *   Returns the pilot player roster.
 *
 * POST /api/coach-assessment/reset
 *   Clears submissions (dev / re-test only).
 */

import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../middleware/errorHandler.js';

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

const submissionSchema = z.object({
  class_instance_id: z.string().min(1),
  class_id: z.string().min(1),
  class_date: z.string().min(1),
  coach_id: z.string().min(1),
  coach_name: z.string().min(1),
  team_id: z.string().min(1),
  player_id: z.string().min(1),
  player_name: z.string().min(1),
  attendance_status: z.enum(['Present', 'Absent', 'Late', 'Excused']),
  effort: z.string().optional(),
  discipline_focus: z.string().optional(),
  passing: z.string().optional(),
  dribbling: z.string().optional(),
  shooting: z.string().optional(),
  ball_control: z.string().optional(),
  strengths_observed: z.string().optional(),
  areas_to_improve: z.string().optional(),
  coach_comments: z.string().optional(),
  fitness_test_due: z.enum(['Yes', 'No']).optional(),
  fitness_test_name: z.string().optional(),
  fitness_result: z.string().optional(),
  sprint_test_due: z.enum(['Yes', 'No']).optional(),
  sprint_distance_m: z.string().optional(),
  sprint_time_seconds: z.string().optional(),
  submitted_at: z.string().optional(),
});

export type CoachSubmission = z.infer<typeof submissionSchema> & {
  id: string;
  received_at: string;
  technical_average: number | null;
};

// ---------------------------------------------------------------------------
// In-memory store (survives process lifetime; persists to Google Sheet when configured)
// ---------------------------------------------------------------------------

const submissions: CoachSubmission[] = [];

function calcTechAverage(s: z.infer<typeof submissionSchema>): number | null {
  const vals = [s.passing, s.dribbling, s.shooting, s.ball_control]
    .map((v) => (v ? Number(v) : NaN))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
  return vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : null;
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export const coachAssessmentRouter = Router();

/** POST /api/coach-assessment/submission  — called by Code.gs */
coachAssessmentRouter.post('/submission', (req, res, next) => {
  try {
    const parsed = submissionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_SUBMISSION',
        parsed.error.issues.map((i) => i.message).join('; '),
      );
    }
    const data = parsed.data;

    // Duplicate prevention: one per class_instance_id + player_id
    const existing = submissions.find(
      (s) => s.class_instance_id === data.class_instance_id && s.player_id === data.player_id,
    );
    if (existing) {
      res.json({
        ok: true,
        duplicate: true,
        id: existing.id,
        message: 'Duplicate submission skipped.',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const record: CoachSubmission = {
      ...data,
      id: `SUB-${randomUUID().slice(0, 8).toUpperCase()}`,
      received_at: new Date().toISOString(),
      technical_average: calcTechAverage(data),
    };
    submissions.push(record);

    res.status(201).json({
      ok: true,
      duplicate: false,
      id: record.id,
      player_id: record.player_id,
      technical_average: record.technical_average,
      timestamp: record.received_at,
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/coach-assessment/submissions — dashboard data */
coachAssessmentRouter.get('/submissions', (_req, res) => {
  res.json({ ok: true, data: submissions, total: submissions.length, timestamp: new Date().toISOString() });
});

/** GET /api/coach-assessment/players — pilot player list */
coachAssessmentRouter.get('/players', (_req, res) => {
  const players = [
    { id: 'PLAYER-001', name: 'Test Player 1' },
    { id: 'PLAYER-002', name: 'Test Player 2' },
    { id: 'PLAYER-003', name: 'Test Player 3' },
    { id: 'PLAYER-004', name: 'Test Player 4' },
    { id: 'PLAYER-005', name: 'Test Player 5' },
  ];
  res.json({ ok: true, data: players, timestamp: new Date().toISOString() });
});

/** GET /api/coach-assessment/summary — per-player summary for dashboard */
coachAssessmentRouter.get('/summary', (_req, res) => {
  const byPlayer = new Map<string, CoachSubmission[]>();
  for (const s of submissions) {
    const bucket = byPlayer.get(s.player_id) ?? [];
    bucket.push(s);
    byPlayer.set(s.player_id, bucket);
  }
  const summary = Array.from(byPlayer.entries()).flatMap(([playerId, subs]) => {
    const latest = subs[subs.length - 1];
    if (!latest) return [];
    const techVals = subs.map((s) => s.technical_average).filter((v): v is number => v !== null);
    return [{
      player_id: playerId,
      player_name: latest.player_name,
      submissions: subs.length,
      latest_attendance: latest.attendance_status,
      latest_effort: latest.effort ?? null,
      avg_technical: techVals.length
        ? Math.round((techVals.reduce((a, b) => a + b, 0) / techVals.length) * 100) / 100
        : null,
      latest_fitness: latest.fitness_result ?? null,
      latest_submission: latest.received_at,
    }];
  });
  res.json({ ok: true, data: summary, timestamp: new Date().toISOString() });
});

/** POST /api/coach-assessment/reset — dev/re-test only */
coachAssessmentRouter.post('/reset', (_req, res) => {
  submissions.length = 0;
  res.json({ ok: true, message: 'Submissions cleared.', timestamp: new Date().toISOString() });
});
