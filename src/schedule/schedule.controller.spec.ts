import { Test, TestingModule } from '@nestjs/testing';
import { ScheduleController } from './schedule.controller';
import { ScheduleService } from './schedule.service';
import { TournamentsService } from '../tournaments/tournaments.service';
import { JwtPayloadDto } from '../auth/dto/auth.dto';
import { USER_ROLES } from '../auth/decorators/auth.decorators';

const TOURNAMENT_ID = 7;

const payload = (overrides: Partial<JwtPayloadDto> = {}): JwtPayloadDto => ({
  mail: 'player@example.com',
  name: 'Ada Lovelace',
  role: USER_ROLES.PLAYER,
  id: '5',
  ...overrides,
});

// ── getSchedules ────────────────────────────────────────────────────

describe('ScheduleController.getSchedules', () => {
  let controller: ScheduleController;
  let getSchedules: jest.Mock;
  let getTournamentIdsWithSchedulesForUser: jest.Mock;
  let getUserRegisteredTournaments: jest.Mock;
  let getUserAdminTournaments: jest.Mock;
  let getChildTournaments: jest.Mock;

  beforeEach(async () => {
    getSchedules = jest.fn().mockResolvedValue({ results: [], totalRows: 0, currentPage: 1, totalPages: 0 });
    getTournamentIdsWithSchedulesForUser = jest.fn().mockResolvedValue(new Set([TOURNAMENT_ID]));
    getUserRegisteredTournaments = jest.fn().mockResolvedValue([]);
    getUserAdminTournaments = jest.fn().mockResolvedValue([]);
    getChildTournaments = jest.fn().mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ScheduleController],
      providers: [
        {
          provide: ScheduleService,
          useValue: { getSchedules, getTournamentIdsWithSchedulesForUser },
        },
        {
          provide: TournamentsService,
          useValue: { getUserRegisteredTournaments, getUserAdminTournaments, getChildTournaments },
        },
      ],
    }).compile();

    controller = module.get<ScheduleController>(ScheduleController);
  });

  it('returns empty results when the user has no tournaments', async () => {
    getTournamentIdsWithSchedulesForUser.mockResolvedValue(new Set());

    const result = await controller.getSchedules({} as any, payload());

    expect(result.results).toEqual([]);
    expect(result.totalRows).toBe(0);
    expect(result.defaultTournament).toBe('');
    expect(getSchedules).not.toHaveBeenCalled();
  });

  it('uses the specified tournamentId when provided', async () => {
    getUserRegisteredTournaments.mockResolvedValue([
      { id: '7', status_id: 4, tournament_name: 'Season 16' },
    ]);

    await controller.getSchedules({ tournamentId: '7' } as any, payload());

    expect(getSchedules).toHaveBeenCalledWith(
      expect.objectContaining({ tournamentIds: ['7'] }),
    );
  });

  it('splits comma-separated tournament ids', async () => {
    getUserRegisteredTournaments.mockResolvedValue([
      { id: '7', status_id: 4, tournament_name: 'Season 16' },
    ]);

    await controller.getSchedules({ tournamentId: '7,8,9' } as any, payload());

    expect(getSchedules).toHaveBeenCalledWith(
      expect.objectContaining({ tournamentIds: expect.arrayContaining(['7', '8', '9']) }),
    );
  });

  it('falls back to the default tournament when no tournamentId is given', async () => {
    getUserRegisteredTournaments.mockResolvedValue([
      { id: '7', status_id: 4, tournament_name: 'Season 16' },
    ]);

    await controller.getSchedules({} as any, payload());

    expect(getSchedules).toHaveBeenCalledWith(
      expect.objectContaining({ tournamentIds: ['7'] }),
    );
  });

  it('filters by the current user id when fullSchedule is false', async () => {
    getUserRegisteredTournaments.mockResolvedValue([
      { id: '7', status_id: 4, tournament_name: 'Season 16' },
    ]);

    await controller.getSchedules({ tournamentId: '7' } as any, payload());

    expect(getSchedules).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 5 }),
    );
  });

  it('omits the user filter when fullSchedule is true', async () => {
    getUserRegisteredTournaments.mockResolvedValue([
      { id: '7', status_id: 4, tournament_name: 'Season 16' },
    ]);

    await controller.getSchedules({ tournamentId: '7', fullSchedule: true } as any, payload());

    expect(getSchedules).toHaveBeenCalledWith(
      expect.objectContaining({ userId: undefined }),
    );
  });

  it('uses a specified userId override instead of the current user', async () => {
    getUserRegisteredTournaments.mockResolvedValue([
      { id: '7', status_id: 4, tournament_name: 'Season 16' },
    ]);

    await controller.getSchedules({ tournamentId: '7', userId: '99' } as any, payload());

    expect(getSchedules).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 99 }),
    );
  });

  it('passes the missingGames flag to the service', async () => {
    getUserRegisteredTournaments.mockResolvedValue([
      { id: '7', status_id: 4, tournament_name: 'Season 16' },
    ]);

    await controller.getSchedules({ tournamentId: '7', missingGames: true } as any, payload());

    expect(getSchedules).toHaveBeenCalledWith(
      expect.objectContaining({ missingGames: true }),
    );
  });

  it('includes child tournaments in the resolved ids', async () => {
    getUserRegisteredTournaments.mockResolvedValue([
      { id: '7', status_id: 4, tournament_name: 'Season 16' },
    ]);
    getChildTournaments.mockResolvedValue([{ id: 100, tournament_name: 'Playoffs' }]);

    await controller.getSchedules({ tournamentId: '7' } as any, payload());

    const call = getSchedules.mock.calls[0][0];
    expect(call.tournamentIds).toContain('7');
    expect(call.tournamentIds).toContain('100');
  });

  it('only includes ongoing (status 4) registered tournaments for default resolution', async () => {
    getUserRegisteredTournaments.mockResolvedValue([
      { id: '7', status_id: 4, tournament_name: 'Ongoing' },
      { id: '8', status_id: 2, tournament_name: 'Open' },
    ]);
    getTournamentIdsWithSchedulesForUser.mockResolvedValue(new Set([7, 8]));

    await controller.getSchedules({} as any, payload());

    const call = getSchedules.mock.calls[0][0];
    expect(call.tournamentIds).toEqual(expect.arrayContaining(['7']));
    expect(call.tournamentIds).not.toContain('8');
  });

  it('passes pagination defaults', async () => {
    getUserRegisteredTournaments.mockResolvedValue([
      { id: '7', status_id: 4, tournament_name: 'Season 16' },
    ]);

    await controller.getSchedules({ tournamentId: '7' } as any, payload());

    expect(getSchedules).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, pageSize: 20 }),
    );
  });

  it('passes custom pagination values', async () => {
    getUserRegisteredTournaments.mockResolvedValue([
      { id: '7', status_id: 4, tournament_name: 'Season 16' },
    ]);

    await controller.getSchedules({ tournamentId: '7', page: '3', pageSize: '10' } as any, payload());

    expect(getSchedules).toHaveBeenCalledWith(
      expect.objectContaining({ page: 3, pageSize: 10 }),
    );
  });
});

// ── getUpcomingSchedules ────────────────────────────────────────────

describe('ScheduleController.getUpcomingSchedules', () => {
  let controller: ScheduleController;
  let getUpcomingSchedules: jest.Mock;

  beforeEach(async () => {
    getUpcomingSchedules = jest.fn().mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ScheduleController],
      providers: [
        { provide: ScheduleService, useValue: { getUpcomingSchedules } },
        { provide: TournamentsService, useValue: {} },
      ],
    }).compile();

    controller = module.get<ScheduleController>(ScheduleController);
  });

  it('delegates to the service with parsed params', async () => {
    await controller.getUpcomingSchedules({ tournamentId: '7', days: '5', includePast: false } as any);

    expect(getUpcomingSchedules).toHaveBeenCalledWith(7, 5, false);
  });

  it('defaults includePast to false', async () => {
    await controller.getUpcomingSchedules({ tournamentId: '7', days: '30' } as any);

    expect(getUpcomingSchedules).toHaveBeenCalledWith(7, 30, false);
  });
});

// ── updateScheduleOrSubmit (POST) ───────────────────────────────────

describe('ScheduleController.updateScheduleOrSubmit', () => {
  let controller: ScheduleController;
  let updateSchedule: jest.Mock;

  beforeEach(async () => {
    updateSchedule = jest.fn().mockResolvedValue({ id: 100 });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ScheduleController],
      providers: [
        { provide: ScheduleService, useValue: { updateSchedule } },
        { provide: TournamentsService, useValue: {} },
      ],
    }).compile();

    controller = module.get<ScheduleController>(ScheduleController);
  });

  it('updates the due date when provided', async () => {
    const result = await controller.updateScheduleOrSubmit(
      { data: { id: 100, due_date: '2026-05-01', tournaments_id: 7, game_code: 'R1' } } as any,
      payload(),
    );

    expect(updateSchedule).toHaveBeenCalledWith({
      dueDate: new Date('2026-05-01'),
      scheduleId: 100,
    });
    expect(result.message).toContain('100');
  });

  it('returns undefined when no due_date is provided', async () => {
    const result = await controller.updateScheduleOrSubmit(
      { data: { id: 100, tournaments_id: 7, game_code: 'R1' } } as any,
      payload(),
    );

    expect(result).toBeUndefined();
    expect(updateSchedule).not.toHaveBeenCalled();
  });
});

// ── addSchedule (PUT) ───────────────────────────────────────────────

describe('ScheduleController.addSchedule', () => {
  let controller: ScheduleController;
  let addSchedulePlayers: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    addSchedulePlayers = jest.fn().mockResolvedValue({ id: 100 });
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ScheduleController],
      providers: [
        { provide: ScheduleService, useValue: { addSchedulePlayers } },
        { provide: TournamentsService, useValue: { isUserAdminForTournament } },
      ],
    }).compile();

    controller = module.get<ScheduleController>(ScheduleController);
  });

  it('throws 403 for a player who is not a tournament admin', async () => {
    await expect(
      controller.addSchedule(
        { data: { usa: '11', ussr: '22', t: TOURNAMENT_ID, d: new Date(), gc: 'R1', r: false } } as any,
        payload(),
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(addSchedulePlayers).not.toHaveBeenCalled();
  });

  it('throws 400 for an invalid best_of value', async () => {
    await expect(
      controller.addSchedule(
        { data: { usa: '11', ussr: '22', t: TOURNAMENT_ID, d: new Date(), gc: 'R1', r: false, best_of: 4 } } as any,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'best_of must be 1, 3, 5, 7, or null' });
  });

  it('allows a superadmin to add a schedule', async () => {
    const date = new Date('2026-05-01');
    await controller.addSchedule(
      { data: { usa: '11', ussr: '22', t: TOURNAMENT_ID, d: date, gc: 'R1', randomSides: false } } as any,
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(addSchedulePlayers).toHaveBeenCalledWith('11', '22', TOURNAMENT_ID, date, 'R1', null, false);
  });

  it('allows a tournament admin to add a schedule', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    await controller.addSchedule(
      { data: { usa: '11', ussr: '22', t: TOURNAMENT_ID, d: new Date(), gc: 'R1', r: false } } as any,
      payload({ role: USER_ROLES.TOURNAMENT_ADMIN }),
    );

    expect(addSchedulePlayers).toHaveBeenCalled();
  });

  it('passes best_of when provided as a valid value', async () => {
    await controller.addSchedule(
      { data: { usa: '11', ussr: '22', t: TOURNAMENT_ID, d: new Date(), gc: 'R1', randomSides: false, best_of: 3 } } as any,
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(addSchedulePlayers).toHaveBeenCalledWith(
      '11', '22', TOURNAMENT_ID, expect.any(Date), 'R1', 3, false,
    );
  });

  it('accepts best_of values 1, 5, and 7', async () => {
    for (const bo of [1, 5, 7]) {
      await controller.addSchedule(
        { data: { usa: '11', ussr: '22', t: TOURNAMENT_ID, d: new Date(), gc: 'R1', r: false, best_of: bo } } as any,
        payload({ role: USER_ROLES.SUPERADMIN }),
      );
    }

    expect(addSchedulePlayers).toHaveBeenCalledTimes(3);
  });
});

// ── addSchedulesBulk (PUT create-schedules-bulk) ────────────────────

describe('ScheduleController.addSchedulesBulk', () => {
  let controller: ScheduleController;
  let addSchedulePlayers: jest.Mock;
  let updateSchedulePlayers: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    addSchedulePlayers = jest.fn().mockResolvedValue({ id: 100 });
    updateSchedulePlayers = jest.fn().mockResolvedValue({ id: 100 });
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ScheduleController],
      providers: [
        { provide: ScheduleService, useValue: { addSchedulePlayers, updateSchedulePlayers } },
        { provide: TournamentsService, useValue: { isUserAdminForTournament } },
      ],
    }).compile();

    controller = module.get<ScheduleController>(ScheduleController);
  });

  it('throws 403 for a player who is not a tournament admin', async () => {
    await expect(
      controller.addSchedulesBulk(
        { data: [{ usa: '11', ussr: '22', t: TOURNAMENT_ID, d: new Date(), gc: 'R1', r: false }] } as any,
        payload(),
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('throws 400 when any item has an invalid best_of', async () => {
    await expect(
      controller.addSchedulesBulk(
        {
          data: [
            { usa: '11', ussr: '22', t: TOURNAMENT_ID, d: new Date(), gc: 'R1', r: false },
            { usa: '33', ussr: '44', t: TOURNAMENT_ID, d: new Date(), gc: 'R2', r: false, best_of: 6 },
          ],
        } as any,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('creates new schedules for items without scheduleId', async () => {
    const date = new Date('2026-05-01');
    const result = await controller.addSchedulesBulk(
      { data: [{ usa: '11', ussr: '22', t: TOURNAMENT_ID, d: date, gc: 'R1', r: false }] } as any,
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(addSchedulePlayers).toHaveBeenCalled();
    expect(updateSchedulePlayers).not.toHaveBeenCalled();
    expect(result).toHaveLength(1);
  });

  it('updates existing schedules for items with scheduleId', async () => {
    await controller.addSchedulesBulk(
      {
        data: [{ scheduleId: 100, usa: '11', ussr: '22', t: TOURNAMENT_ID, d: new Date(), gc: 'R1', randomSides: false }],
      } as any,
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(updateSchedulePlayers).toHaveBeenCalledWith(
      100, '11', '22', TOURNAMENT_ID, expect.any(Date), 'R1', false,
    );
    expect(addSchedulePlayers).not.toHaveBeenCalled();
  });

  it('processes a mix of creates and updates', async () => {
    const result = await controller.addSchedulesBulk(
      {
        data: [
          { usa: '11', ussr: '22', t: TOURNAMENT_ID, d: new Date(), gc: 'R1', r: false },
          { scheduleId: 200, usa: '33', ussr: '44', t: TOURNAMENT_ID, d: new Date(), gc: 'R2', r: false },
        ],
      } as any,
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(addSchedulePlayers).toHaveBeenCalledTimes(1);
    expect(updateSchedulePlayers).toHaveBeenCalledTimes(1);
    expect(result).toHaveLength(2);
  });
});

// ── replaceOrDeletePlayer (PATCH) ───────────────────────────────────

describe('ScheduleController.replaceOrDeletePlayer', () => {
  let controller: ScheduleController;
  let deleteSchedulePlayer: jest.Mock;
  let replaceSchedulePlayers: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    deleteSchedulePlayer = jest.fn().mockResolvedValue({ updatedUSA: { count: 1 }, updatedUSSR: { count: 0 } });
    replaceSchedulePlayers = jest.fn().mockResolvedValue({ updatedUSA: { count: 1 }, updatedUSSR: { count: 1 }, updatedStandings: { count: 1 } });
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ScheduleController],
      providers: [
        { provide: ScheduleService, useValue: { deleteSchedulePlayer, replaceSchedulePlayers } },
        { provide: TournamentsService, useValue: { isUserAdminForTournament } },
      ],
    }).compile();

    controller = module.get<ScheduleController>(ScheduleController);
  });

  it('throws 403 for a player who is not a tournament admin', async () => {
    await expect(
      controller.replaceOrDeletePlayer(
        { data: { u: 11, t: TOURNAMENT_ID } } as any,
        payload(),
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('deletes a player when u is provided', async () => {
    const result = await controller.replaceOrDeletePlayer(
      { data: { u: 11, t: TOURNAMENT_ID } } as any,
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(deleteSchedulePlayer).toHaveBeenCalledWith(11, TOURNAMENT_ID);
    expect(replaceSchedulePlayers).not.toHaveBeenCalled();
    expect(result).toContain('updatedUSA');
  });

  it('replaces players when pold and pnew are provided', async () => {
    const result = await controller.replaceOrDeletePlayer(
      { data: { pold: '11', pnew: '99', t: TOURNAMENT_ID } } as any,
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(replaceSchedulePlayers).toHaveBeenCalledWith('11', '99', TOURNAMENT_ID);
    expect(deleteSchedulePlayer).not.toHaveBeenCalled();
    expect(result).toHaveProperty('updatedUSA');
  });

  it('throws 400 when neither delete nor replace data is provided', async () => {
    await expect(
      controller.replaceOrDeletePlayer(
        { data: { t: TOURNAMENT_ID } } as any,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'Invalid request data' });
  });

  it('allows a tournament admin to replace players', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    await controller.replaceOrDeletePlayer(
      { data: { pold: '11', pnew: '99', t: TOURNAMENT_ID } } as any,
      payload({ role: USER_ROLES.TOURNAMENT_ADMIN }),
    );

    expect(replaceSchedulePlayers).toHaveBeenCalled();
  });
});

// ── deleteSchedule (DELETE :id) ─────────────────────────────────────

describe('ScheduleController.deleteSchedule', () => {
  let controller: ScheduleController;
  let deleteSchedule: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    deleteSchedule = jest.fn().mockResolvedValue({ success: true });
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ScheduleController],
      providers: [
        { provide: ScheduleService, useValue: { deleteSchedule } },
        { provide: TournamentsService, useValue: { isUserAdminForTournament } },
      ],
    }).compile();

    controller = module.get<ScheduleController>(ScheduleController);
  });

  it('throws 400 when tournamentId query param is missing', async () => {
    await expect(
      controller.deleteSchedule('100', undefined as any, payload({ role: USER_ROLES.SUPERADMIN })),
    ).rejects.toMatchObject({ status: 400, message: 'tournamentId query parameter is required' });
  });

  it('throws 403 for a player who is not a tournament admin', async () => {
    await expect(
      controller.deleteSchedule('100', String(TOURNAMENT_ID), payload()),
    ).rejects.toMatchObject({ status: 403 });
    expect(deleteSchedule).not.toHaveBeenCalled();
  });

  it('allows a superadmin to delete', async () => {
    const result = await controller.deleteSchedule(
      '100',
      String(TOURNAMENT_ID),
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(deleteSchedule).toHaveBeenCalledWith(100);
    expect(result.success).toBe(true);
    expect(result.message).toContain('100');
  });

  it('allows a tournament admin to delete', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    await controller.deleteSchedule(
      '100',
      String(TOURNAMENT_ID),
      payload({ role: USER_ROLES.TOURNAMENT_ADMIN }),
    );

    expect(deleteSchedule).toHaveBeenCalledWith(100);
  });

  it('maps "not found" errors to 404', async () => {
    deleteSchedule.mockRejectedValue(new Error('Schedule with ID 999 not found'));

    await expect(
      controller.deleteSchedule('999', String(TOURNAMENT_ID), payload({ role: USER_ROLES.SUPERADMIN })),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('maps "Cannot delete" errors to 400', async () => {
    deleteSchedule.mockRejectedValue(new Error('Cannot delete schedule with results'));

    await expect(
      controller.deleteSchedule('100', String(TOURNAMENT_ID), payload({ role: USER_ROLES.SUPERADMIN })),
    ).rejects.toMatchObject({ status: 400 });
  });
});

// ── uploadCsvSchedule (POST upload-csv) ─────────────────────────────

describe('ScheduleController.uploadCsvSchedule', () => {
  let controller: ScheduleController;
  let uploadCsvSchedule: jest.Mock;

  beforeEach(async () => {
    uploadCsvSchedule = jest.fn().mockResolvedValue({ created: 5, errors: [] });
    jest.spyOn(console, 'log').mockImplementation(() => undefined);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ScheduleController],
      providers: [
        { provide: ScheduleService, useValue: { uploadCsvSchedule } },
        { provide: TournamentsService, useValue: {} },
      ],
    }).compile();

    controller = module.get<ScheduleController>(ScheduleController);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('delegates to the service and returns the result', async () => {
    const result = await controller.uploadCsvSchedule(
      {
        data: {
          tournament: String(TOURNAMENT_ID),
          file: [
            { due_date: '2026-05-01', game_code: 'R1', usa_player_id: '11', ussr_player_id: '22' },
          ],
        },
      } as any,
      payload(),
    );

    expect(uploadCsvSchedule).toHaveBeenCalled();
    expect(result.success).toBe(true);
    expect(result.created).toBe(5);
    expect(result.message).toContain('5');
  });
});

// ── playersWithMissingGames (GET players-with-missing-games) ────────

describe('ScheduleController.playersWithMissingGames', () => {
  let controller: ScheduleController;
  let getPlayersWithMissingGames: jest.Mock;

  beforeEach(async () => {
    getPlayersWithMissingGames = jest.fn().mockResolvedValue(undefined);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ScheduleController],
      providers: [
        { provide: ScheduleService, useValue: { getPlayersWithMissingGames } },
        { provide: TournamentsService, useValue: {} },
      ],
    }).compile();

    controller = module.get<ScheduleController>(ScheduleController);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('passes the tournament id and target games to the service', async () => {
    const result = await controller.playersWithMissingGames({ tid: '7' }, payload());

    expect(getPlayersWithMissingGames).toHaveBeenCalledWith(7, 20);
    expect(result.success).toBe(true);
    expect(result.message).toBe('Missing schedule pairs created');
  });
});

// ── getHealth ───────────────────────────────────────────────────────

describe('ScheduleController.getHealth', () => {
  let controller: ScheduleController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ScheduleController],
      providers: [
        { provide: ScheduleService, useValue: {} },
        { provide: TournamentsService, useValue: {} },
      ],
    }).compile();

    controller = module.get<ScheduleController>(ScheduleController);
  });

  it('returns status, timestamp, and capabilities', () => {
    const result = controller.getHealth();

    expect(result.status).toContain('healthy');
    expect(result.timestamp).toBeDefined();
    expect(result.csvUploadSupported).toBe(true);
    expect(result.maxPayloadSize).toBe('50mb');
  });
});
