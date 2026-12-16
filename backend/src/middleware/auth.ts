import type { Request } from 'express';
import type { GoldenBootsDb } from '../db/index.js';
import { HttpError } from './errorHandler.js';

export type ActorRole = 'parent' | 'tutor' | 'admin';

export interface ActorContext {
  role: ActorRole;
  actorId: string | undefined;
}

export function getActorContext(req: Request): ActorContext {
  const rawRole = req.header('x-gb-role')?.trim().toLowerCase();
  const actorId = req.header('x-gb-actor-id')?.trim() || undefined;

  if (rawRole === 'parent' || rawRole === 'tutor' || rawRole === 'admin') {
    return { role: rawRole, actorId };
  }

  // Default prototype dashboard context when no explicit role header is passed
  return { role: 'admin', actorId };
}

export async function assertPlayerReadAccess(
  db: GoldenBootsDb,
  actor: ActorContext,
  playerId: string,
  options: { allowAssignedTutor?: boolean } = {},
): Promise<void> {
  if (actor.role === 'admin') return;

  const player = await db.players.getById(playerId);
  if (!player) {
    throw new HttpError(404, 'PLAYER_NOT_FOUND', `Player "${playerId}" was not found`);
  }

  if (actor.role === 'parent') {
    if (actor.actorId && actor.actorId !== player.parent_id) {
      throw new HttpError(
        403,
        'FORBIDDEN_PLAYER_ACCESS',
        'Parent account is not authorized to access another family player record',
      );
    }
    return;
  }

  // actor.role === 'tutor'
  if (!options.allowAssignedTutor || !actor.actorId) {
    throw new HttpError(
      403,
      'FORBIDDEN_TUTOR_ACCESS',
      'Tutors are not authorized to access this player resource',
    );
  }

  const tutorBookings = await db.bookings.listByTutorId(actor.actorId);
  const assigned = tutorBookings.some(
    (b) =>
      b.player_id === playerId &&
      (b.booking_status === 'CONFIRMED' ||
        b.booking_status === 'RESCHEDULED' ||
        b.booking_status === 'COMPLETED'),
  );

  if (!assigned) {
    throw new HttpError(
      403,
      'FORBIDDEN_TUTOR_ACCESS',
      'Tutor may only access students with a confirmed or completed assigned booking',
    );
  }
}
