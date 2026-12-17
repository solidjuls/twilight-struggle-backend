import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { GamesController } from './games.controller';
import { GamesService } from './games.service';
import { ScheduleService } from '../schedule/schedule.service';
import { PlayoffsService } from '../playoffs/playoffs.service';
import { UsersService } from '../users/users.service';
import { TournamentsService } from '../tournaments/tournaments.service';
import { BestOfService } from '../best-of/best-of.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

describe('GamesController (HTTP)', () => {
  let app: INestApplication;
  let getGamesWithRatings: jest.Mock;

  beforeAll(async () => {
    getGamesWithRatings = jest.fn().mockResolvedValue({ results: [], totalRows: 0 });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GamesController],
      providers: [
        { provide: GamesService, useValue: { getGamesWithRatings } },
        { provide: ScheduleService, useValue: {} },
        { provide: PlayoffsService, useValue: {} },
        { provide: UsersService, useValue: {} },
        { provide: TournamentsService, useValue: {} },
        { provide: BestOfService, useValue: {} },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/games is reachable without authentication', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/games')
      .expect(200);

    expect(res.body).toEqual({ results: [], totalRows: 0 });
  });
});

describe('GamesController.submitGame — Best Of flow', () => {
  let app: INestApplication;
  let submitGame: jest.Mock;
  let updateSchedule: jest.Mock;
  let handlePostSubmission: jest.Mock;

  const submitPayload = {
    data: {
      scheduleId: '5',
      gameWinner: '1',
      gameCode: 'ABC1',
      tournamentId: '10',
      usaPlayerId: '100',
      ussrPlayerId: '200',
      endTurn: '10',
      endMode: 'VP',
    },
  };

  beforeEach(async () => {
    submitGame = jest.fn().mockResolvedValue({
      id: '100',
      usa_player_id: '100',
      ussr_player_id: '200',
      game_winner: '1',
    });
    updateSchedule = jest.fn();
    handlePostSubmission = jest.fn().mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GamesController],
      providers: [
        { provide: GamesService, useValue: { submitGame } },
        { provide: ScheduleService, useValue: { updateSchedule } },
        { provide: PlayoffsService, useValue: {} },
        { provide: UsersService, useValue: {} },
        { provide: TournamentsService, useValue: {} },
        { provide: BestOfService, useValue: { handlePostSubmission } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('calls handlePostSubmission when schedule has best_of > 1', async () => {
    const dueDate = new Date('2026-01-15');
    updateSchedule.mockResolvedValue({ best_of: 3, due_date: dueDate });

    await request(app.getHttpServer())
      .post('/api/games/submit')
      .send(submitPayload)
      .expect(201);

    expect(handlePostSubmission).toHaveBeenCalledWith(
      5,
      100,
      3,
      '100',
      '200',
      10,
      dueDate,
    );
  });

  it('does not call handlePostSubmission when best_of is 1', async () => {
    updateSchedule.mockResolvedValue({ best_of: 1, due_date: new Date() });

    await request(app.getHttpServer())
      .post('/api/games/submit')
      .send(submitPayload)
      .expect(201);

    expect(handlePostSubmission).not.toHaveBeenCalled();
  });

  it('does not call handlePostSubmission when best_of is null', async () => {
    updateSchedule.mockResolvedValue({ best_of: null, due_date: new Date() });

    await request(app.getHttpServer())
      .post('/api/games/submit')
      .send(submitPayload)
      .expect(201);

    expect(handlePostSubmission).not.toHaveBeenCalled();
  });

  it('does not call handlePostSubmission when no scheduleId in request', async () => {
    const { scheduleId, ...noSchedulePayload } = submitPayload.data;

    await request(app.getHttpServer())
      .post('/api/games/submit')
      .send({ data: noSchedulePayload })
      .expect(201);

    expect(updateSchedule).not.toHaveBeenCalled();
    expect(handlePostSubmission).not.toHaveBeenCalled();
  });

  it('passes best_of=5 and best_of=7 to handlePostSubmission', async () => {
    const dueDate = new Date('2026-02-01');
    updateSchedule.mockResolvedValue({ best_of: 5, due_date: dueDate });

    await request(app.getHttpServer())
      .post('/api/games/submit')
      .send(submitPayload)
      .expect(201);

    expect(handlePostSubmission).toHaveBeenCalledWith(
      5,
      100,
      5,
      '100',
      '200',
      10,
      dueDate,
    );
  });
});
