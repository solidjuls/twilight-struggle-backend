import { Test, TestingModule } from '@nestjs/testing';
import { TournamentsController } from './tournaments.controller';
import { TournamentsService } from './tournaments.service';
import { UsersService } from '../users/users.service';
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

describe('TournamentsController.getTournaments', () => {
  let controller: TournamentsController;
  let getRegisteredPlayers: jest.Mock;
  let getTournamentsById: jest.Mock;
  let getTournamentsByStatus: jest.Mock;

  beforeEach(async () => {
    getRegisteredPlayers = jest.fn().mockResolvedValue({ players: [], isAdmin: false });
    getTournamentsById = jest.fn().mockResolvedValue([]);
    getTournamentsByStatus = jest.fn().mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        {
          provide: TournamentsService,
          useValue: { getRegisteredPlayers, getTournamentsById, getTournamentsByStatus },
        },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('returns registered players when id and players=true are provided', async () => {
    const players = [{ name: 'Alice' }];
    getRegisteredPlayers.mockResolvedValue({ players, isAdmin: false });

    const result = await controller.getTournaments({ id: '7', players: 'true' } as any, payload());

    expect(result).toEqual(players);
    expect(getRegisteredPlayers).toHaveBeenCalledWith(7, USER_ROLES.PLAYER, '5');
  });

  it('returns tournaments by id when only id is provided', async () => {
    const tournaments = [{ id: '7', tournament_name: 'Test' }];
    getTournamentsById.mockResolvedValue(tournaments);

    const result = await controller.getTournaments({ id: '7' } as any);

    expect(result).toEqual(tournaments);
    expect(getTournamentsById).toHaveBeenCalledWith(['7']);
  });

  it('splits comma-separated ids', async () => {
    await controller.getTournaments({ id: '1,2,3' } as any);

    expect(getTournamentsById).toHaveBeenCalledWith(['1', '2', '3']);
  });

  it('returns tournaments by status when only status is provided', async () => {
    const tournaments = [{ id: '1', status_id: 4 }];
    getTournamentsByStatus.mockResolvedValue(tournaments);

    const result = await controller.getTournaments({ status: '4' } as any);

    expect(result).toEqual(tournaments);
    expect(getTournamentsByStatus).toHaveBeenCalledWith(['4']);
  });

  it('returns an empty array when no query params are provided', async () => {
    const result = await controller.getTournaments({} as any);

    expect(result).toEqual([]);
  });
});

describe('TournamentsController.updateTournamentOrRegister', () => {
  let controller: TournamentsController;
  let registerForTournament: jest.Mock;
  let updateTournament: jest.Mock;

  beforeEach(async () => {
    registerForTournament = jest.fn().mockResolvedValue({ userId: BigInt(5), tournamentId: TOURNAMENT_ID });
    updateTournament = jest.fn().mockResolvedValue({ id: TOURNAMENT_ID });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        {
          provide: TournamentsService,
          useValue: { registerForTournament, updateTournament },
        },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('registers the current user when id is provided without userId', async () => {
    const result = await controller.updateTournamentOrRegister({ id: TOURNAMENT_ID }, payload());

    expect(registerForTournament).toHaveBeenCalledWith(TOURNAMENT_ID, '5');
    expect(result.userId).toBe('5');
  });

  it('registers the specified userId when provided', async () => {
    const result = await controller.updateTournamentOrRegister(
      { id: TOURNAMENT_ID, userId: '99' },
      payload(),
    );

    expect(registerForTournament).toHaveBeenCalledWith(TOURNAMENT_ID, '99');
    expect(result.userId).toBe('5');
  });

  it('updates tournament status when id and status are provided but user has no id', async () => {
    const result = await controller.updateTournamentOrRegister(
      { id: TOURNAMENT_ID, status: 4 },
      { ...payload(), id: undefined } as unknown as JwtPayloadDto,
    );

    expect(updateTournament).toHaveBeenCalledWith(TOURNAMENT_ID, 4);
    expect(result).toEqual({ id: TOURNAMENT_ID });
  });

  it('throws 400 when neither registration nor status update params are present', async () => {
    await expect(
      controller.updateTournamentOrRegister({}, payload()),
    ).rejects.toMatchObject({ status: 400, message: 'Missing required parameters' });
  });
});

describe('TournamentsController.updateTournamentFull', () => {
  let controller: TournamentsController;
  let updateTournamentFull: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    updateTournamentFull = jest.fn().mockResolvedValue({ id: TOURNAMENT_ID });
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        {
          provide: TournamentsService,
          useValue: { updateTournamentFull, isUserAdminForTournament },
        },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 400 when id is missing', async () => {
    await expect(
      controller.updateTournamentFull({} as any, payload({ role: USER_ROLES.SUPERADMIN })),
    ).rejects.toMatchObject({ status: 400, message: 'Missing tournament ID' });
  });

  it('throws 403 for a player who is not a tournament admin', async () => {
    await expect(
      controller.updateTournamentFull({ id: TOURNAMENT_ID } as any, payload()),
    ).rejects.toMatchObject({ status: 403, message: 'Insufficient permissions' });
    expect(updateTournamentFull).not.toHaveBeenCalled();
  });

  it('allows a superadmin to update without checking tournament admin', async () => {
    await controller.updateTournamentFull(
      { id: TOURNAMENT_ID, tournamentName: 'Renamed' } as any,
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(isUserAdminForTournament).not.toHaveBeenCalled();
    expect(updateTournamentFull).toHaveBeenCalled();
  });

  it('allows a tournament admin to update', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    await controller.updateTournamentFull(
      { id: TOURNAMENT_ID, tournamentName: 'Renamed' } as any,
      payload({ role: USER_ROLES.TOURNAMENT_ADMIN }),
    );

    expect(updateTournamentFull).toHaveBeenCalled();
  });

  it('passes only the provided fields to the service', async () => {
    await controller.updateTournamentFull(
      { id: TOURNAMENT_ID, description: 'New desc' } as any,
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    const call = updateTournamentFull.mock.calls[0];
    expect(call[0]).toBe(TOURNAMENT_ID);
    expect(call[1]).toEqual({ description: 'New desc' });
  });
});

describe('TournamentsController.createTournament', () => {
  let controller: TournamentsController;
  let createTournament: jest.Mock;

  beforeEach(async () => {
    createTournament = jest.fn().mockResolvedValue({ id: 1 });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        { provide: TournamentsService, useValue: { createTournament } },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 403 for a non-superadmin', async () => {
    await expect(
      controller.createTournament(
        { tournamentName: 'Test', status: 1 } as any,
        payload({ role: USER_ROLES.TOURNAMENT_ADMIN }),
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(createTournament).not.toHaveBeenCalled();
  });

  it('throws 403 for a player', async () => {
    await expect(
      controller.createTournament(
        { tournamentName: 'Test', status: 1 } as any,
        payload(),
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('throws 400 when tournamentName is missing', async () => {
    await expect(
      controller.createTournament(
        { status: 1 } as any,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'Missing name or status in request body' });
  });

  it('throws 400 when status is missing', async () => {
    await expect(
      controller.createTournament(
        { tournamentName: 'Test' } as any,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'Missing name or status in request body' });
  });

  it('creates a tournament as superadmin', async () => {
    await controller.createTournament(
      { tournamentName: 'Test', status: 2, waitlist: true, admins: 10 } as any,
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(createTournament).toHaveBeenCalledWith(
      expect.objectContaining({ tournamentName: 'Test', status: 2, waitlist: true, admins: 10 }),
    );
  });
});

describe('TournamentsController.deleteTournament', () => {
  let controller: TournamentsController;
  let deleteTournament: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    deleteTournament = jest.fn().mockResolvedValue({ id: TOURNAMENT_ID });
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        { provide: TournamentsService, useValue: { deleteTournament, isUserAdminForTournament } },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 403 for a player who is not a tournament admin', async () => {
    await expect(
      controller.deleteTournament(String(TOURNAMENT_ID), payload()),
    ).rejects.toMatchObject({ status: 403 });
    expect(deleteTournament).not.toHaveBeenCalled();
  });

  it('allows a superadmin to delete', async () => {
    const result = await controller.deleteTournament(
      String(TOURNAMENT_ID),
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(result).toEqual({ id: TOURNAMENT_ID });
    expect(deleteTournament).toHaveBeenCalledWith(String(TOURNAMENT_ID));
  });

  it('allows a tournament admin to delete', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    const result = await controller.deleteTournament(
      String(TOURNAMENT_ID),
      payload({ role: USER_ROLES.TOURNAMENT_ADMIN }),
    );

    expect(result).toEqual({ id: TOURNAMENT_ID });
  });
});

describe('TournamentsController.unregisterFromTournament', () => {
  let controller: TournamentsController;
  let unregisterByRegistrationId: jest.Mock;
  let unregisterByUserId: jest.Mock;

  beforeEach(async () => {
    unregisterByRegistrationId = jest.fn().mockResolvedValue({ count: 1 });
    unregisterByUserId = jest.fn().mockResolvedValue({ count: 1 });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        {
          provide: TournamentsService,
          useValue: { unregisterByRegistrationId, unregisterByUserId },
        },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('unregisters by registration id when regId is provided', async () => {
    const result = await controller.unregisterFromTournament(
      String(TOURNAMENT_ID),
      { regId: '42' },
      payload(),
    );

    expect(unregisterByRegistrationId).toHaveBeenCalledWith(TOURNAMENT_ID, '42');
    expect(unregisterByUserId).not.toHaveBeenCalled();
    expect(result.message).toBe('Successfully unregistered from tournament');
  });

  it('unregisters by the current user id when no regId or userId is provided', async () => {
    await controller.unregisterFromTournament(String(TOURNAMENT_ID), {}, payload());

    expect(unregisterByUserId).toHaveBeenCalledWith(TOURNAMENT_ID, '5');
  });

  it('unregisters by a specified userId in the body', async () => {
    await controller.unregisterFromTournament(
      String(TOURNAMENT_ID),
      { userId: '99' },
      payload(),
    );

    expect(unregisterByUserId).toHaveBeenCalledWith(TOURNAMENT_ID, '99');
  });
});

describe('TournamentsController.forfeitPlayer', () => {
  let controller: TournamentsController;
  let forfeitPlayer: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    forfeitPlayer = jest.fn().mockResolvedValue(undefined);
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        { provide: TournamentsService, useValue: { forfeitPlayer, isUserAdminForTournament } },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 403 for a player who is not a tournament admin', async () => {
    await expect(
      controller.forfeitPlayer(String(TOURNAMENT_ID), { registrationId: 1 }, payload()),
    ).rejects.toMatchObject({ status: 403 });
    expect(forfeitPlayer).not.toHaveBeenCalled();
  });

  it('throws 400 when registrationId is missing', async () => {
    await expect(
      controller.forfeitPlayer(
        String(TOURNAMENT_ID),
        {} as any,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'Registration ID is required' });
  });

  it('allows a superadmin to forfeit a player', async () => {
    const result = await controller.forfeitPlayer(
      String(TOURNAMENT_ID),
      { registrationId: 1 },
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(forfeitPlayer).toHaveBeenCalledWith(TOURNAMENT_ID, 1);
    expect(result.message).toBe('Player has been forfeited from the tournament');
  });

  it('allows a tournament admin to forfeit a player', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    await controller.forfeitPlayer(
      String(TOURNAMENT_ID),
      { registrationId: 1 },
      payload({ role: USER_ROLES.TOURNAMENT_ADMIN }),
    );

    expect(forfeitPlayer).toHaveBeenCalledWith(TOURNAMENT_ID, 1);
  });
});

describe('TournamentsController.addTournamentAdmin', () => {
  let controller: TournamentsController;
  let addTournamentAdmin: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    addTournamentAdmin = jest.fn().mockResolvedValue({});
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        {
          provide: TournamentsService,
          useValue: { addTournamentAdmin, isUserAdminForTournament },
        },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 403 for a non-admin user', async () => {
    await expect(
      controller.addTournamentAdmin(
        String(TOURNAMENT_ID),
        { userId: '10' } as any,
        payload(),
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(addTournamentAdmin).not.toHaveBeenCalled();
  });

  it('throws 400 when userId is missing', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    await expect(
      controller.addTournamentAdmin(
        String(TOURNAMENT_ID),
        {} as any,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'User ID is required' });
  });

  it('adds the admin when the caller is a tournament admin', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    const result = await controller.addTournamentAdmin(
      String(TOURNAMENT_ID),
      { userId: '10' } as any,
      payload({ role: USER_ROLES.TOURNAMENT_ADMIN }),
    );

    expect(addTournamentAdmin).toHaveBeenCalledWith(TOURNAMENT_ID, '10');
    expect(result.message).toBe('Successfully added tournament admin');
  });
});

describe('TournamentsController.removeTournamentAdmin', () => {
  let controller: TournamentsController;
  let removeTournamentAdmin: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    removeTournamentAdmin = jest.fn().mockResolvedValue({ count: 1 });
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        {
          provide: TournamentsService,
          useValue: { removeTournamentAdmin, isUserAdminForTournament },
        },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 403 for a non-admin user', async () => {
    await expect(
      controller.removeTournamentAdmin(
        String(TOURNAMENT_ID),
        { userId: '10' } as any,
        payload(),
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(removeTournamentAdmin).not.toHaveBeenCalled();
  });

  it('throws 400 when userId is missing', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    await expect(
      controller.removeTournamentAdmin(
        String(TOURNAMENT_ID),
        {} as any,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'User ID is required' });
  });

  it('removes the admin when the caller is authorized', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    const result = await controller.removeTournamentAdmin(
      String(TOURNAMENT_ID),
      { userId: '10' } as any,
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(removeTournamentAdmin).toHaveBeenCalledWith(TOURNAMENT_ID, '10');
    expect(result.message).toBe('Successfully removed tournament admin');
  });
});

describe('TournamentsController.getWaitlistPlayers', () => {
  let controller: TournamentsController;
  let getWaitlistPlayers: jest.Mock;

  beforeEach(async () => {
    getWaitlistPlayers = jest.fn().mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        { provide: TournamentsService, useValue: { getWaitlistPlayers } },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('treats a token that carries no role as a player, never as a site admin', async () => {
    await controller.getWaitlistPlayers(String(TOURNAMENT_ID), {
      ...payload(),
      role: undefined,
    } as unknown as JwtPayloadDto);

    expect(getWaitlistPlayers).toHaveBeenCalledWith(TOURNAMENT_ID, USER_ROLES.PLAYER, '5');
  });

  it('passes the role the token carries', async () => {
    await controller.getWaitlistPlayers(String(TOURNAMENT_ID), payload({ role: USER_ROLES.SUPERADMIN }));

    expect(getWaitlistPlayers).toHaveBeenCalledWith(TOURNAMENT_ID, USER_ROLES.SUPERADMIN, '5');
  });
});

describe('TournamentsController.addToWaitlist', () => {
  let controller: TournamentsController;
  let addToWaitlist: jest.Mock;

  beforeEach(async () => {
    addToWaitlist = jest.fn().mockResolvedValue({});

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        { provide: TournamentsService, useValue: { addToWaitlist } },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('adds the current user when no userId is in the body', async () => {
    const result = await controller.addToWaitlist(String(TOURNAMENT_ID), {}, payload());

    expect(addToWaitlist).toHaveBeenCalledWith(TOURNAMENT_ID, '5');
    expect(result.message).toBe('Successfully added to waitlist');
  });

  it('adds the specified userId from the body', async () => {
    await controller.addToWaitlist(String(TOURNAMENT_ID), { userId: '99' }, payload());

    expect(addToWaitlist).toHaveBeenCalledWith(TOURNAMENT_ID, '99');
  });

  it('throws 400 when no userId can be resolved', async () => {
    await expect(
      controller.addToWaitlist(String(TOURNAMENT_ID), {}, { ...payload(), id: undefined } as any),
    ).rejects.toMatchObject({ status: 400, message: 'User ID is required' });
  });
});

describe('TournamentsController.removeFromWaitlist', () => {
  let controller: TournamentsController;
  let removeFromWaitlistById: jest.Mock;
  let removeFromWaitlist: jest.Mock;

  beforeEach(async () => {
    removeFromWaitlistById = jest.fn().mockResolvedValue({});
    removeFromWaitlist = jest.fn().mockResolvedValue({});

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        {
          provide: TournamentsService,
          useValue: { removeFromWaitlistById, removeFromWaitlist },
        },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('removes by waitlistId when provided', async () => {
    await controller.removeFromWaitlist(
      String(TOURNAMENT_ID),
      { waitlistId: '42' },
      payload(),
    );

    expect(removeFromWaitlistById).toHaveBeenCalledWith(TOURNAMENT_ID, '42');
    expect(removeFromWaitlist).not.toHaveBeenCalled();
  });

  it('removes by the current user id when no userId or waitlistId is provided', async () => {
    await controller.removeFromWaitlist(String(TOURNAMENT_ID), {}, payload());

    expect(removeFromWaitlist).toHaveBeenCalledWith(TOURNAMENT_ID, '5');
  });

  it('removes by a specified userId in the body', async () => {
    await controller.removeFromWaitlist(
      String(TOURNAMENT_ID),
      { userId: '99' },
      payload(),
    );

    expect(removeFromWaitlist).toHaveBeenCalledWith(TOURNAMENT_ID, '99');
  });

  it('throws 400 when no userId or waitlistId can be resolved', async () => {
    await expect(
      controller.removeFromWaitlist(
        String(TOURNAMENT_ID),
        {},
        { ...payload(), id: undefined } as any,
      ),
    ).rejects.toMatchObject({ status: 400, message: 'User ID or waitlist ID is required' });
  });
});

describe('TournamentsController.toggleWaitlist', () => {
  let controller: TournamentsController;
  let toggleWaitlist: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    toggleWaitlist = jest.fn().mockResolvedValue({ id: TOURNAMENT_ID, waitlist: true });
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        {
          provide: TournamentsService,
          useValue: { toggleWaitlist, isUserAdminForTournament },
        },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 403 for a non-admin user', async () => {
    await expect(
      controller.toggleWaitlist(String(TOURNAMENT_ID), payload()),
    ).rejects.toMatchObject({ status: 403 });
    expect(toggleWaitlist).not.toHaveBeenCalled();
  });

  it('toggles the waitlist for a tournament admin', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    const result = await controller.toggleWaitlist(
      String(TOURNAMENT_ID),
      payload({ role: USER_ROLES.TOURNAMENT_ADMIN }),
    );

    expect(toggleWaitlist).toHaveBeenCalledWith(TOURNAMENT_ID);
    expect(result.success).toBe(true);
    expect(result.message).toContain('enabled');
  });
});

describe('TournamentsController.updateTournamentStatus', () => {
  let controller: TournamentsController;
  let updateTournamentStatus: jest.Mock;

  beforeEach(async () => {
    updateTournamentStatus = jest.fn().mockResolvedValue({ success: true });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        { provide: TournamentsService, useValue: { updateTournamentStatus } },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 400 when tournamentId is missing', async () => {
    await expect(
      controller.updateTournamentStatus({ status: 4 } as any, payload()),
    ).rejects.toMatchObject({ status: 400, message: 'Tournament ID and status are required' });
  });

  it('throws 400 when status is missing', async () => {
    await expect(
      controller.updateTournamentStatus({ tournamentId: TOURNAMENT_ID } as any, payload()),
    ).rejects.toMatchObject({ status: 400, message: 'Tournament ID and status are required' });
  });

  it('throws 400 for an invalid status value', async () => {
    await expect(
      controller.updateTournamentStatus(
        { tournamentId: TOURNAMENT_ID, status: 99 } as any,
        payload(),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'Invalid status value. Must be 2, 3, 4, or 5' });
  });

  it('calls the service for a valid status', async () => {
    const user = payload({ role: USER_ROLES.SUPERADMIN });
    await controller.updateTournamentStatus(
      { tournamentId: TOURNAMENT_ID, status: 4 } as any,
      user,
    );

    expect(updateTournamentStatus).toHaveBeenCalledWith(TOURNAMENT_ID, 4, user);
  });
});

describe('TournamentsController.bulkRegisterUsers', () => {
  let controller: TournamentsController;
  let bulkRegisterRandomUsers: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    bulkRegisterRandomUsers = jest.fn().mockResolvedValue({ successCount: 10 });
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        {
          provide: TournamentsService,
          useValue: { bulkRegisterRandomUsers, isUserAdminForTournament },
        },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 403 for a player who is not a tournament admin', async () => {
    await expect(
      controller.bulkRegisterUsers(String(TOURNAMENT_ID), payload()),
    ).rejects.toMatchObject({ status: 403 });
    expect(bulkRegisterRandomUsers).not.toHaveBeenCalled();
  });

  it('throws 400 for an invalid tournament id', async () => {
    await expect(
      controller.bulkRegisterUsers('abc', payload({ role: USER_ROLES.SUPERADMIN })),
    ).rejects.toMatchObject({ status: 400, message: 'Invalid tournament ID' });
  });

  it('allows a superadmin to bulk register', async () => {
    const user = payload({ role: USER_ROLES.SUPERADMIN });
    const result = await controller.bulkRegisterUsers(String(TOURNAMENT_ID), user);

    expect(bulkRegisterRandomUsers).toHaveBeenCalledWith(TOURNAMENT_ID, user);
    expect(result.success).toBe(true);
  });

  it('allows a tournament admin to bulk register', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    const user = payload({ role: USER_ROLES.TOURNAMENT_ADMIN });
    await controller.bulkRegisterUsers(String(TOURNAMENT_ID), user);

    expect(bulkRegisterRandomUsers).toHaveBeenCalled();
  });
});

describe('TournamentsController.generateRandomSchedule', () => {
  let controller: TournamentsController;
  let generateRandomSchedule: jest.Mock;

  beforeEach(async () => {
    generateRandomSchedule = jest.fn().mockResolvedValue({ totalSchedules: 10 });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        { provide: TournamentsService, useValue: { generateRandomSchedule } },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 400 for an invalid tournament id', async () => {
    await expect(
      controller.generateRandomSchedule('abc', payload()),
    ).rejects.toMatchObject({ status: 400, message: 'Invalid tournament ID' });
  });

  it('calls the service with the parsed id and user', async () => {
    const user = payload({ role: USER_ROLES.SUPERADMIN });
    const result = await controller.generateRandomSchedule(String(TOURNAMENT_ID), user);

    expect(generateRandomSchedule).toHaveBeenCalledWith(TOURNAMENT_ID, user);
    expect(result.success).toBe(true);
  });
});

describe('TournamentsController.getGameResultsForTextGeneration', () => {
  let controller: TournamentsController;
  let getGameResultsForTextGeneration: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    getGameResultsForTextGeneration = jest.fn().mockResolvedValue([]);
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        {
          provide: TournamentsService,
          useValue: { getGameResultsForTextGeneration, isUserAdminForTournament },
        },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 400 when startDate is missing', async () => {
    await expect(
      controller.getGameResultsForTextGeneration(
        undefined as any,
        '2026-01-01',
        String(TOURNAMENT_ID),
        undefined,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({
      status: 400,
      message: 'startDate, endDate and tournamentId query parameters are required',
    });
  });

  it('throws 400 when endDate is missing', async () => {
    await expect(
      controller.getGameResultsForTextGeneration(
        '2026-01-01',
        undefined as any,
        String(TOURNAMENT_ID),
        undefined,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({
      status: 400,
      message: 'startDate, endDate and tournamentId query parameters are required',
    });
  });

  it('throws 400 when tournamentId is missing', async () => {
    await expect(
      controller.getGameResultsForTextGeneration(
        '2026-01-01',
        '2026-01-31',
        undefined as any,
        undefined,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({
      status: 400,
      message: 'startDate, endDate and tournamentId query parameters are required',
    });
  });

  it('throws 400 for an invalid date format', async () => {
    await expect(
      controller.getGameResultsForTextGeneration(
        'not-a-date',
        '2026-01-31',
        String(TOURNAMENT_ID),
        undefined,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'Invalid date format' });
  });

  it('throws 400 for an invalid video value', async () => {
    await expect(
      controller.getGameResultsForTextGeneration(
        '2026-01-01',
        '2026-01-31',
        String(TOURNAMENT_ID),
        'yes',
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'video must be 0 or 1' });
  });

  it('throws 403 for a player who is not admin of the tournament', async () => {
    await expect(
      controller.getGameResultsForTextGeneration(
        '2026-01-01',
        '2026-01-31',
        String(TOURNAMENT_ID),
        undefined,
        payload(),
      ),
    ).rejects.toMatchObject({ status: 403, message: 'You are not admin of this tournament' });
  });

  it('allows a superadmin even when not a tournament admin', async () => {
    isUserAdminForTournament.mockResolvedValue(false);

    await controller.getGameResultsForTextGeneration(
      '2026-01-01',
      '2026-01-31',
      String(TOURNAMENT_ID),
      undefined,
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(getGameResultsForTextGeneration).toHaveBeenCalled();
  });

  it('allows a tournament admin', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    await controller.getGameResultsForTextGeneration(
      '2026-01-01',
      '2026-01-31',
      String(TOURNAMENT_ID),
      undefined,
      payload({ role: USER_ROLES.TOURNAMENT_ADMIN }),
    );

    expect(getGameResultsForTextGeneration).toHaveBeenCalled();
  });

  it('passes video=true when video=1', async () => {
    await controller.getGameResultsForTextGeneration(
      '2026-01-01',
      '2026-01-31',
      String(TOURNAMENT_ID),
      '1',
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(getGameResultsForTextGeneration).toHaveBeenCalledWith(
      expect.any(Date),
      expect.any(Date),
      TOURNAMENT_ID,
      true,
    );
  });

  it('passes video=false when video=0', async () => {
    await controller.getGameResultsForTextGeneration(
      '2026-01-01',
      '2026-01-31',
      String(TOURNAMENT_ID),
      '0',
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(getGameResultsForTextGeneration).toHaveBeenCalledWith(
      expect.any(Date),
      expect.any(Date),
      TOURNAMENT_ID,
      false,
    );
  });
});

describe('TournamentsController.getPlayersRatings', () => {
  let controller: TournamentsController;
  let getUserRating: jest.Mock;

  beforeEach(async () => {
    getUserRating = jest.fn().mockResolvedValue(1500);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        { provide: TournamentsService, useValue: {} },
        { provide: UsersService, useValue: { getUserRating } },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 400 when userIds is missing', async () => {
    await expect(
      controller.getPlayersRatings({} as any),
    ).rejects.toMatchObject({ status: 400, message: 'userIds array is required' });
  });

  it('throws 400 when userIds is not an array', async () => {
    await expect(
      controller.getPlayersRatings({ userIds: 'not-array' } as any),
    ).rejects.toMatchObject({ status: 400, message: 'userIds array is required' });
  });

  it('returns ratings for each userId', async () => {
    getUserRating.mockResolvedValue(1500);

    const result = await controller.getPlayersRatings({ userIds: ['1', '2'] });

    expect(result).toEqual([
      { userId: '1', rating: 1500 },
      { userId: '2', rating: 1500 },
    ]);
  });

  it('returns null rating when user has no rating', async () => {
    getUserRating.mockResolvedValue(null);

    const result = await controller.getPlayersRatings({ userIds: ['1'] });

    expect(result).toEqual([{ userId: '1', rating: null }]);
  });
});

describe('TournamentsController.getHealth', () => {
  let controller: TournamentsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        { provide: TournamentsService, useValue: {} },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('returns status ok with service name', () => {
    const result = controller.getHealth();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('tournaments');
    expect(result.timestamp).toBeDefined();
  });
});

describe('TournamentsController.migrateRegistrationUserIds', () => {
  let controller: TournamentsController;
  let migrateRegistrationUserIds: jest.Mock;

  beforeEach(async () => {
    migrateRegistrationUserIds = jest.fn().mockResolvedValue({ totalRows: 0, updatedRows: 0 });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        { provide: TournamentsService, useValue: { migrateRegistrationUserIds } },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 403 for a non-superadmin', async () => {
    await expect(
      controller.migrateRegistrationUserIds(payload({ role: USER_ROLES.TOURNAMENT_ADMIN })),
    ).rejects.toMatchObject({ status: 403, message: 'Only superadmins can run migrations' });
    expect(migrateRegistrationUserIds).not.toHaveBeenCalled();
  });

  it('throws 403 for a player', async () => {
    await expect(
      controller.migrateRegistrationUserIds(payload()),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('runs the migration for a superadmin', async () => {
    const result = await controller.migrateRegistrationUserIds(
      payload({ role: USER_ROLES.SUPERADMIN }),
    );

    expect(migrateRegistrationUserIds).toHaveBeenCalled();
    expect(result.success).toBe(true);
    expect(result.message).toBe('Migration completed');
  });
});

describe('TournamentsController.createSubtournament', () => {
  let controller: TournamentsController;
  let createSubtournament: jest.Mock;
  let isUserAdminForTournament: jest.Mock;

  beforeEach(async () => {
    createSubtournament = jest.fn().mockResolvedValue({
      id: 100,
      tournament_name: 'Playoffs',
      parent_id: TOURNAMENT_ID,
      type: 'playoff',
      description: null,
      starting_date: null,
    });
    isUserAdminForTournament = jest.fn().mockResolvedValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        {
          provide: TournamentsService,
          useValue: { createSubtournament, isUserAdminForTournament },
        },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();

    controller = module.get<TournamentsController>(TournamentsController);
  });

  it('throws 400 for an invalid tournament id', async () => {
    await expect(
      controller.createSubtournament(
        'abc',
        { tournamentName: 'Playoffs' } as any,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'Invalid tournament ID' });
  });

  it('throws 400 when tournamentName is missing', async () => {
    await expect(
      controller.createSubtournament(
        String(TOURNAMENT_ID),
        {} as any,
        payload({ role: USER_ROLES.SUPERADMIN }),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'Tournament name is required' });
  });

  it('throws 403 for a non-admin user', async () => {
    await expect(
      controller.createSubtournament(
        String(TOURNAMENT_ID),
        { tournamentName: 'Playoffs' } as any,
        payload(),
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(createSubtournament).not.toHaveBeenCalled();
  });

  it('creates a subtournament for a tournament admin', async () => {
    isUserAdminForTournament.mockResolvedValue(true);

    const result = await controller.createSubtournament(
      String(TOURNAMENT_ID),
      { tournamentName: 'Playoffs' } as any,
      payload({ role: USER_ROLES.TOURNAMENT_ADMIN }),
    );

    expect(createSubtournament).toHaveBeenCalledWith(TOURNAMENT_ID, expect.objectContaining({
      tournamentName: 'Playoffs',
    }));
    expect(result.success).toBe(true);
    expect(result.subtournament.id).toBe(100);
    expect(result.subtournament.parentId).toBe(TOURNAMENT_ID);
  });
});
