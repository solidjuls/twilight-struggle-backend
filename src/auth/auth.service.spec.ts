import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException, BadRequestException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { DatabaseService } from '../database/database.service';
import { EmailService } from '../email/email.service';
import { USER_ROLES } from './decorators/auth.decorators';

const USER_EMAIL = 'ada@example.com';
const USER_ID = 11n;
const HASHED_PASSWORD = '$2a$12$hashedpassword';

const userRow = (overrides: any = {}) => ({
  id: USER_ID,
  email: USER_EMAIL,
  first_name: 'Ada',
  last_name: 'Lovelace',
  password: HASHED_PASSWORD,
  role_id: USER_ROLES.PLAYER,
  banned: false,
  ...overrides,
});

const databaseDouble = () => ({
  users: {
    findFirst: jest.fn(),
    update: jest.fn().mockResolvedValue({}),
  },
});

const jwtDouble = () => ({
  sign: jest.fn().mockReturnValue('mock-jwt-token'),
  verify: jest.fn(),
});

const emailDouble = () => ({
  sendPasswordResetEmail: jest.fn().mockResolvedValue(true),
});

// ── login ───────────────────────────────────────────────────────────

describe('AuthService.login', () => {
  let service: AuthService;
  let db: ReturnType<typeof databaseDouble>;
  let jwt: ReturnType<typeof jwtDouble>;

  beforeEach(async () => {
    db = databaseDouble();
    jwt = jwtDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DatabaseService, useValue: db },
        { provide: JwtService, useValue: jwt },
        { provide: EmailService, useValue: emailDouble() },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('throws UnauthorizedException when the user does not exist', async () => {
    db.users.findFirst.mockResolvedValue(null);

    await expect(
      service.login({ mail: 'nobody@example.com', pwd: 'password' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException with USER_BANNED when the user is banned', async () => {
    db.users.findFirst.mockResolvedValue(userRow({ banned: true }));

    await expect(
      service.login({ mail: USER_EMAIL, pwd: 'password' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException when the user has no password', async () => {
    db.users.findFirst.mockResolvedValue(userRow({ password: null }));

    await expect(
      service.login({ mail: USER_EMAIL, pwd: 'password' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException when the password is wrong', async () => {
    db.users.findFirst.mockResolvedValue(userRow());

    await expect(
      service.login({ mail: USER_EMAIL, pwd: 'wrong-password' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('returns user and token on valid credentials', async () => {
    const bcrypt = require('bcryptjs');
    const hashedPwd = await bcrypt.hash('correct-password', 12);
    db.users.findFirst.mockResolvedValue(userRow({ password: hashedPwd }));

    const result = await service.login({ mail: USER_EMAIL, pwd: 'correct-password' });

    expect(result.token).toBe('mock-jwt-token');
    expect(result.user.email).toBe(USER_EMAIL);
    expect(result.user.name).toBe('Ada');
    expect(result.user.id).toBe(String(USER_ID));
    expect(result.user.role).toBe(USER_ROLES.PLAYER);
  });

  it('signs a JWT with the correct payload', async () => {
    const bcrypt = require('bcryptjs');
    const hashedPwd = await bcrypt.hash('password', 12);
    db.users.findFirst.mockResolvedValue(userRow({ password: hashedPwd }));

    await service.login({ mail: USER_EMAIL, pwd: 'password' });

    expect(jwt.sign).toHaveBeenCalledWith(
      expect.objectContaining({
        mail: USER_EMAIL,
        name: 'Ada',
        role: USER_ROLES.PLAYER,
        id: String(USER_ID),
      }),
      expect.objectContaining({ expiresIn: '60d' }),
    );
  });

  it('defaults role_id to PLAYER when the user has no role', async () => {
    const bcrypt = require('bcryptjs');
    const hashedPwd = await bcrypt.hash('password', 12);
    db.users.findFirst.mockResolvedValue(userRow({ password: hashedPwd, role_id: null }));

    const result = await service.login({ mail: USER_EMAIL, pwd: 'password' });

    expect(result.user.role).toBe(USER_ROLES.PLAYER);
  });
});

// ── impersonate ─────────────────────────────────────────────────────

describe('AuthService.impersonate', () => {
  let service: AuthService;
  let db: ReturnType<typeof databaseDouble>;
  let jwt: ReturnType<typeof jwtDouble>;

  beforeEach(async () => {
    db = databaseDouble();
    jwt = jwtDouble();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DatabaseService, useValue: db },
        { provide: JwtService, useValue: jwt },
        { provide: EmailService, useValue: emailDouble() },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('throws when the impersonator is not a superadmin', async () => {
    await expect(
      service.impersonate('target@example.com', { role: USER_ROLES.PLAYER }),
    ).rejects.toThrow('Only superadmins can impersonate');
  });

  it('throws when the impersonator is a tournament admin', async () => {
    await expect(
      service.impersonate('target@example.com', { role: USER_ROLES.TOURNAMENT_ADMIN }),
    ).rejects.toThrow('Only superadmins can impersonate');
  });

  it('throws when the target user does not exist', async () => {
    db.users.findFirst.mockResolvedValue(null);

    await expect(
      service.impersonate('nobody@example.com', { role: USER_ROLES.SUPERADMIN }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('throws when the target user is banned', async () => {
    db.users.findFirst.mockResolvedValue(userRow({ banned: true }));

    await expect(
      service.impersonate(USER_EMAIL, { role: USER_ROLES.SUPERADMIN }),
    ).rejects.toThrow('Cannot impersonate user: user is banned');
  });

  it('returns a token for the target user when impersonator is superadmin', async () => {
    db.users.findFirst.mockResolvedValue(userRow());

    const result = await service.impersonate(USER_EMAIL, { role: USER_ROLES.SUPERADMIN });

    expect(result.token).toBe('mock-jwt-token');
    expect(result.user.email).toBe(USER_EMAIL);
  });
});

// ── resetPasswordRequest ────────────────────────────────────────────

describe('AuthService.resetPasswordRequest', () => {
  let service: AuthService;
  let db: ReturnType<typeof databaseDouble>;
  let email: ReturnType<typeof emailDouble>;

  beforeEach(async () => {
    db = databaseDouble();
    email = emailDouble();

    process.env.TOKEN_RESET_PASSWORD_ENCRYPTION_SECRET = 'test-secret-for-reset';
    process.env.NEXT_PUBLIC_URL = 'http://localhost:3000';

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DatabaseService, useValue: db },
        { provide: JwtService, useValue: jwtDouble() },
        { provide: EmailService, useValue: email },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('returns success even when the user does not exist (no user enumeration)', async () => {
    db.users.findFirst.mockResolvedValue(null);

    const result = await service.resetPasswordRequest('nobody@example.com');

    expect(result.success).toBe(true);
    expect(email.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('sends a password reset email when the user exists', async () => {
    db.users.findFirst.mockResolvedValue({ id: USER_ID, first_name: 'Ada', email: USER_EMAIL });

    const result = await service.resetPasswordRequest(USER_EMAIL);

    expect(result.success).toBe(true);
    expect(email.sendPasswordResetEmail).toHaveBeenCalledWith(
      USER_EMAIL,
      'Ada',
      expect.stringContaining('/reset-password?token='),
      expect.objectContaining({ host: expect.any(String) }),
    );
  });

  it('returns failure when the email service fails', async () => {
    db.users.findFirst.mockResolvedValue({ id: USER_ID, first_name: 'Ada', email: USER_EMAIL });
    email.sendPasswordResetEmail.mockResolvedValue(false);

    const result = await service.resetPasswordRequest(USER_EMAIL);

    expect(result.success).toBe(false);
  });

  it('returns failure when the email service throws', async () => {
    db.users.findFirst.mockResolvedValue({ id: USER_ID, first_name: 'Ada', email: USER_EMAIL });
    email.sendPasswordResetEmail.mockRejectedValue(new Error('SMTP down'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await service.resetPasswordRequest(USER_EMAIL);

    expect(result.success).toBe(false);

    jest.restoreAllMocks();
  });
});

// ── resetPassword (token-based) ─────────────────────────────────────

describe('AuthService.resetPassword', () => {
  let service: AuthService;
  let db: ReturnType<typeof databaseDouble>;

  beforeEach(async () => {
    db = databaseDouble();

    process.env.TOKEN_RESET_PASSWORD_ENCRYPTION_SECRET = 'test-secret-for-reset';

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DatabaseService, useValue: db },
        { provide: JwtService, useValue: jwtDouble() },
        { provide: EmailService, useValue: emailDouble() },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('generates and decrypts a valid reset token (roundtrip)', async () => {
    // Access private methods through the prototype for the roundtrip test
    const generateHash = (service as any).generateHash.bind(service);
    const decryptHash = (service as any).decryptHash.bind(service);

    const token = generateHash(USER_EMAIL);
    const decrypted = decryptHash(token);

    expect(decrypted).toContain(USER_EMAIL);
    expect(decrypted.split('#')).toHaveLength(2);
  });

  it('rejects a tampered token', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await service.resetPassword('tampered-token', 'new-password');

    expect(result.success).toBe(false);

    jest.restoreAllMocks();
  });

  it('rejects an expired token', async () => {
    const generateHash = (service as any).generateHash.bind(service);

    // Generate a token with a timestamp 25 hours ago
    const crypto = require('crypto');
    const secret = crypto.createHash('sha256').update('test-secret-for-reset').digest();
    const iv = crypto.randomBytes(16);
    const oldTimestamp = Date.now() - (25 * 60 * 60 * 1000);
    const data = `${USER_EMAIL}#${oldTimestamp}`;

    const cipher = crypto.createCipheriv('aes-256-gcm', secret, iv);
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();

    const combined = Buffer.concat([iv, authTag, Buffer.from(encrypted, 'hex')]);
    const expiredToken = combined.toString('base64url');

    const result = await service.resetPassword(expiredToken, 'new-password');

    expect(result.success).toBe(false);
    expect(result.message).toContain('expired');
  });

  it('resets the password with a valid token', async () => {
    const generateHash = (service as any).generateHash.bind(service);
    const token = generateHash(USER_EMAIL);

    db.users.findFirst.mockResolvedValue({ id: USER_ID, email: USER_EMAIL });

    const result = await service.resetPassword(token, 'brand-new-password');

    expect(result.success).toBe(true);
    expect(db.users.update).toHaveBeenCalledWith({
      where: { email: USER_EMAIL },
      data: { password: expect.any(String) },
    });
  });

  it('returns failure when the user is not found during reset', async () => {
    const generateHash = (service as any).generateHash.bind(service);
    const token = generateHash('deleted@example.com');

    db.users.findFirst.mockResolvedValue(null);

    const result = await service.resetPassword(token, 'new-password');

    expect(result.success).toBe(false);
    expect(result.message).toContain('not found');
  });
});

// ── validateUser ────────────────────────────────────────────────────

describe('AuthService.validateUser', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DatabaseService, useValue: databaseDouble() },
        { provide: JwtService, useValue: jwtDouble() },
        { provide: EmailService, useValue: emailDouble() },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('returns the payload as-is', async () => {
    const payload = { mail: USER_EMAIL, name: 'Ada', role: USER_ROLES.PLAYER, id: '11' };

    const result = await service.validateUser(payload);

    expect(result).toEqual(payload);
  });
});
