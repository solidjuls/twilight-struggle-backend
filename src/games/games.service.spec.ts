import { Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { GamesService } from './games.service';
import { DatabaseService } from '../database/database.service';
import { RatingService } from '../rating/rating.service';
import { ShrkbotService } from '../shrkbot/shrkbot.service';
import { TaskQueueService } from '../task-queue/task-queue.service';
import { EmailService } from '../email/email.service';
import { RecreateGameDto, SubmitGameDto } from './dto/game.dto';

const GAME_ID = 1024;
const USA_PLAYER_ID = '11';
const USSR_PLAYER_ID = '22';

const submission = (overrides: Partial<SubmitGameDto> = {}): SubmitGameDto => ({
  gameWinner: '1',
  gameCode: 'R1',
  tournamentId: '7',
  usaPlayerId: USA_PLAYER_ID,
  ussrPlayerId: USSR_PLAYER_ID,
  endTurn: '6',
  endMode: 'DEFCON',
  ...overrides,
});

const recreation = (overrides: Partial<RecreateGameDto> = {}): RecreateGameDto => ({
  oldId: String(GAME_ID),
  gameDate: '2026-07-20',
  op: undefined,
  ...submission(),
  ...overrides,
});

const storedGame = () => ({
  id: BigInt(GAME_ID),
  created_at: new Date('2026-07-20T00:00:00Z'),
  usa_player_id: BigInt(USA_PLAYER_ID),
  ussr_player_id: BigInt(USSR_PLAYER_ID),
  game_winner: '1',
  tournament_id: 7,
  game_code: 'R1',
});

const databaseDouble = () => {
  const transactionClient = {
    game_results: {
      findFirst: jest.fn().mockResolvedValue(storedGame()),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue(storedGame()),
      delete: jest.fn().mockResolvedValue(storedGame()),
      create: jest.fn().mockResolvedValue({ id: BigInt(GAME_ID) }),
    },
    game_results_modified_log: { create: jest.fn().mockResolvedValue({}) },
    ratings_history: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    schedule: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
  };

  return {
    transactionClient,
    game_results: {
      create: jest.fn().mockResolvedValue({ id: BigInt(GAME_ID) }),
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      findUnique: jest.fn().mockResolvedValue(null),
    },
    tournaments: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn().mockImplementation((run: any) => run(transactionClient)),
    $queryRaw: jest.fn().mockResolvedValue([]),
  };
};

const ratingDouble = () => ({
  calculateRating: jest.fn().mockResolvedValue({
    newUsaRating: 5666,
    newUssrRating: 5736,
    usaRating: 5578,
    ussrRating: 5824,
  }),
});

// ── shrkbot integration ─────────────────────────────────────────────

describe('GamesService sends every reported result to shrkbot', () => {
  let service: GamesService;
  let syncGame: jest.Mock;
  let deleteGame: jest.Mock;
  let pushGame: jest.Mock;

  beforeEach(async () => {
    syncGame = jest.fn().mockResolvedValue(undefined);
    deleteGame = jest.fn().mockResolvedValue(undefined);
    pushGame = jest.fn().mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GamesService,
        { provide: DatabaseService, useValue: databaseDouble() },
        { provide: RatingService, useValue: ratingDouble() },
        { provide: ShrkbotService, useValue: { syncGame, deleteGame, pushGame } },
        { provide: TaskQueueService, useValue: { enqueueEmailTask: jest.fn(), enqueueDiscordTask: jest.fn() } },
        { provide: ConfigService, useValue: { get: () => undefined } },
        { provide: EmailService, useValue: { gameSubmittedBodyEmail: jest.fn() } },
      ],
    }).compile();

    service = module.get<GamesService>(GamesService);
  });

  it('reports the failure when a game is sent again by hand', async () => {
    pushGame.mockRejectedValue(new Error('shrkbot answered 422 to PUT games/1024'));

    await expect(service.resyncGame(BigInt(GAME_ID))).rejects.toThrow('shrkbot answered 422');
    expect(syncGame).not.toHaveBeenCalled();
  });

  it('sends a newly submitted game', async () => {
    await service.submitGame(submission());

    expect(syncGame).toHaveBeenCalledWith(BigInt(GAME_ID));
  });

  it('sends an edited game', async () => {
    await service.recreateGame(recreation(), 1, 'admin@example.com');

    expect(syncGame).toHaveBeenCalledWith(GAME_ID);
    expect(deleteGame).not.toHaveBeenCalled();
  });

  it('sends a removed game as a deletion', async () => {
    await service.recreateGame(recreation({ op: 'delete' }), 1, 'admin@example.com');

    expect(deleteGame).toHaveBeenCalledWith(GAME_ID);
    expect(syncGame).not.toHaveBeenCalled();
  });

  it('sends a recreation without an earlier game once, as the submission it is', async () => {
    await service.recreateGame(recreation({ oldId: '' }), 1, 'admin@example.com');

    expect(syncGame).toHaveBeenCalledTimes(1);
    expect(syncGame).toHaveBeenCalledWith(BigInt(GAME_ID));
  });
});

describe('GamesService keeps writing while shrkbot is unreachable', () => {
  let service: GamesService;

  beforeEach(async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('connect ECONNREFUSED')) as unknown as typeof fetch;
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const database: any = databaseDouble();
    database.game_results.findUnique = jest.fn().mockResolvedValue({
      ...storedGame(),
      game_date: new Date('2026-07-20T00:00:00Z'),
      reported_at: new Date('2026-07-24T10:00:00Z'),
      end_turn: 6,
      end_mode: 'DEFCON',
      video1: null,
      usa_previous_rating: 5578,
      ussr_previous_rating: 5824,
      ratings_history: [],
      users_game_results_usa_player_idTousers: null,
      users_game_results_ussr_player_idTousers: null,
    });
    database.tournaments = { findUnique: jest.fn().mockResolvedValue(null) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GamesService,
        ShrkbotService,
        { provide: DatabaseService, useValue: database },
        { provide: RatingService, useValue: ratingDouble() },
        { provide: TaskQueueService, useValue: { enqueueEmailTask: jest.fn(), enqueueDiscordTask: jest.fn() } },
        { provide: ConfigService, useValue: { get: (key: string) => ({ SHRKBOT_API_KEY: 'shrkbot_test_key' })[key] } },
        { provide: EmailService, useValue: { gameSubmittedBodyEmail: jest.fn() } },
      ],
    }).compile();

    service = module.get<GamesService>(GamesService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('still stores a submitted game', async () => {
    await expect(service.submitGame(submission())).resolves.toEqual({ id: String(GAME_ID) });
  });

  it('still removes a deleted game', async () => {
    await expect(service.recreateGame(recreation({ op: 'delete' }), 1, 'admin@example.com')).resolves.toEqual({
      success: true,
    });
  });
});

// ── idempotency ─────────────────────────────────────────────────────

describe('GamesService.submitGame idempotency', () => {
  let service: GamesService;
  let findFirst: jest.Mock;
  let create: jest.Mock;
  let calculateRating: jest.Mock;

  beforeEach(async () => {
    findFirst = jest.fn().mockResolvedValue(null);
    create = jest.fn().mockResolvedValue({ id: BigInt(GAME_ID) });
    calculateRating = jest.fn().mockResolvedValue({
      newUsaRating: 5666, newUssrRating: 5736, usaRating: 5578, ussrRating: 5824,
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GamesService,
        { provide: DatabaseService, useValue: { ...databaseDouble(), game_results: { ...databaseDouble().game_results, findFirst, create } } },
        { provide: RatingService, useValue: { calculateRating } },
        { provide: ShrkbotService, useValue: { syncGame: jest.fn(), deleteGame: jest.fn(), pushGame: jest.fn() } },
        { provide: TaskQueueService, useValue: { enqueueEmailTask: jest.fn(), enqueueDiscordTask: jest.fn() } },
        { provide: ConfigService, useValue: { get: () => undefined } },
        { provide: EmailService, useValue: { gameSubmittedBodyEmail: jest.fn() } },
      ],
    }).compile();

    service = module.get<GamesService>(GamesService);
  });

  it('creates a new game when no duplicate exists', async () => {
    const result = await service.submitGame(submission());

    expect(create).toHaveBeenCalled();
    expect(result.id).toBe(String(GAME_ID));
  });

  it('returns the existing game when a duplicate is found in the same second', async () => {
    const existing = { ...storedGame(), game_date: new Date() };
    existing.game_date.setMilliseconds(0);
    findFirst.mockResolvedValue(existing);

    const result = await service.submitGame(submission());

    expect(create).not.toHaveBeenCalled();
    expect(calculateRating).not.toHaveBeenCalled();
    expect(result.id).toBe(String(GAME_ID));
  });

  it('truncates milliseconds before checking for duplicates', async () => {
    await service.submitGame(submission());

    const query = findFirst.mock.calls[0][0].where;
    expect(query.game_date.getMilliseconds()).toBe(0);
  });

  it('queries by the composite key: players + tournament + date', async () => {
    await service.submitGame(submission());

    const where = findFirst.mock.calls[0][0].where;
    expect(where.usa_player_id).toEqual(BigInt(USA_PLAYER_ID));
    expect(where.ussr_player_id).toEqual(BigInt(USSR_PLAYER_ID));
    expect(where.tournament_id).toBe(7);
    expect(where.game_date).toBeInstanceOf(Date);
  });
});

// ── rating calculation ──────────────────────────────────────────────

describe('GamesService.submitGame rating flow', () => {
  let service: GamesService;
  let calculateRating: jest.Mock;
  let create: jest.Mock;

  beforeEach(async () => {
    calculateRating = jest.fn().mockResolvedValue({
      newUsaRating: 5666, newUssrRating: 5736, usaRating: 5578, ussrRating: 5824,
    });
    create = jest.fn().mockResolvedValue({ id: BigInt(GAME_ID) });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GamesService,
        { provide: DatabaseService, useValue: { ...databaseDouble(), game_results: { ...databaseDouble().game_results, findFirst: jest.fn().mockResolvedValue(null), create } } },
        { provide: RatingService, useValue: { calculateRating } },
        { provide: ShrkbotService, useValue: { syncGame: jest.fn(), deleteGame: jest.fn(), pushGame: jest.fn() } },
        { provide: TaskQueueService, useValue: { enqueueEmailTask: jest.fn(), enqueueDiscordTask: jest.fn() } },
        { provide: ConfigService, useValue: { get: () => undefined } },
        { provide: EmailService, useValue: { gameSubmittedBodyEmail: jest.fn() } },
      ],
    }).compile();

    service = module.get<GamesService>(GamesService);
  });

  it('passes the game data to the rating service', async () => {
    await service.submitGame(submission());

    expect(calculateRating).toHaveBeenCalledWith({
      usaPlayerId: BigInt(USA_PLAYER_ID),
      ussrPlayerId: BigInt(USSR_PLAYER_ID),
      gameWinner: '1',
      tournamentId: '7',
    });
  });

  it('stores the previous and new ratings', async () => {
    await service.submitGame(submission());

    const created = create.mock.calls[0][0].data;
    expect(created.usa_previous_rating).toBe(5578);
    expect(created.ussr_previous_rating).toBe(5824);
    expect(created.ratings_history.create).toEqual([
      expect.objectContaining({ player_id: BigInt(USA_PLAYER_ID), rating: 5666 }),
      expect.objectContaining({ player_id: BigInt(USSR_PLAYER_ID), rating: 5736 }),
    ]);
  });

  it('does not call the rating service when a duplicate is detected', async () => {
    const db = databaseDouble();
    db.game_results.findFirst = jest.fn().mockResolvedValue(storedGame());

    const mod: TestingModule = await Test.createTestingModule({
      providers: [
        GamesService,
        { provide: DatabaseService, useValue: db },
        { provide: RatingService, useValue: { calculateRating } },
        { provide: ShrkbotService, useValue: { syncGame: jest.fn(), deleteGame: jest.fn(), pushGame: jest.fn() } },
        { provide: TaskQueueService, useValue: { enqueueEmailTask: jest.fn(), enqueueDiscordTask: jest.fn() } },
        { provide: ConfigService, useValue: { get: () => undefined } },
        { provide: EmailService, useValue: { gameSubmittedBodyEmail: jest.fn() } },
      ],
    }).compile();

    await mod.get<GamesService>(GamesService).submitGame(submission());

    expect(calculateRating).not.toHaveBeenCalled();
  });
});

// ── getGameById ─────────────────────────────────────────────────────

describe('GamesService.getGameById', () => {
  let service: GamesService;
  let findFirst: jest.Mock;

  beforeEach(async () => {
    findFirst = jest.fn().mockResolvedValue(null);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GamesService,
        { provide: DatabaseService, useValue: { ...databaseDouble(), game_results: { ...databaseDouble().game_results, findFirst } } },
        { provide: RatingService, useValue: ratingDouble() },
        { provide: ShrkbotService, useValue: { syncGame: jest.fn(), deleteGame: jest.fn(), pushGame: jest.fn() } },
        { provide: TaskQueueService, useValue: { enqueueEmailTask: jest.fn(), enqueueDiscordTask: jest.fn() } },
        { provide: ConfigService, useValue: { get: () => undefined } },
        { provide: EmailService, useValue: { gameSubmittedBodyEmail: jest.fn() } },
      ],
    }).compile();

    service = module.get<GamesService>(GamesService);
  });

  it('returns null when the game does not exist', async () => {
    findFirst.mockResolvedValue(null);

    expect(await service.getGameById('999')).toBeNull();
  });

  it('serializes BigInt fields to strings', async () => {
    findFirst.mockResolvedValue({
      id: BigInt(GAME_ID),
      usa_player_id: BigInt(USA_PLAYER_ID),
      ussr_player_id: BigInt(USSR_PLAYER_ID),
      game_winner: '1',
      tournament_id: 7,
      game_code: 'R1',
      created_at: new Date(),
      updated_at: new Date(),
      reported_at: new Date(),
      end_turn: 6,
      end_mode: 'DEFCON',
      video1: null,
      tournaments: { id: 7 },
    });

    const game = await service.getGameById(String(GAME_ID));

    expect(game.id).toBe(String(GAME_ID));
    expect(game.usa_player_id).toBe(USA_PLAYER_ID);
    expect(game.ussr_player_id).toBe(USSR_PLAYER_ID);
  });

  it('queries by BigInt id', async () => {
    findFirst.mockResolvedValue(null);

    await service.getGameById('42');

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: BigInt(42) } }),
    );
  });
});

// ── getGamesWithRatings ─────────────────────────────────────────────

describe('GamesService.getGamesWithRatings', () => {
  let service: GamesService;
  let count: jest.Mock;
  let findMany: jest.Mock;

  const gameRow = (overrides: any = {}) => ({
    id: BigInt(1),
    usa_player_id: BigInt(11),
    ussr_player_id: BigInt(22),
    end_mode: 'DEFCON',
    end_turn: 6,
    game_code: 'R1',
    game_date: new Date('2026-07-20'),
    video1: null,
    game_winner: '1',
    usa_previous_rating: 1500,
    ussr_previous_rating: 1500,
    reporter_id: BigInt(11),
    ratings_history: [
      { rating: 1520, player_id: BigInt(11) },
      { rating: 1480, player_id: BigInt(22) },
    ],
    tournaments: { id: 7, tournament_name: 'Season 16', parent_id: null, parent: null },
    users_game_results_usa_player_idTousers: { first_name: 'Ada', last_name: 'Lovelace', countries: { tld_code: 'GB' } },
    users_game_results_ussr_player_idTousers: { first_name: 'Alan', last_name: 'Turing', countries: { tld_code: 'US' } },
    ...overrides,
  });

  beforeEach(async () => {
    count = jest.fn().mockResolvedValue(1);
    findMany = jest.fn().mockResolvedValue([gameRow()]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GamesService,
        { provide: DatabaseService, useValue: { ...databaseDouble(), game_results: { ...databaseDouble().game_results, count, findMany } } },
        { provide: RatingService, useValue: ratingDouble() },
        { provide: ShrkbotService, useValue: { syncGame: jest.fn(), deleteGame: jest.fn(), pushGame: jest.fn() } },
        { provide: TaskQueueService, useValue: { enqueueEmailTask: jest.fn(), enqueueDiscordTask: jest.fn() } },
        { provide: ConfigService, useValue: { get: () => undefined } },
        { provide: EmailService, useValue: { gameSubmittedBodyEmail: jest.fn() } },
      ],
    }).compile();

    service = module.get<GamesService>(GamesService);
  });

  it('returns the total row count alongside the results', async () => {
    count.mockResolvedValue(42);

    const result = await service.getGamesWithRatings({}, 1, 20);

    expect(result.totalRows).toBe(42);
    expect(result.results).toHaveLength(1);
  });

  it('computes the rating difference for each player', async () => {
    const result = await service.getGamesWithRatings({}, 1, 20);

    expect(result.results[0].usaRatingDifference).toBe(20);
    expect(result.results[0].ussrRatingDifference).toBe(-20);
  });

  it('includes player names and country codes', async () => {
    const result = await service.getGamesWithRatings({}, 1, 20);

    expect(result.results[0].usaPlayer).toBe('Ada Lovelace');
    expect(result.results[0].ussrPlayer).toBe('Alan Turing');
    expect(result.results[0].usaCountryCode).toBe('GB');
    expect(result.results[0].ussrCountryCode).toBe('US');
  });

  it('applies pagination via skip and take', async () => {
    await service.getGamesWithRatings({}, 3, 10);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 20, take: 10 }),
    );
  });

  it('defaults pageSize to 20 when not provided', async () => {
    await service.getGamesWithRatings({}, 1, 0);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 20 }),
    );
  });

  it('returns an empty list when no games match', async () => {
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);

    const result = await service.getGamesWithRatings({}, 1, 20);

    expect(result.results).toEqual([]);
    expect(result.totalRows).toBe(0);
  });

  it('uses the child tournament label for playoff subtournaments', async () => {
    findMany.mockResolvedValue([gameRow({
      tournaments: { id: 8, tournament_name: 'Round 1', parent_id: 7, parent: { tournament_name: 'Season 16' } },
    })]);

    const result = await service.getGamesWithRatings({}, 1, 20);

    expect((result.results[0] as any).tournamentName).toBe('Season 16 Playoffs');
  });
});

// ── getWinTypeChartData ─────────────────────────────────────────────

describe('GamesService.getWinTypeChartData', () => {
  let service: GamesService;
  let queryRaw: jest.Mock;

  beforeEach(async () => {
    queryRaw = jest.fn().mockResolvedValue([{ total_games: 10, wins: 6, losses: 3, ties: 1 }]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GamesService,
        { provide: DatabaseService, useValue: { ...databaseDouble(), $queryRaw: queryRaw } },
        { provide: RatingService, useValue: ratingDouble() },
        { provide: ShrkbotService, useValue: { syncGame: jest.fn(), deleteGame: jest.fn(), pushGame: jest.fn() } },
        { provide: TaskQueueService, useValue: { enqueueEmailTask: jest.fn(), enqueueDiscordTask: jest.fn() } },
        { provide: ConfigService, useValue: { get: () => undefined } },
        { provide: EmailService, useValue: { gameSubmittedBodyEmail: jest.fn() } },
      ],
    }).compile();

    service = module.get<GamesService>(GamesService);
  });

  it('runs two raw queries — one per side', async () => {
    await service.getWinTypeChartData('11');

    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it('returns both usaStats and ussrStats', async () => {
    const result = await service.getWinTypeChartData('11');

    expect(result).toHaveProperty('usaStats');
    expect(result).toHaveProperty('ussrStats');
  });

  it('throws when the raw query fails', async () => {
    queryRaw.mockRejectedValue(new Error('connection lost'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(service.getWinTypeChartData('11')).rejects.toThrow('Failed to fetch chart data');

    jest.restoreAllMocks();
  });
});

// ── recreateGame ratings flow ───────────────────────────────────────

describe('GamesService.recreateGame ratings flow', () => {
  let service: GamesService;
  let db: ReturnType<typeof databaseDouble>;
  let calculateRating: jest.Mock;
  let syncGame: jest.Mock;
  let txDeleteMany: jest.Mock;
  let txCreateMany: jest.Mock;

  beforeEach(async () => {
    calculateRating = jest.fn().mockResolvedValue({
      newUsaRating: 5666, newUssrRating: 5736, usaRating: 5578, ussrRating: 5824,
    });
    syncGame = jest.fn().mockResolvedValue(undefined);
    txDeleteMany = jest.fn().mockResolvedValue({ count: 0 });
    txCreateMany = jest.fn().mockResolvedValue({ count: 2 });

    db = databaseDouble();
    db.transactionClient.game_results.findFirst = jest.fn().mockResolvedValue(storedGame());
    db.transactionClient.game_results.findMany = jest.fn().mockResolvedValue([]);
    db.transactionClient.game_results.update = jest.fn().mockResolvedValue(storedGame());
    db.transactionClient.game_results.delete = jest.fn().mockResolvedValue(storedGame());
    db.transactionClient.game_results.create = jest.fn().mockResolvedValue({ id: BigInt(GAME_ID) });
    db.transactionClient.ratings_history.deleteMany = txDeleteMany;
    db.transactionClient.ratings_history.createMany = txCreateMany;
    db.transactionClient.schedule.updateMany = jest.fn().mockResolvedValue({ count: 0 });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GamesService,
        { provide: DatabaseService, useValue: db },
        { provide: RatingService, useValue: { calculateRating } },
        { provide: ShrkbotService, useValue: { syncGame, deleteGame: jest.fn(), pushGame: jest.fn() } },
        { provide: TaskQueueService, useValue: { enqueueEmailTask: jest.fn(), enqueueDiscordTask: jest.fn() } },
        { provide: ConfigService, useValue: { get: () => undefined } },
        { provide: EmailService, useValue: { gameSubmittedBodyEmail: jest.fn() } },
      ],
    }).compile();

    service = module.get<GamesService>(GamesService);
  });

  it('skips rating recalculation when only metadata changed', async () => {
    await service.recreateGame(recreation(), 1, 'admin@example.com');

    expect(calculateRating).not.toHaveBeenCalled();
    expect(txDeleteMany).not.toHaveBeenCalled();
  });

  it('does not write rating fields on a metadata-only update', async () => {
    await service.recreateGame(recreation(), 1, 'admin@example.com');

    const txUpdate = db.transactionClient.game_results.update as jest.Mock;
    const updateData = txUpdate.mock.calls[0][0].data;
    expect(updateData).not.toHaveProperty('usa_previous_rating');
    expect(updateData).not.toHaveProperty('ussr_previous_rating');
  });

  it('recalculates ratings for every affected game when the winner changes', async () => {
    db.transactionClient.game_results.findMany = jest.fn().mockResolvedValue([
      { id: BigInt(GAME_ID), created_at: new Date('2026-07-20'), game_date: new Date('2026-07-20'), usa_player_id: BigInt(11), ussr_player_id: BigInt(22), game_winner: '1', game_code: 'R1', tournament_id: 7 },
      { id: BigInt(2048), created_at: new Date('2026-07-21'), game_date: new Date('2026-07-21'), usa_player_id: BigInt(33), ussr_player_id: BigInt(44), game_winner: '2', game_code: 'R2', tournament_id: 7 },
    ]);

    await service.recreateGame(recreation({ gameWinner: '2' }), 1, 'admin@example.com');

    expect(calculateRating).toHaveBeenCalledTimes(2);
    expect(txDeleteMany).toHaveBeenCalled();
  });

  it('passes the transaction client to calculateRating so it reads within the same transaction', async () => {
    db.transactionClient.game_results.findMany = jest.fn().mockResolvedValue([
      { id: BigInt(GAME_ID), created_at: new Date('2026-07-20'), game_date: new Date('2026-07-20'), usa_player_id: BigInt(11), ussr_player_id: BigInt(22), game_winner: '1', game_code: 'R1', tournament_id: 7 },
    ]);

    await service.recreateGame(recreation({ gameWinner: '2' }), 1, 'admin@example.com');

    expect(calculateRating).toHaveBeenCalledWith(
      expect.objectContaining({ prismaTransaction: expect.any(Object) }),
    );
  });

  it('creates rating history with game_code recr when recreating', async () => {
    db.transactionClient.game_results.findMany = jest.fn().mockResolvedValue([
      { id: BigInt(GAME_ID), created_at: new Date('2026-07-20'), game_date: new Date('2026-07-20'), usa_player_id: BigInt(11), ussr_player_id: BigInt(22), game_winner: '1', game_code: 'R1', tournament_id: 7 },
    ]);

    await service.recreateGame(recreation({ gameWinner: '2' }), 1, 'admin@example.com');

    expect(txCreateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({ game_code: 'recr', player_id: BigInt(USA_PLAYER_ID) }),
          expect.objectContaining({ game_code: 'recr', player_id: BigInt(USSR_PLAYER_ID) }),
        ]),
      }),
    );
  });

  it('deletes previous ratings history before recalculating', async () => {
    db.transactionClient.game_results.findMany = jest.fn().mockResolvedValue([
      { id: BigInt(GAME_ID), created_at: new Date('2026-07-20'), game_date: new Date('2026-07-20'), usa_player_id: BigInt(11), ussr_player_id: BigInt(22), game_winner: '1', game_code: 'R1', tournament_id: 7 },
    ]);

    await service.recreateGame(recreation({ gameWinner: '2' }), 1, 'admin@example.com');

    expect(txDeleteMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { game_result_id: { in: expect.arrayContaining([BigInt(GAME_ID)]) } },
      }),
    );
  });

  it('creates a new game with calculated ratings on insert', async () => {
    const txCreate = db.transactionClient.game_results.create as jest.Mock;

    await service.recreateGame(recreation({ oldId: '', insert: true, gameDate: '2026-07-20' }), 1, 'admin@example.com');

    expect(calculateRating).toHaveBeenCalledWith({
      usaPlayerId: BigInt(USA_PLAYER_ID),
      ussrPlayerId: BigInt(USSR_PLAYER_ID),
      gameWinner: '1',
      tournamentId: '7',
      prismaTransaction: expect.any(Object),
    });
    expect(txCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          usa_previous_rating: 5578,
          ussr_previous_rating: 5824,
        }),
      }),
    );
  });

  it('creates two ratings_history entries for the inserted game', async () => {
    await service.recreateGame(recreation({ oldId: '', insert: true, gameDate: '2026-07-20' }), 1, 'admin@example.com');

    expect(txCreateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({ player_id: BigInt(USA_PLAYER_ID), rating: 5578 }),
          expect.objectContaining({ player_id: BigInt(USSR_PLAYER_ID), rating: 5824 }),
        ]),
      }),
    );
  });

  it('deletes ratings for the removed game and recalculates the remaining ones', async () => {
    db.transactionClient.game_results.findMany = jest.fn().mockResolvedValue([
      { id: BigInt(2048), created_at: new Date('2026-07-21'), usa_player_id: BigInt(33), ussr_player_id: BigInt(44), game_winner: '2', game_code: 'R2', tournament_id: 7 },
    ]);

    await service.recreateGame(recreation({ op: 'delete' }), 1, 'admin@example.com');

    expect(txDeleteMany).toHaveBeenCalledTimes(2);
    expect(calculateRating).toHaveBeenCalledTimes(1);
  });

  it('triggers full recreation when tournament changes to or from friendly', async () => {
    db.transactionClient.game_results.findMany = jest.fn().mockResolvedValue([
      { id: BigInt(GAME_ID), created_at: new Date('2026-07-20'), usa_player_id: BigInt(11), ussr_player_id: BigInt(22), game_winner: '1', game_code: 'R1', tournament_id: 7 },
    ]);

    await service.recreateGame(recreation({ tournamentId: '47' }), 1, 'admin@example.com');

    expect(calculateRating).toHaveBeenCalled();
    expect(txDeleteMany).toHaveBeenCalled();
  });
});
