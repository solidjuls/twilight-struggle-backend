import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import * as request from 'supertest';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RecaptchaService } from '../recaptcha/recaptcha.service';
import { USER_ROLES } from './decorators/auth.decorators';

class FakeJwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor() {
    super({ jwtFromRequest: () => null, secretOrKey: 'test' });
  }
  validate() { return null; }
}

const authUser = {
  id: '11',
  mail: 'ada@example.com',
  name: 'Ada Lovelace',
  role: USER_ROLES.PLAYER,
};

const superadminUser = {
  id: '1',
  mail: 'admin@example.com',
  name: 'Admin',
  role: USER_ROLES.SUPERADMIN,
};

// ── Public endpoints (guard overridden) ─────────────────────────────

describe('AuthController — login', () => {
  let app: INestApplication;
  let login: jest.Mock;
  let verify: jest.Mock;

  beforeEach(async () => {
    login = jest.fn().mockResolvedValue({ user: authUser, token: 'jwt-token-123' });
    verify = jest.fn().mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: { login } },
        { provide: RecaptchaService, useValue: { verify } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => { await app.close(); });

  it('POST /api/auth/login → 200 with user and token', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ mail: 'ada@example.com', pwd: 'password', recaptchaToken: 'token' })
      .expect(200);

    expect(res.body.token).toBe('jwt-token-123');
    expect(res.body.user).toBeDefined();
  });

  it('sets an httpOnly cookie on login', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ mail: 'ada@example.com', pwd: 'password', recaptchaToken: 'token' })
      .expect(200);

    const cookie = res.headers['set-cookie'];
    expect(cookie).toBeDefined();
    expect(cookie[0]).toContain('__access_token__=jwt-token-123');
    expect(cookie[0]).toContain('HttpOnly');
    expect(cookie[0]).toContain('Path=/');
    expect(cookie[0]).toContain('SameSite=Lax');
  });

  it('sets maxAge on the cookie when rememberMe is true', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ mail: 'ada@example.com', pwd: 'password', rememberMe: true, recaptchaToken: 'token' })
      .expect(200);

    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toContain('Max-Age=2592');
  });

  it('does not set maxAge when rememberMe is false', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ mail: 'ada@example.com', pwd: 'password', rememberMe: false, recaptchaToken: 'token' })
      .expect(200);

    const cookie = res.headers['set-cookie'][0];
    expect(cookie).not.toContain('Max-Age');
  });

  it('verifies the reCAPTCHA token before login', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ mail: 'ada@example.com', pwd: 'password', recaptchaToken: 'my-token' })
      .expect(200);

    expect(verify).toHaveBeenCalledWith('my-token');
  });

  it('returns 400 when reCAPTCHA verification fails', async () => {
    const { BadRequestException } = require('@nestjs/common');
    verify.mockRejectedValue(new BadRequestException('reCAPTCHA failed'));

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ mail: 'ada@example.com', pwd: 'password', recaptchaToken: 'bad-token' })
      .expect(400);

    expect(login).not.toHaveBeenCalled();
  });

  it('returns 401 when credentials are invalid', async () => {
    login.mockRejectedValue(new (require('@nestjs/common').UnauthorizedException)('The password is incorrect'));

    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ mail: 'ada@example.com', pwd: 'wrong', recaptchaToken: 'token' })
      .expect(401);

    expect(res.body.message).toBe('The password is incorrect');
  });

  it('returns 401 with USER_BANNED when the user is banned', async () => {
    const { UnauthorizedException } = require('@nestjs/common');
    login.mockRejectedValue(new UnauthorizedException({
      message: 'This user is banned.',
      code: 'USER_BANNED',
    }));

    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ mail: 'ada@example.com', pwd: 'password', recaptchaToken: 'token' })
      .expect(401);

    expect(res.body.code).toBe('USER_BANNED');
  });
});

// ── logout ──────────────────────────────────────────────────────────

describe('AuthController — logout', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: {} },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => { await app.close(); });

  it('POST /api/auth/logout → 200 with success', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .expect(200);

    expect(res.body.success).toBe(true);
  });

  it('clears the auth cookie on logout', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .expect(200);

    const cookie = res.headers['set-cookie'];
    expect(cookie).toBeDefined();
    expect(cookie[0]).toContain('__access_token__=');
    expect(cookie[0]).toContain('Expires=');
  });
});

// ── reset-password-request ──────────────────────────────────────────

describe('AuthController — reset-password-request', () => {
  let app: INestApplication;
  let resetPasswordRequest: jest.Mock;
  let verify: jest.Mock;

  beforeEach(async () => {
    resetPasswordRequest = jest.fn().mockResolvedValue({ success: true, message: 'Email sent' });
    verify = jest.fn().mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: { resetPasswordRequest } },
        { provide: RecaptchaService, useValue: { verify } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => { await app.close(); });

  it('POST /api/auth/reset-password-request → 200', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/reset-password-request')
      .send({ mail: 'ada@example.com', recaptchaToken: 'token' })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(resetPasswordRequest).toHaveBeenCalledWith('ada@example.com');
  });

  it('verifies reCAPTCHA before processing', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/reset-password-request')
      .send({ mail: 'ada@example.com', recaptchaToken: 'my-token' })
      .expect(200);

    expect(verify).toHaveBeenCalledWith('my-token');
  });

  it('returns 400 when reCAPTCHA fails', async () => {
    const { BadRequestException } = require('@nestjs/common');
    verify.mockRejectedValue(new BadRequestException('reCAPTCHA failed'));

    await request(app.getHttpServer())
      .post('/api/auth/reset-password-request')
      .send({ mail: 'ada@example.com', recaptchaToken: 'bad' })
      .expect(400);

    expect(resetPasswordRequest).not.toHaveBeenCalled();
  });
});

// ── reset-password ──────────────────────────────────────────────────

describe('AuthController — reset-password', () => {
  let app: INestApplication;
  let resetPassword: jest.Mock;
  let resetPasswordRequest: jest.Mock;

  beforeEach(async () => {
    resetPassword = jest.fn().mockResolvedValue({ success: true, message: 'Password reset' });
    resetPasswordRequest = jest.fn().mockResolvedValue({ success: true, message: 'Email sent' });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: { resetPassword, resetPasswordRequest },
        },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => { await app.close(); });

  it('resets password when token and newPassword are provided', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({ token: 'reset-token', newPassword: 'new-pwd' })
      .expect(200);

    expect(resetPassword).toHaveBeenCalledWith('reset-token', 'new-pwd');
    expect(res.body.success).toBe(true);
  });

  it('resets password when token and pwd are provided (legacy field)', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({ token: 'reset-token', pwd: 'new-pwd' })
      .expect(200);

    expect(resetPassword).toHaveBeenCalledWith('reset-token', 'new-pwd');
  });

  it('prefers newPassword over pwd when both are provided', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({ token: 'reset-token', pwd: 'old-field', newPassword: 'new-field' })
      .expect(200);

    expect(resetPassword).toHaveBeenCalledWith('reset-token', 'new-field');
  });

  it('sends a reset request email when only mail is provided', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({ mail: 'ada@example.com' })
      .expect(200);

    expect(resetPasswordRequest).toHaveBeenCalledWith('ada@example.com');
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it('returns { success: false } when neither token+password nor mail are provided', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({})
      .expect(200);

    expect(res.body.success).toBe(false);
    expect(resetPassword).not.toHaveBeenCalled();
    expect(resetPasswordRequest).not.toHaveBeenCalled();
  });
});

// ── profile ─────────────────────────────────────────────────────────

describe('AuthController — profile', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: {} },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
        FakeJwtStrategy,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: any) => {
          const req = ctx.switchToHttp().getRequest();
          req.user = authUser;
          return true;
        },
      })
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => { await app.close(); });

  it('GET /api/auth/profile → 200 with user data', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/auth/profile')
      .expect(200);

    expect(res.body).toEqual({
      id: authUser.id,
      email: authUser.mail,
      name: authUser.name,
      role: authUser.role,
    });
  });
});

describe('AuthController — profile without token', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: {} },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
        FakeJwtStrategy,
      ],
    }).compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => { await app.close(); });

  it('GET /api/auth/profile → 401 without a token', async () => {
    await request(app.getHttpServer())
      .get('/api/auth/profile')
      .expect(401);
  });
});

// ── impersonate ─────────────────────────────────────────────────────

describe('AuthController — impersonate', () => {
  let app: INestApplication;
  let impersonate: jest.Mock;

  beforeEach(async () => {
    impersonate = jest.fn().mockResolvedValue({ user: authUser, token: 'impersonated-token' });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: { impersonate } },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
        FakeJwtStrategy,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: any) => {
          const req = ctx.switchToHttp().getRequest();
          req.user = superadminUser;
          return true;
        },
      })
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => { await app.close(); });

  it('POST /api/auth/impersonate → 200 with impersonated user', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/impersonate')
      .send({ email: 'ada@example.com' })
      .expect(200);

    expect(res.body.token).toBe('impersonated-token');
    expect(res.body.user).toBeDefined();
    expect(impersonate).toHaveBeenCalledWith('ada@example.com', superadminUser);
  });
});

describe('AuthController — impersonate without token', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: { impersonate: jest.fn() } },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
        FakeJwtStrategy,
      ],
    }).compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => { await app.close(); });

  it('POST /api/auth/impersonate → 401 without a token', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/impersonate')
      .send({ email: 'ada@example.com' })
      .expect(401);
  });
});

// ── health ──────────────────────────────────────────────────────────

describe('AuthController — health', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: {} },
        { provide: RecaptchaService, useValue: { verify: jest.fn() } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => { await app.close(); });

  it('GET /api/auth/health → 200 with status ok', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/auth/health')
      .expect(200);

    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('auth');
    expect(res.body.timestamp).toBeDefined();
  });
});
