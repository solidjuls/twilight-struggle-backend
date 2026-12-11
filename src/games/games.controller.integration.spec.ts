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
