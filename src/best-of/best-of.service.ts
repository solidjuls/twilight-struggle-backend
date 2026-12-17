import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DatabaseService } from '../database/database.service';
import { ScheduleService } from '../schedule/schedule.service';
import { PlayoffsService } from '../playoffs/playoffs.service';
import { SeedType } from '../games/dto/game.dto';

interface SeriesGame {
  id: bigint;
  usa_player_id: bigint;
  ussr_player_id: bigint;
  game_winner: string;
}

@Injectable()
export class BestOfService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly scheduleService: ScheduleService,
    private readonly playoffsService: PlayoffsService,
  ) {}

  async getSeriesGames(boSeriesId: string): Promise<SeriesGame[]> {
    return this.databaseService.game_results.findMany({
      select: {
        id: true,
        usa_player_id: true,
        ussr_player_id: true,
        game_winner: true,
      },
      where: { bo_series_id: boSeriesId },
      orderBy: { game_date: 'asc' },
    });
  }

  getSeriesWinner(
    games: SeriesGame[],
    bestOf: number,
    player1Seed: SeedType,
    player2Seed: SeedType,
  ): bigint | null {
    if (games.length === 0) return null;

    const countWins = new Map<number, number>();
    let tieCase = false;

    for (const game of games) {
      if (game.game_winner === '1') {
        const usaId = Number(game.usa_player_id);
        countWins.set(usaId, (countWins.get(usaId) || 0) + 1);
      }
      if (game.game_winner === '2') {
        const ussrId = Number(game.ussr_player_id);
        countWins.set(ussrId, (countWins.get(ussrId) || 0) + 1);
      }
      if (game.game_winner === '3') {
        tieCase = true;
      }
    }

    const neededToWin = Math.ceil(bestOf / 2);
    let winnerId: bigint | null = null;

    for (const [key, value] of countWins) {
      if (value >= neededToWin) winnerId = BigInt(key);
    }

    if (tieCase && games.length === 2 && !winnerId) {
      if (countWins.size > 0) {
        const [firstKey, firstValue] = countWins.entries().next().value!;
        if (
          Number(player1Seed.userId) === firstKey &&
          player1Seed.seed < player2Seed.seed
        ) {
          return player1Seed.userId;
        }
        if (
          Number(player2Seed.userId) === firstKey &&
          player1Seed.seed > player2Seed.seed
        ) {
          return player2Seed.userId;
        }
      }
    }

    if (games.length === bestOf && !winnerId) {
      if (player1Seed.seed < player2Seed.seed) {
        return player1Seed.userId;
      }
      return player2Seed.userId;
    }

    return winnerId;
  }

  async handlePostSubmission(
    scheduleId: number,
    gameResultId: number,
    bestOf: number,
    usaPlayerId: string,
    ussrPlayerId: string,
    tournamentId: number,
    dueDate: Date,
  ): Promise<void> {
    const schedule = await this.databaseService.schedule.findUnique({
      where: { id: scheduleId },
      select: { bo_series_id: true },
    });

    if (!schedule) return;

    let boSeriesId = schedule.bo_series_id;

    if (!boSeriesId) {
      boSeriesId = randomUUID();
      await this.databaseService.schedule.update({
        where: { id: scheduleId },
        data: { bo_series_id: boSeriesId },
      });
    }

    await this.databaseService.game_results.update({
      where: { id: BigInt(gameResultId) },
      data: { bo_series_id: boSeriesId },
    });

    const seriesGames = await this.getSeriesGames(boSeriesId);

    const player1Seed = await this.playoffsService.getSeedsFromPlayers(
      BigInt(usaPlayerId),
      tournamentId,
    );
    const player2Seed = await this.playoffsService.getSeedsFromPlayers(
      BigInt(ussrPlayerId),
      tournamentId,
    );

    const winnerId = this.getSeriesWinner(seriesGames, bestOf, player1Seed, player2Seed);

    if (!winnerId && seriesGames.length < bestOf) {
      await this.scheduleService.addSchedulePlayers(
        ussrPlayerId,
        usaPlayerId,
        tournamentId,
        dueDate,
        this.scheduleService.generateCode(),
        bestOf,
        false,
        boSeriesId,
      );
    }
  }
}
