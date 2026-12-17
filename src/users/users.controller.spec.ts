import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { RecaptchaService } from '../recaptcha/recaptcha.service';
import { JwtPayloadDto } from '../auth/dto/auth.dto';
import { USER_ROLES } from '../auth/decorators/auth.decorators';

const USER_ID = '42';

const payload = (overrides: Partial<JwtPayloadDto> = {}): JwtPayloadDto => ({
  mail: 'player@example.com',
  name: 'Ada Lovelace',
  role: USER_ROLES.PLAYER,
  id: USER_ID,
  ...overrides,
});

// ── getUsers ────────────────────────────────────────────────────────

describe('UsersController.getUsers', () => {
  let controller: UsersController;
  let getAllUsers: jest.Mock;
  let getUsersByTournament: jest.Mock;

  beforeEach(async () => {
    getAllUsers = jest.fn().mockResolvedValue({ users: [], total: 0 });
    getUsersByTournament = jest.fn().mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: { getAllUsers, getUsersByTournament } },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('delegates to getAllUsers when no tournamentId is given', async () => {
    await controller.getUsers({});

    expect(getAllUsers).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, pageSize: 50 }),
    );
    expect(getUsersByTournament).not.toHaveBeenCalled();
  });

  it('delegates to getUsersByTournament when tournamentId is given', async () => {
    await controller.getUsers({ tournamentId: '7' });

    expect(getUsersByTournament).toHaveBeenCalledWith('7');
    expect(getAllUsers).not.toHaveBeenCalled();
  });

  it('includes email only for superadmins', async () => {
    await controller.getUsers({ includeEmail: 'true' }, payload({ role: USER_ROLES.SUPERADMIN }));

    expect(getAllUsers).toHaveBeenCalledWith(
      expect.objectContaining({ includeEmail: true }),
    );
  });

  it('includes email only for tournament admins', async () => {
    await controller.getUsers({ includeEmail: 'true' }, payload({ role: USER_ROLES.TOURNAMENT_ADMIN }));

    expect(getAllUsers).toHaveBeenCalledWith(
      expect.objectContaining({ includeEmail: true }),
    );
  });

  it('strips email for regular players even when requested', async () => {
    await controller.getUsers({ includeEmail: 'true' }, payload({ role: USER_ROLES.PLAYER }));

    expect(getAllUsers).toHaveBeenCalledWith(
      expect.objectContaining({ includeEmail: false }),
    );
  });

  it('strips email when no user is present (public request)', async () => {
    await controller.getUsers({ includeEmail: 'true' }, undefined);

    const arg = getAllUsers.mock.calls[0][0];
    expect(arg.includeEmail).toBeFalsy();
  });

  it('accepts legacy query params t, p, pso', async () => {
    await controller.getUsers({ t: '5', p: '2', pso: '10' } as any);

    expect(getUsersByTournament).toHaveBeenCalledWith('5');
  });
});

// ── getUserById ─────────────────────────────────────────────────────

describe('UsersController.getUserById', () => {
  let controller: UsersController;
  let getUserById: jest.Mock;

  beforeEach(async () => {
    getUserById = jest.fn().mockResolvedValue({ id: '42', firstName: 'Ada' });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: { getUserById } },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('returns the user data when found', async () => {
    const result = await controller.getUserById('42');

    expect(result).toEqual({ id: '42', firstName: 'Ada' });
  });

  it('throws 404 when the user does not exist', async () => {
    getUserById.mockResolvedValue(null);

    await expect(controller.getUserById('999')).rejects.toMatchObject({
      status: 404,
      message: 'User not found',
    });
  });
});

// ── updateUser ──────────────────────────────────────────────────────

describe('UsersController.updateUser', () => {
  let controller: UsersController;
  let updateUser: jest.Mock;

  const profile = { firstName: 'Ada', lastName: 'Lovelace' };

  beforeEach(async () => {
    updateUser = jest.fn().mockResolvedValue({ success: true });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: { updateUser } },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('passes the JWT user id, not any id from the body', async () => {
    await controller.updateUser(profile, payload({ id: '42' }));

    expect(updateUser).toHaveBeenCalledWith('42', profile);
  });

  it('returns a success message on success', async () => {
    const result = await controller.updateUser(profile, payload());

    expect(result).toEqual({ message: 'User updated successfully' });
  });

  it('throws 400 when the service reports failure', async () => {
    updateUser.mockResolvedValue({ success: false, error: 'No such user' });

    await expect(controller.updateUser(profile, payload())).rejects.toMatchObject({
      status: 400,
      message: 'No such user',
    });
  });
});

// ── createUser ──────────────────────────────────────────────────────

describe('UsersController.createUser', () => {
  let controller: UsersController;
  let createUser: jest.Mock;
  let verify: jest.Mock;

  const newUser = {
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    password: 'secret123',
    recaptchaToken: 'test-token',
  };

  beforeEach(async () => {
    createUser = jest.fn().mockResolvedValue({ success: true });
    verify = jest.fn().mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: { createUser } },
        { provide: RecaptchaService, useValue: { verify } },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('verifies the recaptcha token before creating the user', async () => {
    await controller.createUser(newUser as any);

    expect(verify).toHaveBeenCalledWith('test-token');
    expect(createUser).toHaveBeenCalled();
  });

  it('returns a success message on success', async () => {
    const result = await controller.createUser(newUser as any);

    expect(result).toEqual({ message: 'User created successfully' });
  });

  it('throws 400 when the service reports failure', async () => {
    createUser.mockResolvedValue({ success: false, error: 'Email already in use' });

    await expect(controller.createUser(newUser as any)).rejects.toMatchObject({
      status: 400,
      message: 'Email already in use',
    });
  });

  it('propagates the recaptcha failure', async () => {
    verify.mockRejectedValue(new Error('Invalid recaptcha'));

    await expect(controller.createUser(newUser as any)).rejects.toThrow('Invalid recaptcha');
    expect(createUser).not.toHaveBeenCalled();
  });
});

// ── updatePassword ──────────────────────────────────────────────────

describe('UsersController.updatePassword', () => {
  let controller: UsersController;
  let updatePassword: jest.Mock;

  const passwords = {
    currentPassword: 'old',
    newPassword: 'new',
    confirmPassword: 'new',
  };

  beforeEach(async () => {
    updatePassword = jest.fn().mockResolvedValue({ success: true });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: { updatePassword } },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('passes the JWT user id to the service', async () => {
    await controller.updatePassword(passwords, payload({ id: '42' }));

    expect(updatePassword).toHaveBeenCalledWith('42', passwords);
  });

  it('returns a success message on success', async () => {
    const result = await controller.updatePassword(passwords, payload());

    expect(result).toEqual({ message: 'Password updated successfully' });
  });

  it('throws 400 when the current password is wrong', async () => {
    updatePassword.mockResolvedValue({ success: false, error: 'Current password is incorrect' });

    await expect(controller.updatePassword(passwords, payload())).rejects.toMatchObject({
      status: 400,
      message: 'Current password is incorrect',
    });
  });
});

// ── banUser ─────────────────────────────────────────────────────────

describe('UsersController.banUser', () => {
  let controller: UsersController;
  let banUser: jest.Mock;

  beforeEach(async () => {
    banUser = jest.fn().mockResolvedValue({ success: true });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: { banUser } },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('allows a superadmin to ban a user', async () => {
    const result = await controller.banUser('99', { banned: true }, payload({ role: USER_ROLES.SUPERADMIN }));

    expect(result).toEqual({ message: 'User banned successfully' });
    expect(banUser).toHaveBeenCalledWith('99', true);
  });

  it('allows a tournament admin to unban a user', async () => {
    const result = await controller.banUser('99', { banned: false }, payload({ role: USER_ROLES.TOURNAMENT_ADMIN }));

    expect(result).toEqual({ message: 'User unbanned successfully' });
    expect(banUser).toHaveBeenCalledWith('99', false);
  });

  it('rejects a regular player with 403', async () => {
    await expect(
      controller.banUser('99', { banned: true }, payload({ role: USER_ROLES.PLAYER })),
    ).rejects.toMatchObject({ status: 403 });

    expect(banUser).not.toHaveBeenCalled();
  });

  it('throws 400 when the service reports failure', async () => {
    banUser.mockResolvedValue({ success: false, error: 'User not found' });

    await expect(
      controller.banUser('99', { banned: true }, payload({ role: USER_ROLES.SUPERADMIN })),
    ).rejects.toMatchObject({ status: 400, message: 'User not found' });
  });
});

// ── getForfeitedPlayers ─────────────────────────────────────────────

describe('UsersController.getForfeitedPlayers', () => {
  let controller: UsersController;
  let getForfeitedPlayers: jest.Mock;

  beforeEach(async () => {
    getForfeitedPlayers = jest.fn().mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: { getForfeitedPlayers } },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('passes the user role and id from the JWT', async () => {
    await controller.getForfeitedPlayers(undefined, payload({ id: '42', role: USER_ROLES.SUPERADMIN }));

    expect(getForfeitedPlayers).toHaveBeenCalledWith(USER_ROLES.SUPERADMIN, '42', undefined);
  });

  it('forwards the tournamentId when provided', async () => {
    await controller.getForfeitedPlayers('7', payload());

    expect(getForfeitedPlayers).toHaveBeenCalledWith(USER_ROLES.PLAYER, '42', 7);
  });

  it('returns the players with a total count', async () => {
    getForfeitedPlayers.mockResolvedValue([{ id: '1' }, { id: '2' }]);

    const result = await controller.getForfeitedPlayers(undefined, payload());

    expect(result).toEqual({ success: true, total: 2, players: [{ id: '1' }, { id: '2' }] });
  });
});
