import { Test, TestingModule } from '@nestjs/testing';
import { ScheduleService } from './schedule.service';
import { DatabaseService } from '../database/database.service';

const TOURNAMENT_ID = 7;
const USA_PLAYER = 11n;
const USSR_PLAYER = 22n;

const scheduleRow = (overrides: any = {}) => ({
  id: 100,
  game_code: 'R1',
  due_date: new Date('2026-04-01T00:00:00Z'),
  game_results_id: null,
  random_sides: false,
  best_of: null,
  tournaments_id: TOURNAMENT_ID,
  usa_player_id: USA_PLAYER,
  ussr_player_id: USSR_PLAYER,
  tournaments: { id: TOURNAMENT_ID, tournament_name: 'Season 16' },
  users_schedule_usa_player_idTousers: {
    id: USA_PLAYER,
    first_name: 'Ada',
    last_name: 'Lovelace',
    countries: { tld_code: 'GB' },
  },
  users_schedule_ussr_player_idTousers: {
    id: USSR_PLAYER,
    first_name: 'Alan',
    last_name: 'Turing',
    countries: { tld_code: 'US' },
  },
  game_results: null,
  ...overrides,
});

const databaseDouble = () => ({
  schedule: {
    findMany: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn().mockResolvedValue(null),
    findUnique: jest.fn().mockResolvedValue(null),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn().mockResolvedValue({}),
    createMany: jest.fn().mockResolvedValue({ count: 0 }),
    update: jest.fn().mockResolvedValue({}),
    updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    delete: jest.fn().mockResolvedValue({}),
    deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
  },
  tournaments: {
    findMany: jest.fn().mockResolvedValue([]),
  },
  tournament_registration: {
    findMany: jest.fn().mockResolvedValue([]),
  },
  ratings_history: {
    findFirst: jest.fn().mockResolvedValue(null),
  },
  standing_players: {
    updateMany: jest.fn().mockResolvedValue({ count: 0 }),
  },
});

// ── getSchedules ────────────────────────────────────────────────────

describe('ScheduleService.getSchedules', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('returns an empty result when no schedules match', async () => {
    db.schedule.count.mockResolvedValue(0);
    db.schedule.findMany.mockResolvedValue([]);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      page: 1,
      pageSize: 20,
    });

    expect(result.results).toEqual([]);
    expect(result.totalRows).toBe(0);
    expect(result.totalPages).toBe(0);
  });

  it('maps schedule rows to DTOs with player names and country codes', async () => {
    db.schedule.count.mockResolvedValue(1);
    db.schedule.findMany.mockResolvedValue([scheduleRow()]);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      page: 1,
      pageSize: 20,
    });

    expect(result.results).toHaveLength(1);
    expect(result.results[0].nameUsa).toBe('Ada Lovelace');
    expect(result.results[0].nameUssr).toBe('Alan Turing');
    expect(result.results[0].countryUsa).toBe('GB');
    expect(result.results[0].countryUssr).toBe('US');
    expect(result.results[0].idUsa).toBe(String(USA_PLAYER));
    expect(result.results[0].idUssr).toBe(String(USSR_PLAYER));
    expect(result.results[0].tournamentName).toBe('Season 16');
    expect(result.results[0].tournamentId).toBe(String(TOURNAMENT_ID));
  });

  it('serializes BigInt ids to strings', async () => {
    db.schedule.count.mockResolvedValue(1);
    db.schedule.findMany.mockResolvedValue([scheduleRow({ id: 42, game_results_id: 99n })]);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      page: 1,
      pageSize: 20,
    });

    expect(result.results[0].id).toBe('42');
    expect(result.results[0].gameResultsId).toBe('99');
  });

  it('computes totalPages from totalRows and pageSize', async () => {
    db.schedule.count.mockResolvedValue(50);
    db.schedule.findMany.mockResolvedValue([]);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      page: 1,
      pageSize: 20,
    });

    expect(result.totalRows).toBe(50);
    expect(result.totalPages).toBe(3);
    expect(result.currentPage).toBe(1);
  });

  it('applies skip and take for normal pagination', async () => {
    db.schedule.count.mockResolvedValue(0);
    db.schedule.findMany.mockResolvedValue([]);

    await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      page: 3,
      pageSize: 10,
    });

    expect(db.schedule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 20, take: 10 }),
    );
  });

  it('defaults pageSize to 20 when falsy', async () => {
    db.schedule.count.mockResolvedValue(0);
    db.schedule.findMany.mockResolvedValue([]);

    await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      page: 1,
      pageSize: 0,
    });

    expect(db.schedule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 20 }),
    );
  });

  it('adds a user filter when userId is provided', async () => {
    db.schedule.count.mockResolvedValue(0);
    db.schedule.findMany.mockResolvedValue([]);

    await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      userId: 11,
      page: 1,
      pageSize: 20,
    });

    const where = db.schedule.findMany.mock.calls[0][0].where;
    const andClauses = where.AND;
    expect(andClauses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          OR: [{ usa_player_id: 11 }, { ussr_player_id: 11 }],
        }),
      ]),
    );
  });

  it('omits the user filter when userId is not provided (fullSchedule)', async () => {
    db.schedule.count.mockResolvedValue(0);
    db.schedule.findMany.mockResolvedValue([]);

    await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      page: 1,
      pageSize: 20,
    });

    const where = db.schedule.findMany.mock.calls[0][0].where;
    const andClauses = where.AND;
    expect(andClauses).toHaveLength(1);
  });

  it('adds a missingGames filter when missingGames is true', async () => {
    db.schedule.count.mockResolvedValue(0);
    db.schedule.findMany.mockResolvedValue([]);

    await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      missingGames: true,
      page: 1,
      pageSize: 20,
    });

    const where = db.schedule.findMany.mock.calls[0][0].where;
    const andClauses = where.AND;
    expect(andClauses).toEqual(
      expect.arrayContaining([{ game_results_id: null }]),
    );
  });

  it('sorts unplayed before played in fullSchedule mode', async () => {
    const played = scheduleRow({
      id: 1,
      game_results_id: 50n,
      due_date: new Date('2026-03-01'),
      game_results: { game_date: new Date('2026-02-15'), game_winner: '1' },
    });
    const unplayed = scheduleRow({
      id: 2,
      game_results_id: null,
      due_date: new Date('2026-04-01'),
      game_results: null,
    });

    db.schedule.count.mockResolvedValue(2);
    db.schedule.findMany.mockResolvedValue([played, unplayed]);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      fullSchedule: true,
      page: 1,
      pageSize: 20,
    });

    expect(result.results[0].id).toBe('2');
    expect(result.results[1].id).toBe('1');
  });

  it('sorts unplayed games by due_date ascending in fullSchedule mode', async () => {
    const later = scheduleRow({ id: 1, game_results_id: null, due_date: new Date('2026-05-01') });
    const earlier = scheduleRow({ id: 2, game_results_id: null, due_date: new Date('2026-04-01') });

    db.schedule.count.mockResolvedValue(2);
    db.schedule.findMany.mockResolvedValue([later, earlier]);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      fullSchedule: true,
      page: 1,
      pageSize: 20,
    });

    expect(result.results[0].id).toBe('2');
    expect(result.results[1].id).toBe('1');
  });

  it('sorts played games by game_date ascending in fullSchedule mode', async () => {
    const later = scheduleRow({
      id: 1,
      game_results_id: 50n,
      game_results: { game_date: new Date('2026-03-15'), game_winner: '1' },
    });
    const earlier = scheduleRow({
      id: 2,
      game_results_id: 51n,
      game_results: { game_date: new Date('2026-02-15'), game_winner: '2' },
    });

    db.schedule.count.mockResolvedValue(2);
    db.schedule.findMany.mockResolvedValue([later, earlier]);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      fullSchedule: true,
      page: 1,
      pageSize: 20,
    });

    expect(result.results[0].id).toBe('2');
    expect(result.results[1].id).toBe('1');
  });

  it('applies pagination after sorting in fullSchedule mode', async () => {
    const rows = Array.from({ length: 5 }, (_, i) =>
      scheduleRow({ id: i + 1, game_results_id: null, due_date: new Date(`2026-04-0${i + 1}`) }),
    );

    db.schedule.count.mockResolvedValue(5);
    db.schedule.findMany.mockResolvedValue(rows);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      fullSchedule: true,
      page: 1,
      pageSize: 2,
    });

    expect(result.results).toHaveLength(2);
    expect(result.results[0].id).toBe('1');
    expect(result.results[1].id).toBe('2');
  });

  it('does not use skip/take in fullSchedule mode (sorts in memory)', async () => {
    db.schedule.count.mockResolvedValue(0);
    db.schedule.findMany.mockResolvedValue([]);

    await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      fullSchedule: true,
      page: 2,
      pageSize: 10,
    });

    const call = db.schedule.findMany.mock.calls[0][0];
    expect(call.skip).toBeUndefined();
    expect(call.take).toBeUndefined();
  });

  it('includes randomSides and bestOf in the DTO', async () => {
    db.schedule.count.mockResolvedValue(1);
    db.schedule.findMany.mockResolvedValue([scheduleRow({ random_sides: true, best_of: 3 })]);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      page: 1,
      pageSize: 20,
    });

    expect(result.results[0].randomSides).toBe(true);
    expect(result.results[0].bestOf).toBe(3);
  });

  it('handles null game_results gracefully', async () => {
    db.schedule.count.mockResolvedValue(1);
    db.schedule.findMany.mockResolvedValue([scheduleRow({ game_results: null })]);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      page: 1,
      pageSize: 20,
    });

    expect(result.results[0].gameWinner).toBeNull();
    expect(result.results[0].gameDate).toBeNull();
  });
});

// ── getTournamentIdsWithSchedulesForUser ────────────────────────────

describe('ScheduleService.getTournamentIdsWithSchedulesForUser', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('returns an empty set when the user has no unplayed schedules', async () => {
    db.schedule.findMany.mockResolvedValue([]);

    const result = await service.getTournamentIdsWithSchedulesForUser(11);

    expect(result.size).toBe(0);
  });

  it('returns distinct tournament ids where the user has unplayed games', async () => {
    db.schedule.findMany.mockResolvedValue([
      { tournaments_id: 7 },
      { tournaments_id: 7 },
      { tournaments_id: 8 },
    ]);
    db.tournaments.findMany.mockResolvedValue([]);

    const result = await service.getTournamentIdsWithSchedulesForUser(11);

    expect(result.has(7)).toBe(true);
    expect(result.has(8)).toBe(true);
    expect(result.size).toBe(2);
  });

  it('includes parent tournaments for child tournaments', async () => {
    db.schedule.findMany.mockResolvedValue([{ tournaments_id: 100 }]);
    db.tournaments.findMany.mockResolvedValue([{ id: 100, parent_id: 50 }]);

    const result = await service.getTournamentIdsWithSchedulesForUser(11);

    expect(result.has(100)).toBe(true);
    expect(result.has(50)).toBe(true);
  });

  it('does not duplicate when parent is already in the set', async () => {
    db.schedule.findMany.mockResolvedValue([
      { tournaments_id: 50 },
      { tournaments_id: 100 },
    ]);
    db.tournaments.findMany.mockResolvedValue([{ id: 100, parent_id: 50 }]);

    const result = await service.getTournamentIdsWithSchedulesForUser(11);

    expect(result.size).toBe(2);
  });

  it('skips tournaments without a parent_id', async () => {
    db.schedule.findMany.mockResolvedValue([{ tournaments_id: 7 }]);
    db.tournaments.findMany.mockResolvedValue([{ id: 7, parent_id: null }]);

    const result = await service.getTournamentIdsWithSchedulesForUser(11);

    expect(result.size).toBe(1);
    expect(result.has(7)).toBe(true);
  });
});

// ── deleteSchedule ──────────────────────────────────────────────────

describe('ScheduleService.deleteSchedule', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('throws when the schedule does not exist', async () => {
    db.schedule.findUnique.mockResolvedValue(null);

    await expect(service.deleteSchedule(999)).rejects.toThrow('not found');
    expect(db.schedule.delete).not.toHaveBeenCalled();
  });

  it('deletes the schedule when it exists', async () => {
    db.schedule.findUnique.mockResolvedValue(scheduleRow());

    const result = await service.deleteSchedule(100);

    expect(result.success).toBe(true);
    expect(db.schedule.delete).toHaveBeenCalledWith({ where: { id: 100 } });
  });
});

// ── getUpcomingSchedules ────────────────────────────────────────────

describe('ScheduleService.getUpcomingSchedules', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();
    jest.spyOn(console, 'log').mockImplementation(() => undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('maps upcoming schedules with player names, emails, and timezones', async () => {
    db.schedule.findMany.mockResolvedValue([
      {
        id: 1,
        game_code: 'R1',
        due_date: new Date('2026-04-01'),
        users_schedule_usa_player_idTousers: {
          id: 11n,
          first_name: 'Ada',
          last_name: 'Lovelace',
          email: 'ada@example.com',
          playdek_name: 'ada_pdk',
          cities: { timeZoneId: 'Europe/London' },
        },
        users_schedule_ussr_player_idTousers: {
          id: 22n,
          first_name: 'Alan',
          last_name: 'Turing',
          email: 'alan@example.com',
          playdek_name: 'alan_pdk',
          cities: { timeZoneId: 'America/New_York' },
        },
      },
    ]);

    const result = await service.getUpcomingSchedules(TOURNAMENT_ID, 30, false);

    expect(result).toHaveLength(1);
    expect(result[0].nameUsa).toBe('Ada Lovelace');
    expect(result[0].nameUssr).toBe('Alan Turing');
    expect(result[0].emailUsa).toBe('ada@example.com');
    expect(result[0].emailUssr).toBe('alan@example.com');
    expect(result[0].playdekUsa).toBe('ada_pdk');
    expect(result[0].playdekUssr).toBe('alan_pdk');
    expect(result[0].timezoneUsa).toBe('Europe/London');
    expect(result[0].timezoneUssr).toBe('America/New_York');
    expect(result[0].gameCode).toBe('R1');
  });

  it('uses only upper bound when includePast is true', async () => {
    db.schedule.findMany.mockResolvedValue([]);

    await service.getUpcomingSchedules(TOURNAMENT_ID, 30, true);

    const where = db.schedule.findMany.mock.calls[0][0].where;
    expect(where.due_date).toEqual(expect.objectContaining({ lte: expect.any(Date) }));
    expect(where.due_date.gte).toBeUndefined();
  });

  it('applies both lower and upper bound when includePast is false', async () => {
    db.schedule.findMany.mockResolvedValue([]);

    await service.getUpcomingSchedules(TOURNAMENT_ID, 30, false);

    const where = db.schedule.findMany.mock.calls[0][0].where;
    expect(where.due_date.gte).toBeInstanceOf(Date);
    expect(where.due_date.lte).toBeInstanceOf(Date);
  });

  it('handles missing player data gracefully', async () => {
    db.schedule.findMany.mockResolvedValue([
      {
        id: 1,
        game_code: 'R1',
        due_date: new Date('2026-04-01'),
        users_schedule_usa_player_idTousers: null,
        users_schedule_ussr_player_idTousers: null,
      },
    ]);

    const result = await service.getUpcomingSchedules(TOURNAMENT_ID, 30, true);

    expect(result[0].nameUsa).toBe('');
    expect(result[0].nameUssr).toBe('');
    expect(result[0].emailUsa).toBe('');
    expect(result[0].idUsa).toBe('');
  });
});

// ── getForfeitedPlayers ─────────────────────────────────────────────

describe('ScheduleService.getForfeitedPlayers', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('returns forfeited players for a specific tournament', async () => {
    db.tournament_registration.findMany.mockResolvedValue([
      {
        users: { id: 11n, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
        tournaments: { tournament_name: 'Season 16' },
      },
    ]);

    const result = await service.getForfeitedPlayers(TOURNAMENT_ID);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      id: '11',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    });
  });

  it('aggregates forfeited players across tournaments when no tournamentId is given', async () => {
    db.tournament_registration.findMany.mockResolvedValue([
      {
        users: { id: 11n, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
        tournaments: { tournament_name: 'Season 15' },
      },
      {
        users: { id: 11n, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
        tournaments: { tournament_name: 'Season 16' },
      },
    ]);

    const result: any[] = await service.getForfeitedPlayers();

    expect(result).toHaveLength(1);
    expect(result[0].totalForfeits).toBe(2);
    expect(result[0].tournamentNames).toBe('Season 15, Season 16');
  });

  it('filters out registrations with no user data', async () => {
    db.tournament_registration.findMany.mockResolvedValue([
      { users: null, tournaments: { tournament_name: 'Season 16' } },
      {
        users: { id: 11n, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
        tournaments: { tournament_name: 'Season 16' },
      },
    ]);

    const result = await service.getForfeitedPlayers(TOURNAMENT_ID);

    expect(result).toHaveLength(1);
  });
});

// ── replaceSchedulePlayers ──────────────────────────────────────────

describe('ScheduleService.replaceSchedulePlayers', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('replaces the player in USA, USSR, and standings', async () => {
    db.schedule.updateMany.mockResolvedValue({ count: 2 });
    db.standing_players.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.replaceSchedulePlayers('11', '99', TOURNAMENT_ID);

    expect(db.schedule.updateMany).toHaveBeenCalledTimes(2);

    const usaCall = db.schedule.updateMany.mock.calls[0][0];
    expect(usaCall.data.usa_player_id).toBe(99n);
    expect(usaCall.where.OR).toEqual([{ usa_player_id: 11n }]);
    expect(usaCall.where.tournaments_id).toBe(TOURNAMENT_ID);
    expect(usaCall.where.game_results_id).toBeNull();

    const ussrCall = db.schedule.updateMany.mock.calls[1][0];
    expect(ussrCall.data.ussr_player_id).toBe(99n);
    expect(ussrCall.where.ussr_player_id).toBe(11n);

    expect(db.standing_players.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { user_id: 99n },
        where: expect.objectContaining({ user_id: 11n }),
      }),
    );

    expect(result).toHaveProperty('updatedUSA');
    expect(result).toHaveProperty('updatedUSSR');
    expect(result).toHaveProperty('updatedStandings');
  });
});

// ── deleteSchedulePlayer ────────────────────────────────────────────

describe('ScheduleService.deleteSchedulePlayer', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('nulls out the player from both USA and USSR slots', async () => {
    db.schedule.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deleteSchedulePlayer(11, TOURNAMENT_ID);

    expect(db.schedule.updateMany).toHaveBeenCalledTimes(2);

    const usaCall = db.schedule.updateMany.mock.calls[0][0];
    expect(usaCall.data.usa_player_id).toBeNull();
    expect(usaCall.where.tournaments_id).toBe(TOURNAMENT_ID);
    expect(usaCall.where.usa_player_id).toBe(11);

    const ussrCall = db.schedule.updateMany.mock.calls[1][0];
    expect(ussrCall.data.ussr_player_id).toBeNull();
    expect(ussrCall.where.ussr_player_id).toBe(11);

    expect(result).toHaveProperty('updatedUSA');
    expect(result).toHaveProperty('updatedUSSR');
  });
});

// ── addSchedulePlayers ──────────────────────────────────────────────

describe('ScheduleService.addSchedulePlayers', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('creates a schedule entry with BigInt player ids', async () => {
    const dueDate = new Date('2026-04-01');
    db.schedule.create.mockResolvedValue({
      id: 100,
      tournaments_id: TOURNAMENT_ID,
      game_code: 'R1',
      usa_player_id: 11n,
      ussr_player_id: 22n,
      due_date: dueDate,
      random_sides: false,
      best_of: null,
    });

    const result = await service.addSchedulePlayers('11', '22', TOURNAMENT_ID, dueDate, 'R1', null, false);

    expect(db.schedule.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        usa_player_id: 11n,
        ussr_player_id: 22n,
        tournaments_id: TOURNAMENT_ID,
        game_code: 'R1',
      }),
    });
    expect(result.usa_player_id).toBe('11');
    expect(result.ussr_player_id).toBe('22');
  });

  it('passes best_of as a Number', async () => {
    db.schedule.create.mockResolvedValue({
      id: 100,
      usa_player_id: 11n,
      ussr_player_id: 22n,
    });

    await service.addSchedulePlayers('11', '22', TOURNAMENT_ID, new Date(), 'R1', 3);

    expect(db.schedule.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ best_of: 3 }),
    });
  });
});

// ── updateSchedulePlayers ───────────────────────────────────────────

describe('ScheduleService.updateSchedulePlayers', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('updates the schedule and serializes BigInt ids', async () => {
    db.schedule.update.mockResolvedValue({
      id: 100,
      tournaments_id: TOURNAMENT_ID,
      game_code: 'R1',
      usa_player_id: 99n,
      ussr_player_id: 88n,
      due_date: new Date(),
    });

    const result = await service.updateSchedulePlayers(100, '99', '88', TOURNAMENT_ID, new Date(), 'R1');

    expect(db.schedule.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 100 } }),
    );
    expect(result.usa_player_id).toBe('99');
    expect(result.ussr_player_id).toBe('88');
  });
});

// ── updateSchedule ──────────────────────────────────────────────────

describe('ScheduleService.updateSchedule', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('updates only the due_date when no gameResultId is provided', async () => {
    const dueDate = new Date('2026-05-01');
    db.schedule.update.mockResolvedValue({
      id: 100,
      usa_player_id: 11n,
      ussr_player_id: 22n,
    });

    await service.updateSchedule({ scheduleId: 100, dueDate });

    expect(db.schedule.update).toHaveBeenCalledWith({
      data: { due_date: dueDate },
      where: { id: 100 },
    });
  });

  it('updates only the game_results_id when no dueDate is provided', async () => {
    db.schedule.update.mockResolvedValue({
      id: 100,
      usa_player_id: 11n,
      ussr_player_id: 22n,
    });

    await service.updateSchedule({ scheduleId: 100, gameResultId: 50 });

    expect(db.schedule.update).toHaveBeenCalledWith({
      data: { game_results_id: 50 },
      where: { id: 100 },
    });
  });

  it('updates both fields when both are provided', async () => {
    const dueDate = new Date('2026-05-01');
    db.schedule.update.mockResolvedValue({
      id: 100,
      usa_player_id: 11n,
      ussr_player_id: 22n,
    });

    await service.updateSchedule({ scheduleId: 100, dueDate, gameResultId: 50 });

    const data = db.schedule.update.mock.calls[0][0].data;
    expect(data.due_date).toEqual(dueDate);
    expect(data.game_results_id).toBe(50);
  });
});

// ── validateScheduleIntegrity ───────────────────────────────────────

describe('ScheduleService.validateScheduleIntegrity', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('returns null when no matching schedule exists', async () => {
    db.schedule.findFirst.mockResolvedValue(null);

    const result = await service.validateScheduleIntegrity({
      usaPlayerId: 11,
      id: 100,
      ussrPlayerId: 22,
      gameCode: 'R1',
      tournamentId: TOURNAMENT_ID,
    });

    expect(result).toBeNull();
  });

  it('returns the schedule when all fields match', async () => {
    db.schedule.findFirst.mockResolvedValue({ game_results_id: null, id: 100 });

    const result = await service.validateScheduleIntegrity({
      usaPlayerId: 11,
      id: 100,
      ussrPlayerId: 22,
      gameCode: 'R1',
      tournamentId: TOURNAMENT_ID,
    });

    expect(result).toEqual({ game_results_id: null, id: 100 });
  });

  it('queries by the composite key', async () => {
    db.schedule.findFirst.mockResolvedValue(null);

    await service.validateScheduleIntegrity({
      usaPlayerId: 11,
      id: 100,
      ussrPlayerId: 22,
      gameCode: 'R1',
      tournamentId: TOURNAMENT_ID,
    });

    expect(db.schedule.findFirst).toHaveBeenCalledWith({
      select: { game_results_id: true, id: true },
      where: {
        id: 100,
        usa_player_id: 11n,
        ussr_player_id: 22n,
        game_code: 'R1',
        tournaments_id: TOURNAMENT_ID,
      },
    });
  });
});

// ── uploadCsvSchedule ───────────────────────────────────────────────

describe('ScheduleService.uploadCsvSchedule', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('bulk creates schedules from CSV rows', async () => {
    db.schedule.createMany.mockResolvedValue({ count: 2 });

    const result = await service.uploadCsvSchedule({
      tournament: String(TOURNAMENT_ID),
      file: [
        { due_date: '2026-04-01', game_code: 'R1', usa_player_id: '11', ussr_player_id: '22', random: 1 },
        { due_date: '2026-04-02', game_code: 'R2', usa_player_id: '33', ussr_player_id: '44' },
      ],
    });

    expect(db.schedule.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          tournaments_id: TOURNAMENT_ID,
          game_code: 'R1',
          usa_player_id: 11n,
          ussr_player_id: 22n,
          random_sides: true,
        }),
        expect.objectContaining({
          game_code: 'R2',
          random_sides: false,
        }),
      ]),
    });
    expect(result.created).toBe(2);
    expect(result.errors).toEqual([]);
  });
});

// ── generateCode ────────────────────────────────────────────────────

describe('ScheduleService.generateCode', () => {
  let service: ScheduleService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: databaseDouble() },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('generates a code of the default length', () => {
    const code = service.generateCode();

    expect(code).toHaveLength(4);
    expect(code).toMatch(/^[A-Z0-9]+$/);
  });

  it('generates a code of the specified length', () => {
    const code = service.generateCode(8);

    expect(code).toHaveLength(8);
  });

  it('generates uppercase alphanumeric characters only', () => {
    for (let i = 0; i < 50; i++) {
      const code = service.generateCode(10);
      expect(code).toMatch(/^[A-Z0-9]{10}$/);
    }
  });
});

// ── getOverdueSchedules ─────────────────────────────────────────────

describe('ScheduleService.getOverdueSchedules', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('returns overdue unplayed schedules with player info', async () => {
    db.schedule.findMany.mockResolvedValue([
      {
        id: 1,
        game_code: 'R1',
        due_date: new Date('2026-01-15'),
        users_schedule_usa_player_idTousers: {
          id: 11n,
          first_name: 'Ada',
          last_name: 'Lovelace',
          email: 'ada@example.com',
        },
        users_schedule_ussr_player_idTousers: {
          id: 22n,
          first_name: 'Alan',
          last_name: 'Turing',
          email: 'alan@example.com',
        },
      },
    ]);

    const result = await service.getOverdueSchedules(TOURNAMENT_ID);

    expect(result).toHaveLength(1);
    expect(result[0].gameCode).toBe('R1');
    expect(result[0].usaPlayer.name).toBe('Ada Lovelace');
    expect(result[0].usaPlayer.email).toBe('ada@example.com');
    expect(result[0].ussrPlayer.name).toBe('Alan Turing');
    expect(result[0].ussrPlayer.id).toBe('22');
  });

  it('returns null players when player data is missing', async () => {
    db.schedule.findMany.mockResolvedValue([
      {
        id: 1,
        game_code: 'R1',
        due_date: new Date('2026-01-15'),
        users_schedule_usa_player_idTousers: null,
        users_schedule_ussr_player_idTousers: null,
      },
    ]);

    const result = await service.getOverdueSchedules(TOURNAMENT_ID);

    expect(result[0].usaPlayer).toBeNull();
    expect(result[0].ussrPlayer).toBeNull();
  });

  it('queries for unplayed schedules past due date', async () => {
    db.schedule.findMany.mockResolvedValue([]);

    await service.getOverdueSchedules(TOURNAMENT_ID);

    const where = db.schedule.findMany.mock.calls[0][0].where;
    expect(where.tournaments_id).toBe(TOURNAMENT_ID);
    expect(where.game_results_id).toBeNull();
    expect(where.due_date.lt).toBeInstanceOf(Date);
  });
});

// ── getReminderEligibleSchedules ────────────────────────────────────

describe('ScheduleService.getReminderEligibleSchedules', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('returns schedules eligible for reminders with full player data', async () => {
    db.schedule.findMany.mockResolvedValue([
      {
        id: 1,
        game_code: 'R1',
        due_date: new Date('2026-04-01'),
        usa_player_id: 11n,
        ussr_player_id: 22n,
        users_schedule_usa_player_idTousers: {
          id: 11n,
          first_name: 'Ada',
          last_name: 'Lovelace',
          email: 'ada@example.com',
          playdek_name: 'ada_pdk',
          cities: { timeZoneId: 'Europe/London' },
        },
        users_schedule_ussr_player_idTousers: {
          id: 22n,
          first_name: 'Alan',
          last_name: 'Turing',
          email: 'alan@example.com',
          playdek_name: 'alan_pdk',
          cities: { timeZoneId: 'America/New_York' },
        },
      },
    ]);

    const range = { gte: new Date('2026-04-01'), lte: new Date('2026-04-07') };
    const result = await service.getReminderEligibleSchedules(TOURNAMENT_ID, 'is_due', range);

    expect(result).toHaveLength(1);
    expect(result[0].scheduleId).toBe(1);
    expect(result[0].gameCode).toBe('R1');
    expect(result[0].usaPlayer.name).toBe('Ada Lovelace');
    expect(result[0].usaPlayer.playdekName).toBe('ada_pdk');
    expect(result[0].usaPlayer.timezone).toBe('Europe/London');
    expect(result[0].ussrPlayer.email).toBe('alan@example.com');
  });

  it('queries with the email_log exclusion filter', async () => {
    db.schedule.findMany.mockResolvedValue([]);

    const range = { gte: new Date(), lte: new Date() };
    await service.getReminderEligibleSchedules(TOURNAMENT_ID, 'is_due', range);

    const where = db.schedule.findMany.mock.calls[0][0].where;
    expect(where.email_log).toEqual({
      none: { email_type: 'is_due', success: true },
    });
  });

  it('filters out schedules with null players', async () => {
    db.schedule.findMany.mockResolvedValue([]);

    const range = { gte: new Date(), lte: new Date() };
    await service.getReminderEligibleSchedules(TOURNAMENT_ID, 'is_due', range);

    const where = db.schedule.findMany.mock.calls[0][0].where;
    expect(where.usa_player_id).toEqual({ not: null });
    expect(where.ussr_player_id).toEqual({ not: null });
  });
});

// ── filterTournamentsBySchedule ─────────────────────────────────────

describe('ScheduleService.filterTournamentsBySchedule', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('returns empty array when no tournaments are provided', async () => {
    const result = await service.filterTournamentsBySchedule([], 11);

    expect(result).toEqual([]);
  });

  it('keeps only tournaments that have unplayed schedules for the user', async () => {
    db.schedule.findMany.mockResolvedValue([
      { tournaments_id: 7 },
    ]);

    const tournaments = [
      { id: '7', tournament_name: 'Season 16' } as any,
      { id: '8', tournament_name: 'Season 17' } as any,
    ];

    const result = await service.filterTournamentsBySchedule(tournaments, 11);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('7');
  });

  it('returns no tournaments when none have schedules', async () => {
    db.schedule.findMany.mockResolvedValue([]);

    const tournaments = [
      { id: '7', tournament_name: 'Season 16' } as any,
    ];

    const result = await service.filterTournamentsBySchedule(tournaments, 11);

    expect(result).toHaveLength(0);
  });
});

// ── findFullNameById ────────────────────────────────────────────────

describe('ScheduleService.findFullNameById', () => {
  let service: ScheduleService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: databaseDouble() },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('returns the full name when the player is found', () => {
    const players = [
      { users: { id: 11n, first_name: 'Ada', last_name: 'Lovelace' } },
      { users: { id: 22n, first_name: 'Alan', last_name: 'Turing' } },
    ];

    expect(service.findFullNameById(11n, players)).toBe('Ada Lovelace');
    expect(service.findFullNameById(22n, players)).toBe('Alan Turing');
  });

  it('returns Unknown Player when the id is not found', () => {
    const players = [
      { users: { id: 11n, first_name: 'Ada', last_name: 'Lovelace' } },
    ];

    expect(service.findFullNameById(99n, players)).toBe('Unknown Player');
  });
});

// ── Integration: full tournament schedule flow ──────────────────────

describe('ScheduleService integration — full tournament schedule', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  const player = (id: number, first: string, last: string, tld = 'US') => ({
    id: BigInt(id),
    first_name: first,
    last_name: last,
    countries: { tld_code: tld },
  });

  const scheduleEntry = (
    id: number,
    usaId: number,
    ussrId: number,
    dueDate: string,
    gameResultsId: number | null,
    gameDate: string | null = null,
    gameWinner: string | null = null,
  ) => ({
    id,
    game_code: `G${id}`,
    due_date: new Date(dueDate),
    game_results_id: gameResultsId,
    random_sides: false,
    best_of: null,
    tournaments_id: TOURNAMENT_ID,
    usa_player_id: BigInt(usaId),
    ussr_player_id: BigInt(ussrId),
    tournaments: { id: TOURNAMENT_ID, tournament_name: 'Season 16' },
    users_schedule_usa_player_idTousers: player(usaId, `USA${usaId}`, `Last${usaId}`),
    users_schedule_ussr_player_idTousers: player(ussrId, `USSR${ussrId}`, `Last${ussrId}`),
    game_results: gameResultsId ? { game_winner: gameWinner, game_date: gameDate ? new Date(gameDate) : null } : null,
  });

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('returns a complete tournament schedule with mixed played and unplayed games', async () => {
    const schedules = [
      scheduleEntry(1, 10, 20, '2026-03-01', 100, '2026-02-28', '1'),
      scheduleEntry(2, 30, 40, '2026-03-15', null),
      scheduleEntry(3, 10, 30, '2026-04-01', null),
      scheduleEntry(4, 20, 40, '2026-02-15', 101, '2026-02-14', '2'),
    ];

    db.schedule.count.mockResolvedValue(4);
    db.schedule.findMany.mockResolvedValue(schedules);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      page: 1,
      pageSize: 20,
    });

    expect(result.results).toHaveLength(4);
    expect(result.totalRows).toBe(4);
    expect(result.totalPages).toBe(1);

    const played = result.results.filter(r => r.gameResultsId !== null);
    const unplayed = result.results.filter(r => r.gameResultsId === null);
    expect(played).toHaveLength(2);
    expect(unplayed).toHaveLength(2);
  });

  it('sorts fullSchedule with unplayed games first by due_date, then played by game_date', async () => {
    const schedules = [
      scheduleEntry(1, 10, 20, '2026-03-01', 100, '2026-02-28', '1'),
      scheduleEntry(2, 30, 40, '2026-04-15', null),
      scheduleEntry(3, 10, 30, '2026-03-15', null),
      scheduleEntry(4, 20, 40, '2026-02-15', 101, '2026-02-10', '2'),
      scheduleEntry(5, 10, 40, '2026-05-01', null),
    ];

    db.schedule.count.mockResolvedValue(5);
    db.schedule.findMany.mockResolvedValue(schedules);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      fullSchedule: true,
      page: 1,
      pageSize: 20,
    });

    expect(result.results).toHaveLength(5);

    const unplayed = result.results.filter(r => r.gameResultsId === null);
    const played = result.results.filter(r => r.gameResultsId !== null);

    expect(unplayed).toHaveLength(3);
    expect(played).toHaveLength(2);

    expect(unplayed[0].dueDate).toBe(new Date('2026-03-15').toISOString());
    expect(unplayed[1].dueDate).toBe(new Date('2026-04-15').toISOString());
    expect(unplayed[2].dueDate).toBe(new Date('2026-05-01').toISOString());

    expect(played[0].gameDate).toBe(new Date('2026-02-10').toISOString());
    expect(played[1].gameDate).toBe(new Date('2026-02-28').toISOString());
  });

  it('paginates fullSchedule after sorting', async () => {
    const schedules = Array.from({ length: 10 }, (_, i) =>
      scheduleEntry(i + 1, 10, 20, `2026-03-${String(i + 1).padStart(2, '0')}`, null),
    );

    db.schedule.count.mockResolvedValue(10);
    db.schedule.findMany.mockResolvedValue(schedules);

    const page1 = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      fullSchedule: true,
      page: 1,
      pageSize: 3,
    });

    expect(page1.results).toHaveLength(3);
    expect(page1.totalPages).toBe(4);
    expect(page1.results[0].id).toBe('1');
    expect(page1.results[2].id).toBe('3');

    const page2 = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      fullSchedule: true,
      page: 2,
      pageSize: 3,
    });

    expect(page2.results).toHaveLength(3);
    expect(page2.results[0].id).toBe('4');
  });

  it('filters by userId across both USA and USSR slots', async () => {
    const schedules = [
      scheduleEntry(1, 10, 20, '2026-03-01', null),
      scheduleEntry(2, 30, 10, '2026-03-15', null),
      scheduleEntry(3, 20, 30, '2026-04-01', null),
    ];

    db.schedule.count.mockResolvedValue(2);
    db.schedule.findMany.mockResolvedValue([schedules[0], schedules[1]]);

    const result = await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      userId: 10,
      page: 1,
      pageSize: 20,
    });

    expect(result.results).toHaveLength(2);
    expect(db.schedule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            expect.objectContaining({
              OR: [{ usa_player_id: 10 }, { ussr_player_id: 10 }],
            }),
          ]),
        }),
      }),
    );
  });

  it('filters missingGames to only unplayed schedules', async () => {
    db.schedule.count.mockResolvedValue(3);
    db.schedule.findMany.mockResolvedValue([]);

    await service.getSchedules({
      tournamentIds: [String(TOURNAMENT_ID)],
      missingGames: true,
      page: 1,
      pageSize: 20,
    });

    expect(db.schedule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([{ game_results_id: null }]),
        }),
      }),
    );
  });
});

// ── Integration: multi-tournament schedule resolution ───────────────

describe('ScheduleService integration — multi-tournament resolution', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('resolves parent tournaments when user has schedules in child tournaments', async () => {
    db.schedule.findMany.mockResolvedValue([
      { tournaments_id: 100 },
      { tournaments_id: 101 },
    ]);
    db.tournaments.findMany.mockResolvedValue([
      { id: 100, parent_id: 50 },
      { id: 101, parent_id: 50 },
    ]);

    const result = await service.getTournamentIdsWithSchedulesForUser(10);

    expect(result.has(100)).toBe(true);
    expect(result.has(101)).toBe(true);
    expect(result.has(50)).toBe(true);
    expect(result.size).toBe(3);
  });

  it('does not duplicate parent when already in the schedule set', async () => {
    db.schedule.findMany.mockResolvedValue([
      { tournaments_id: 50 },
      { tournaments_id: 100 },
    ]);
    db.tournaments.findMany.mockResolvedValue([
      { id: 50, parent_id: null },
      { id: 100, parent_id: 50 },
    ]);

    const result = await service.getTournamentIdsWithSchedulesForUser(10);

    expect(result.size).toBe(2);
    expect(result.has(50)).toBe(true);
    expect(result.has(100)).toBe(true);
  });

  it('handles tournaments without parent_id', async () => {
    db.schedule.findMany.mockResolvedValue([
      { tournaments_id: 7 },
      { tournaments_id: 8 },
    ]);
    db.tournaments.findMany.mockResolvedValue([
      { id: 7, parent_id: null },
      { id: 8, parent_id: null },
    ]);

    const result = await service.getTournamentIdsWithSchedulesForUser(10);

    expect(result.size).toBe(2);
  });
});

// ── Integration: tournament filtering by schedule existence ─────────

describe('ScheduleService integration — filterTournamentsBySchedule', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('filters tournaments to only those with unplayed schedules for the user', async () => {
    db.schedule.findMany.mockResolvedValue([
      { tournaments_id: 7 },
      { tournaments_id: 9 },
    ]);

    const tournaments = [
      { id: '7', tournament_name: 'Season 16' } as any,
      { id: '8', tournament_name: 'Season 17' } as any,
      { id: '9', tournament_name: 'Season 18' } as any,
    ];

    const result = await service.filterTournamentsBySchedule(tournaments, 10);

    expect(result).toHaveLength(2);
    expect(result.map(t => t.id)).toEqual(['7', '9']);
  });

  it('returns empty when user has no unplayed schedules', async () => {
    db.schedule.findMany.mockResolvedValue([]);

    const tournaments = [
      { id: '7', tournament_name: 'Season 16' } as any,
      { id: '8', tournament_name: 'Season 17' } as any,
    ];

    const result = await service.filterTournamentsBySchedule(tournaments, 10);

    expect(result).toHaveLength(0);
  });

  it('queries with the correct filters: user, tournaments, and unplayed', async () => {
    db.schedule.findMany.mockResolvedValue([]);

    const tournaments = [{ id: '7', tournament_name: 'Season 16' } as any];

    await service.filterTournamentsBySchedule(tournaments, 10);

    expect(db.schedule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            expect.objectContaining({
              OR: [{ usa_player_id: 10 }, { ussr_player_id: 10 }],
            }),
            expect.objectContaining({
              tournaments_id: { in: [7] },
            }),
            { game_results_id: null },
          ]),
        }),
        distinct: ['tournaments_id'],
      }),
    );
  });
});

// ── Integration: upcoming schedules with date ranges ────────────────

describe('ScheduleService integration — upcoming schedules date ranges', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();
    jest.spyOn(console, 'log').mockImplementation(() => undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns schedules within the day range when includePast is false', async () => {
    const now = new Date();
    const futureDate = new Date(now);
    futureDate.setDate(futureDate.getDate() + 5);

    db.schedule.findMany.mockResolvedValue([
      {
        id: 1,
        game_code: 'R1',
        due_date: futureDate,
        users_schedule_usa_player_idTousers: {
          id: 10n,
          first_name: 'Ada',
          last_name: 'Lovelace',
          email: 'ada@example.com',
          playdek_name: 'ada_pdk',
          cities: { timeZoneId: 'Europe/London' },
        },
        users_schedule_ussr_player_idTousers: {
          id: 20n,
          first_name: 'Alan',
          last_name: 'Turing',
          email: 'alan@example.com',
          playdek_name: 'alan_pdk',
          cities: { timeZoneId: 'America/New_York' },
        },
      },
    ]);

    const result = await service.getUpcomingSchedules(TOURNAMENT_ID, 15, false);

    expect(result).toHaveLength(1);
    expect(result[0].nameUsa).toBe('Ada Lovelace');
    expect(result[0].nameUssr).toBe('Alan Turing');
    expect(result[0].gameCode).toBe('R1');
  });

  it('includes past schedules when includePast is true', async () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 10);

    db.schedule.findMany.mockResolvedValue([
      {
        id: 1,
        game_code: 'R1',
        due_date: pastDate,
        users_schedule_usa_player_idTousers: null,
        users_schedule_ussr_player_idTousers: null,
      },
    ]);

    const result = await service.getUpcomingSchedules(TOURNAMENT_ID, 30, true);

    expect(result).toHaveLength(1);
    expect(result[0].nameUsa).toBe('');
    expect(result[0].nameUssr).toBe('');
  });
});

// ── Integration: forfeited players across tournaments ───────────────

describe('ScheduleService integration — forfeited players multi-tournament', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('aggregates forfeited players across multiple tournaments', async () => {
    db.tournament_registration.findMany.mockResolvedValue([
      {
        users: { id: 10n, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
        tournaments: { tournament_name: 'Season 15' },
      },
      {
        users: { id: 10n, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
        tournaments: { tournament_name: 'Season 16' },
      },
      {
        users: { id: 20n, first_name: 'Alan', last_name: 'Turing', email: 'alan@example.com' },
        tournaments: { tournament_name: 'Season 16' },
      },
    ]);

    const result: any[] = await service.getForfeitedPlayers();

    expect(result).toHaveLength(2);

    const ada = result.find(r => r.id === '10');
    expect(ada.totalForfeits).toBe(2);
    expect(ada.tournamentNames).toBe('Season 15, Season 16');

    const alan = result.find(r => r.id === '20');
    expect(alan.totalForfeits).toBe(1);
    expect(alan.tournamentNames).toBe('Season 16');
  });

  it('returns tournament-specific forfeited players', async () => {
    db.tournament_registration.findMany.mockResolvedValue([
      {
        users: { id: 10n, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
        tournaments: { tournament_name: 'Season 16' },
      },
    ]);

    const result = await service.getForfeitedPlayers(TOURNAMENT_ID);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      id: '10',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    });
  });
});

// ── Integration: overdue schedules with player data ─────────────────

describe('ScheduleService integration — overdue schedules', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('returns overdue unplayed schedules with complete player info', async () => {
    const overdueDate = new Date();
    overdueDate.setDate(overdueDate.getDate() - 5);

    db.schedule.findMany.mockResolvedValue([
      {
        id: 1,
        game_code: 'R1',
        due_date: overdueDate,
        users_schedule_usa_player_idTousers: {
          id: 10n,
          first_name: 'Ada',
          last_name: 'Lovelace',
          email: 'ada@example.com',
        },
        users_schedule_ussr_player_idTousers: {
          id: 20n,
          first_name: 'Alan',
          last_name: 'Turing',
          email: 'alan@example.com',
        },
      },
      {
        id: 2,
        game_code: 'R2',
        due_date: new Date('2026-01-01'),
        users_schedule_usa_player_idTousers: null,
        users_schedule_ussr_player_idTousers: {
          id: 30n,
          first_name: 'Charles',
          last_name: 'Babbage',
          email: 'charles@example.com',
        },
      },
    ]);

    const result = await service.getOverdueSchedules(TOURNAMENT_ID);

    expect(result).toHaveLength(2);

    expect(result[0].gameCode).toBe('R1');
    expect(result[0].usaPlayer.name).toBe('Ada Lovelace');
    expect(result[0].usaPlayer.email).toBe('ada@example.com');
    expect(result[0].ussrPlayer.name).toBe('Alan Turing');

    expect(result[1].gameCode).toBe('R2');
    expect(result[1].usaPlayer).toBeNull();
    expect(result[1].ussrPlayer.name).toBe('Charles Babbage');
  });
});

// ── Integration: reminder eligible schedules ────────────────────────

describe('ScheduleService integration — reminder eligible schedules', () => {
  let service: ScheduleService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleService,
        { provide: DatabaseService, useValue: db },
      ],
    }).compile();

    service = module.get<ScheduleService>(ScheduleService);
  });

  it('returns schedules eligible for reminders with full player and timezone data', async () => {
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 3);

    db.schedule.findMany.mockResolvedValue([
      {
        id: 1,
        game_code: 'R1',
        due_date: dueDate,
        usa_player_id: 10n,
        ussr_player_id: 20n,
        users_schedule_usa_player_idTousers: {
          id: 10n,
          first_name: 'Ada',
          last_name: 'Lovelace',
          email: 'ada@example.com',
          playdek_name: 'ada_pdk',
          cities: { timeZoneId: 'Europe/London' },
        },
        users_schedule_ussr_player_idTousers: {
          id: 20n,
          first_name: 'Alan',
          last_name: 'Turing',
          email: 'alan@example.com',
          playdek_name: 'alan_pdk',
          cities: { timeZoneId: 'America/New_York' },
        },
      },
    ]);

    const range = { gte: new Date(), lte: new Date() };
    const result = await service.getReminderEligibleSchedules(TOURNAMENT_ID, 'is_due', range);

    expect(result).toHaveLength(1);
    expect(result[0].scheduleId).toBe(1);
    expect(result[0].gameCode).toBe('R1');
    expect(result[0].usaPlayer.name).toBe('Ada Lovelace');
    expect(result[0].usaPlayer.email).toBe('ada@example.com');
    expect(result[0].usaPlayer.playdekName).toBe('ada_pdk');
    expect(result[0].usaPlayer.timezone).toBe('Europe/London');
    expect(result[0].ussrPlayer.name).toBe('Alan Turing');
    expect(result[0].ussrPlayer.timezone).toBe('America/New_York');
  });

  it('filters out schedules that already have a successful reminder sent', async () => {
    db.schedule.findMany.mockResolvedValue([]);

    const range = { gte: new Date(), lte: new Date() };
    await service.getReminderEligibleSchedules(TOURNAMENT_ID, 'is_due', range);

    expect(db.schedule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          email_log: {
            none: { email_type: 'is_due', success: true },
          },
        }),
      }),
    );
  });
});
