import { DuplicateRecordError, type DataStoreAdapter } from './adapter.js';
import type {
  AgentLogRecord,
  BookingRecord,
  FeedbackRecord,
  FootballPlanRecord,
  MatchOfferRecord,
  ParentRecord,
  PlayerRecord,
  ProgressReportRecord,
  TutorAvailabilityRecord,
  TutorRecord,
} from './schemas.js';
import { SHEET_TABS, type SheetTabDefinition } from './sheetTabs.js';

class BaseRepository<T extends Record<string, unknown>> {
  protected readonly adapter: DataStoreAdapter;
  protected readonly def: SheetTabDefinition<T>;

  constructor(adapter: DataStoreAdapter, def: SheetTabDefinition<T>) {
    this.adapter = adapter;
    this.def = def;
  }

  public list(): Promise<T[]> {
    return this.adapter.listRows(this.def);
  }

  public async getById(id: string): Promise<T | null> {
    const rows = await this.list();
    return rows.find((row) => String(row[this.def.idColumn]) === id) ?? null;
  }

  public create(record: T): Promise<T> {
    return this.adapter.appendRow(this.def, record);
  }

  public update(id: string, record: T): Promise<T> {
    return this.adapter.updateRow(this.def, id, record);
  }
}

export class ParentsRepository extends BaseRepository<ParentRecord> {
  constructor(adapter: DataStoreAdapter) {
    super(adapter, SHEET_TABS.Parents);
  }

  public async findByEmail(email: string): Promise<ParentRecord | null> {
    const target = email.trim().toLowerCase();
    const rows = await this.list();
    return rows.find((row) => row.parent_email.trim().toLowerCase() === target) ?? null;
  }

  public override async create(record: ParentRecord): Promise<ParentRecord> {
    const existing = await this.findByEmail(record.parent_email);
    if (existing) {
      throw new DuplicateRecordError(
        `Parent with email "${record.parent_email}" already exists`,
      );
    }
    return super.create(record);
  }
}

export class PlayersRepository extends BaseRepository<PlayerRecord> {
  constructor(adapter: DataStoreAdapter) {
    super(adapter, SHEET_TABS.Players);
  }

  public async listByParentId(parentId: string): Promise<PlayerRecord[]> {
    const rows = await this.list();
    return rows.filter((row) => row.parent_id === parentId);
  }
}

export class TutorsRepository extends BaseRepository<TutorRecord> {
  constructor(adapter: DataStoreAdapter) {
    super(adapter, SHEET_TABS.Tutors);
  }

  public async listActive(): Promise<TutorRecord[]> {
    const rows = await this.list();
    return rows.filter((row) => row.active_status === 'ACTIVE');
  }
}

export class TutorAvailabilityRepository extends BaseRepository<TutorAvailabilityRecord> {
  constructor(adapter: DataStoreAdapter) {
    super(adapter, SHEET_TABS.Tutor_Availability);
  }

  public async listByTutorId(tutorId: string): Promise<TutorAvailabilityRecord[]> {
    const rows = await this.list();
    return rows.filter((row) => row.tutor_id === tutorId);
  }
}

export class MatchOffersRepository extends BaseRepository<MatchOfferRecord> {
  constructor(adapter: DataStoreAdapter) {
    super(adapter, SHEET_TABS.Match_Offers);
  }

  public async listByPlayerId(playerId: string): Promise<MatchOfferRecord[]> {
    const rows = await this.list();
    return rows.filter((row) => row.player_id === playerId);
  }
}

export class BookingsRepository extends BaseRepository<BookingRecord> {
  constructor(adapter: DataStoreAdapter) {
    super(adapter, SHEET_TABS.Bookings);
  }

  public async findByOfferId(offerId: string): Promise<BookingRecord | null> {
    const rows = await this.list();
    return rows.find((row) => row.offer_id === offerId) ?? null;
  }

  public async listByPlayerId(playerId: string): Promise<BookingRecord[]> {
    const rows = await this.list();
    return rows.filter((row) => row.player_id === playerId);
  }

  public async listByTutorId(tutorId: string): Promise<BookingRecord[]> {
    const rows = await this.list();
    return rows.filter((row) => row.tutor_id === tutorId);
  }

  public override async create(record: BookingRecord): Promise<BookingRecord> {
    const existing = await this.findByOfferId(record.offer_id);
    if (existing) {
      throw new DuplicateRecordError(
        `Booking already exists for offer "${record.offer_id}"`,
      );
    }
    return super.create(record);
  }
}

export class FeedbackRepository extends BaseRepository<FeedbackRecord> {
  constructor(adapter: DataStoreAdapter) {
    super(adapter, SHEET_TABS.Feedback);
  }

  public async findByBookingId(bookingId: string): Promise<FeedbackRecord | null> {
    const rows = await this.list();
    return rows.find((row) => row.booking_id === bookingId) ?? null;
  }

  public override async create(record: FeedbackRecord): Promise<FeedbackRecord> {
    const existing = await this.findByBookingId(record.booking_id);
    if (existing) {
      throw new DuplicateRecordError(
        `Feedback already submitted for booking "${record.booking_id}"`,
      );
    }
    return super.create(record);
  }
}

export class ProgressReportsRepository extends BaseRepository<ProgressReportRecord> {
  constructor(adapter: DataStoreAdapter) {
    super(adapter, SHEET_TABS.Progress_Reports);
  }

  public async listByPlayerId(playerId: string): Promise<ProgressReportRecord[]> {
    const rows = await this.list();
    return rows.filter((row) => row.player_id === playerId);
  }
}

export class FootballPlansRepository extends BaseRepository<FootballPlanRecord> {
  constructor(adapter: DataStoreAdapter) {
    super(adapter, SHEET_TABS.Football_Plans);
  }

  public async listByPlayerId(playerId: string): Promise<FootballPlanRecord[]> {
    const rows = await this.list();
    return rows.filter((row) => row.player_id === playerId);
  }
}

export class AgentLogsRepository extends BaseRepository<AgentLogRecord> {
  constructor(adapter: DataStoreAdapter) {
    super(adapter, SHEET_TABS.Agent_Logs);
  }

  public async listByPlayerId(playerId: string): Promise<AgentLogRecord[]> {
    const rows = await this.list();
    return rows.filter((row) => row.player_id === playerId);
  }

  public async listByCorrelationId(correlationId: string): Promise<AgentLogRecord[]> {
    const rows = await this.list();
    return rows.filter((row) => row.correlation_id === correlationId);
  }
}

export interface GoldenBootsDb {
  readonly adapter: DataStoreAdapter;
  readonly parents: ParentsRepository;
  readonly players: PlayersRepository;
  readonly tutors: TutorsRepository;
  readonly tutorAvailability: TutorAvailabilityRepository;
  readonly matchOffers: MatchOffersRepository;
  readonly bookings: BookingsRepository;
  readonly feedback: FeedbackRepository;
  readonly progressReports: ProgressReportsRepository;
  readonly footballPlans: FootballPlansRepository;
  readonly agentLogs: AgentLogsRepository;
}

export function createDb(adapter: DataStoreAdapter): GoldenBootsDb {
  return {
    adapter,
    parents: new ParentsRepository(adapter),
    players: new PlayersRepository(adapter),
    tutors: new TutorsRepository(adapter),
    tutorAvailability: new TutorAvailabilityRepository(adapter),
    matchOffers: new MatchOffersRepository(adapter),
    bookings: new BookingsRepository(adapter),
    feedback: new FeedbackRepository(adapter),
    progressReports: new ProgressReportsRepository(adapter),
    footballPlans: new FootballPlansRepository(adapter),
    agentLogs: new AgentLogsRepository(adapter),
  };
}
