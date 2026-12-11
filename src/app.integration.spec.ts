import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import * as request from 'supertest';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { GamesController } from './games/games.controller';
import { GamesService } from './games/games.service';
import { ScheduleService } from './schedule/schedule.service';
import { PlayoffsService } from './playoffs/playoffs.service';
import { UsersService } from './users/users.service';
import { TournamentsService } from './tournaments/tournaments.service';
import { CountriesController } from './countries/countries.controller';
import { CountriesService } from './countries/countries.service';
import { CitiesController } from './cities/cities.controller';
import { CitiesService } from './cities/cities.service';
import { TournamentsController } from './tournaments/tournaments.controller';
import { ScheduleController } from './schedule/schedule.controller';
import { PlayoffsController } from './playoffs/playoffs.controller';
import { UsersController } from './users/users.controller';
import { EmailController } from './email/email.controller';
import { EmailService } from './email/email.service';
import { HomepageController } from './homepage/homepage.controller';
import { HomepageService } from './homepage/homepage.service';
import { HallOfFameController } from './hall-of-fame/hall-of-fame.controller';
import { HallOfFameService } from './hall-of-fame/hall-of-fame.service';
import { StandingsController } from './standings/standings.controller';
import { StandingsService } from './standings/standings.service';
import { RatingController } from './rating/rating.controller';
import { RatingService } from './rating/rating.service';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RecaptchaService } from './recaptcha/recaptcha.service';
import { BestOfService } from './best-of/best-of.service';

const ALL_CONTROLLERS = [
  AppController, AuthController, GamesController, CountriesController,
  CitiesController, TournamentsController, ScheduleController, PlayoffsController,
  UsersController, EmailController, HomepageController, HallOfFameController,
  StandingsController, RatingController,
];

const ALL_PROVIDERS = [
  { provide: AppService, useValue: { getHello: jest.fn(), getHealth: jest.fn() } },
  { provide: AuthService, useValue: {} },
  { provide: GamesService, useValue: { getGamesWithRatings: jest.fn().mockResolvedValue({ results: [], totalRows: 0 }) } },
  { provide: ScheduleService, useValue: {} },
  { provide: PlayoffsService, useValue: { getAllPlayoffs: jest.fn().mockResolvedValue([]) } },
  { provide: UsersService, useValue: { getAllUsers: jest.fn().mockResolvedValue([]), createUser: jest.fn().mockResolvedValue({ success: true }) } },
  { provide: TournamentsService, useValue: { getTournaments: jest.fn().mockResolvedValue([]) } },
  { provide: CountriesService, useValue: { getCountries: jest.fn().mockResolvedValue([]) } },
  { provide: CitiesService, useValue: { getCities: jest.fn().mockResolvedValue([]) } },
  { provide: EmailService, useValue: {} },
  { provide: HomepageService, useValue: { getHomepageData: jest.fn().mockResolvedValue({}) } },
  { provide: HallOfFameService, useValue: { getHallOfFame: jest.fn().mockResolvedValue([]) } },
  { provide: StandingsService, useValue: { getStandings: jest.fn().mockResolvedValue([]) } },
  { provide: RatingService, useValue: {} },
  { provide: RecaptchaService, useValue: { verify: jest.fn().mockResolvedValue(undefined) } },
  { provide: BestOfService, useValue: {} },
];

class FakeJwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor() {
    super({ jwtFromRequest: () => null, secretOrKey: 'test' });
  }
  validate() { return null; }
}

// ── Public endpoints (guard overridden) ─────────────────────────────

describe('Public endpoints', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: ALL_CONTROLLERS,
      providers: ALL_PROVIDERS,
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => { await app.close(); });

  describe('health endpoints return 200', () => {
    it.each([
      ['/api/health', 'app'],
      ['/api/auth/health', 'auth'],
      ['/api/countries/health', 'countries'],
      ['/api/cities/health', 'cities'],
      ['/api/rating/health', 'rating'],
      ['/api/standings/health', 'standings'],
      ['/api/schedule/health', 'schedule'],
      ['/api/playoffs/health', 'playoffs'],
    ])('GET %s (%s)', async (path) => {
      await request(app.getHttpServer()).get(path).expect(200);
    });
  });

  describe('public data endpoints return 200', () => {
    it.each([
      ['/api/games'],
      ['/api/tournaments'],
      ['/api/homepage'],
      ['/api/hall-of-fame'],
      ['/api/users'],
      ['/api/countries'],
      ['/api/cities'],
      ['/api/playoffs/getAll'],
    ])('GET %s', async (path) => {
      await request(app.getHttpServer()).get(path).expect(200);
    });
  });

  describe('GET /api/standings', () => {
    const standingsStub = () => ALL_PROVIDERS.find(p => p.provide === StandingsService)!.useValue.getStandings as jest.Mock;

    it('returns standings data from the service', async () => {
      const mockStandings = [
        { userId: '10', name: 'Ada Lovelace', standingName: 'A', standingOrder: 1, playoffOrder: 1, winRate: 0.8, sos: 0.5, gamesWon: 4, gamesLost: 1, gamesTied: 0, tldCode: 'GB' },
        { userId: '20', name: 'Alan Turing', standingName: 'A', standingOrder: 2, playoffOrder: 2, winRate: 0.2, sos: 0.7, gamesWon: 1, gamesLost: 4, gamesTied: 0, tldCode: 'US' },
      ];
      standingsStub().mockResolvedValueOnce(mockStandings);

      const res = await request(app.getHttpServer())
        .get('/api/standings?id=7')
        .expect(200);

      expect(res.body).toEqual(mockStandings);
      expect(standingsStub()).toHaveBeenCalledWith('7', undefined);
    });

    it('forwards the division query param to the service', async () => {
      standingsStub().mockResolvedValueOnce([]);

      await request(app.getHttpServer())
        .get('/api/standings?id=7&division=East')
        .expect(200);

      expect(standingsStub()).toHaveBeenCalledWith('7', 'East');
    });

    it('returns 500 when tournament id is missing', async () => {
      await request(app.getHttpServer())
        .get('/api/standings')
        .expect(500);
    });
  });

  describe('validation errors return 400', () => {
    it('GET /api/games/top/abc → 400', async () => {
      await request(app.getHttpServer()).get('/api/games/top/abc').expect(400);
    });

    it('GET /api/games/top/0 → 400', async () => {
      await request(app.getHttpServer()).get('/api/games/top/0').expect(400);
    });

    it('GET /api/games/top/101 → 400', async () => {
      await request(app.getHttpServer()).get('/api/games/top/101').expect(400);
    });

    it('GET /api/games/chart-data?type=winType (missing userId) → 400', async () => {
      await request(app.getHttpServer())
        .get('/api/games/chart-data?type=winType')
        .expect(400);
    });

    it('GET /api/games/top/5 → 200 (valid)', async () => {
      await request(app.getHttpServer()).get('/api/games/top/5').expect(200);
    });
  });
});

// ── Protected endpoints (real guard, no token) ──────────────────────

describe('Protected endpoints', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: ALL_CONTROLLERS,
      providers: [
        ...ALL_PROVIDERS,
        FakeJwtStrategy,
      ],
    }).compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => { await app.close(); });

  it.each([
    ['/api/users/forfeited-players', 'get'],
    ['/api/games/submit', 'post'],
    ['/api/games/1/resync', 'post'],
  ])('%s %s → 401 without a token', async (path, method) => {
    await (request(app.getHttpServer()) as any)[method](path).expect(401);
  });
});
