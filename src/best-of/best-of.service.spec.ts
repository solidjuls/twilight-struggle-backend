import { Test, TestingModule } from '@nestjs/testing';
import { BestOfService } from './best-of.service';
import { DatabaseService } from '../database/database.service';
import { ScheduleService } from '../schedule/schedule.service';
import { PlayoffsService } from '../playoffs/playoffs.service';
import { SeedType } from '../games/dto/game.dto';

type SeriesGame = {
  id: bigint;
  usa_player_id: bigint;
  ussr_player_id: bigint;
  game_winner: string;
};

const PLAYER_A = 10n;
const PLAYER_B = 20n;

const seedA: SeedType = { userId: PLAYER_A, seed: 1 };
const seedB: SeedType = { userId: PLAYER_B, seed: 4 };

let nextGameId = 1n;

const game = (usa: bigint, ussr: bigint, winner: '1' | '2' | '3'): SeriesGame => ({
  id: nextGameId++,
  usa_player_id: usa,
  ussr_player_id: ussr,
  game_winner: winner,
});

describe('BestOfService.getSeriesWinner', () => {
  let service: BestOfService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BestOfService,
        { provide: DatabaseService, useValue: {} },
        { provide: ScheduleService, useValue: {} },
        { provide: PlayoffsService, useValue: {} },
      ],
    }).compile();

    service = module.get<BestOfService>(BestOfService);
  });

  it('has no winner before any game is played', () => {
    expect(service.getSeriesWinner([], 3, seedA, seedB)).toBeNull();
  });

  it('has no winner while the series is still short of the needed wins', () => {
    const games = [game(PLAYER_A, PLAYER_B, '1')];
    expect(service.getSeriesWinner(games, 3, seedA, seedB)).toBeNull();
  });

  it('awards a best-of-one to whoever won the single game', () => {
    const games = [game(PLAYER_A, PLAYER_B, '1')];
    expect(service.getSeriesWinner(games, 1, seedA, seedB)).toBe(PLAYER_A);
  });

  it('awards a best-of-three to the first player with two wins, counting each side', () => {
    const games = [
      game(PLAYER_A, PLAYER_B, '1'),
      game(PLAYER_B, PLAYER_A, '2'),
    ];
    expect(service.getSeriesWinner(games, 3, seedA, seedB)).toBe(PLAYER_A);
  });

  it('breaks a two-game series containing a tie in favour of the higher seed', () => {
    const games = [
      game(PLAYER_A, PLAYER_B, '1'),
      game(PLAYER_A, PLAYER_B, '3'),
    ];
    expect(service.getSeriesWinner(games, 3, seedA, seedB)).toBe(PLAYER_A);
  });

  it('leaves a two-game series containing a tie undecided when the lower seed won it', () => {
    const games = [
      game(PLAYER_A, PLAYER_B, '2'),
      game(PLAYER_A, PLAYER_B, '3'),
    ];
    expect(service.getSeriesWinner(games, 3, seedA, seedB)).toBeNull();
  });

  it('breaks a three-game series with no outright winner in favour of the higher seed', () => {
    const games = [
      game(PLAYER_A, PLAYER_B, '1'),
      game(PLAYER_B, PLAYER_A, '1'),
      game(PLAYER_A, PLAYER_B, '3'),
    ];
    expect(service.getSeriesWinner(games, 3, seedA, seedB)).toBe(PLAYER_A);
  });

  it('reads the higher seed as the lower seed number regardless of argument order', () => {
    const games = [
      game(PLAYER_A, PLAYER_B, '1'),
      game(PLAYER_B, PLAYER_A, '1'),
      game(PLAYER_A, PLAYER_B, '3'),
    ];
    expect(service.getSeriesWinner(games, 3, seedB, seedA)).toBe(PLAYER_A);
  });

  it('awards a best-of-five at three wins', () => {
    const games = [
      game(PLAYER_A, PLAYER_B, '1'),
      game(PLAYER_B, PLAYER_A, '2'),
      game(PLAYER_A, PLAYER_B, '1'),
      game(PLAYER_B, PLAYER_A, '2'),
      game(PLAYER_A, PLAYER_B, '1'),
    ];
    expect(service.getSeriesWinner(games, 5, seedA, seedB)).toBe(PLAYER_A);
  });

  it('returns null for a best-of-five with only two games played and no decisive winner', () => {
    const games = [
      game(PLAYER_A, PLAYER_B, '1'),
      game(PLAYER_B, PLAYER_A, '2'),
    ];
    expect(service.getSeriesWinner(games, 5, seedA, seedB)).toBeNull();
  });
});

describe('BestOfService.handlePostSubmission', () => {
  let service: BestOfService;
  let dbFindUnique: jest.Mock;
  let dbScheduleUpdate: jest.Mock;
  let dbUpdate: jest.Mock;
  let dbFindMany: jest.Mock;
  let addSchedulePlayers: jest.Mock;
  let generateCode: jest.Mock;
  let getSeedsFromPlayers: jest.Mock;

  const SERIES_ID = 'test-uuid-1234';

  beforeEach(async () => {
    nextGameId = 1n;
    dbFindUnique = jest.fn();
    dbScheduleUpdate = jest.fn().mockResolvedValue({});
    dbUpdate = jest.fn().mockResolvedValue({});
    dbFindMany = jest.fn().mockResolvedValue([]);
    addSchedulePlayers = jest.fn().mockResolvedValue({});
    generateCode = jest.fn().mockReturnValue('ABCD');
    getSeedsFromPlayers = jest.fn().mockImplementation((userId: bigint) => {
      if (userId === PLAYER_A) return Promise.resolve({ userId: PLAYER_A, seed: 1 });
      return Promise.resolve({ userId: PLAYER_B, seed: 4 });
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BestOfService,
        {
          provide: DatabaseService,
          useValue: {
            schedule: { findUnique: dbFindUnique, update: dbScheduleUpdate },
            game_results: { update: dbUpdate },
          },
        },
        {
          provide: ScheduleService,
          useValue: { addSchedulePlayers, generateCode },
        },
        {
          provide: PlayoffsService,
          useValue: { getSeedsFromPlayers },
        },
      ],
    }).compile();

    service = module.get<BestOfService>(BestOfService);
    jest.spyOn(service, 'getSeriesGames').mockImplementation(dbFindMany);
  });

  it('creates a bo_series_id on first game and schedules the next game with swapped sides', async () => {
    dbFindUnique.mockResolvedValue({ bo_series_id: null });
    dbFindMany.mockResolvedValue([game(PLAYER_A, PLAYER_B, '1')]);

    await service.handlePostSubmission(1, 100, 3, PLAYER_A.toString(), PLAYER_B.toString(), 5, new Date('2026-01-15'));

    expect(dbUpdate).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 100n },
      data: expect.objectContaining({ bo_series_id: expect.any(String) }),
    }));
    expect(addSchedulePlayers).toHaveBeenCalledWith(
      PLAYER_B.toString(),
      PLAYER_A.toString(),
      5,
      expect.any(Date),
      'ABCD',
      3,
      false,
      expect.any(String),
    );
  });

  it('reuses existing bo_series_id on subsequent games', async () => {
    dbFindUnique.mockResolvedValue({ bo_series_id: SERIES_ID });
    dbFindMany.mockResolvedValue([
      game(PLAYER_A, PLAYER_B, '1'),
      game(PLAYER_B, PLAYER_A, '1'),
    ]);

    await service.handlePostSubmission(2, 200, 3, PLAYER_B.toString(), PLAYER_A.toString(), 5, new Date('2026-01-16'));

    expect(dbUpdate).toHaveBeenCalledWith({
      where: { id: 200n },
      data: { bo_series_id: SERIES_ID },
    });
    expect(addSchedulePlayers).toHaveBeenCalledWith(
      PLAYER_A.toString(),
      PLAYER_B.toString(),
      5,
      expect.any(Date),
      'ABCD',
      3,
      false,
      SERIES_ID,
    );
  });

  it('does not create a new schedule when the series has a winner', async () => {
    dbFindUnique.mockResolvedValue({ bo_series_id: SERIES_ID });
    dbFindMany.mockResolvedValue([
      game(PLAYER_A, PLAYER_B, '1'),
      game(PLAYER_B, PLAYER_A, '2'),
    ]);

    await service.handlePostSubmission(3, 300, 3, PLAYER_B.toString(), PLAYER_A.toString(), 5, new Date('2026-01-17'));

    expect(addSchedulePlayers).not.toHaveBeenCalled();
  });

  it('does not create a new schedule when max games have been played', async () => {
    dbFindUnique.mockResolvedValue({ bo_series_id: SERIES_ID });
    dbFindMany.mockResolvedValue([
      game(PLAYER_A, PLAYER_B, '1'),
      game(PLAYER_B, PLAYER_A, '2'),
      game(PLAYER_A, PLAYER_B, '3'),
    ]);

    await service.handlePostSubmission(4, 400, 3, PLAYER_A.toString(), PLAYER_B.toString(), 5, new Date('2026-01-18'));

    expect(addSchedulePlayers).not.toHaveBeenCalled();
  });

  it('does nothing when schedule is not found', async () => {
    dbFindUnique.mockResolvedValue(null);

    await service.handlePostSubmission(999, 500, 3, PLAYER_A.toString(), PLAYER_B.toString(), 5, new Date('2026-01-19'));

    expect(dbUpdate).not.toHaveBeenCalled();
    expect(addSchedulePlayers).not.toHaveBeenCalled();
  });
});
