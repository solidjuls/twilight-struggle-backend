import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Param,
  UseGuards,
  HttpException,
  HttpStatus,
  Req,
} from '@nestjs/common';
import { GamesService } from './games.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Public } from '../auth/decorators/public.decorator';
import { CurrentUser } from '../auth/decorators/auth.decorators';
import { JwtPayloadDto } from '../auth/dto/auth.dto';
import {
  GetGamesQueryDto,
  GameListResponse,
  GameFilterDto,
  SubmitGameRequestDto,
  RecreateGameDto,
  GetGameChartQueryDto,
  SubmitGameDto,
  SeedType,
} from './dto/game.dto';
import { ScheduleService } from 'src/schedule/schedule.service';
import { PlayoffsService } from 'src/playoffs/playoffs.service';
import { UsersService } from 'src/users/users.service';
import { TournamentsService } from 'src/tournaments/tournaments.service';

const SUPERADMIN_ROLE = 1;

@Controller('games')
@UseGuards(JwtAuthGuard)
export class GamesController {
  constructor(
    private readonly gamesService: GamesService,
    private readonly scheduleService: ScheduleService,
    private readonly playoffsService: PlayoffsService,
    private readonly usersService: UsersService,
    private readonly tournamentsService: TournamentsService

  ) {}

  @Get()
  @Public()
  async getGames(@Query() query: GetGamesQueryDto): Promise<GameListResponse> {
    const {
      id,
      p = '1',
      pageSize = '20',
      userFilter,
      toFilter,
      video,
    } = query;

    const page = Number(p);
    const pageSizeNum = Number(pageSize);

    const filter: GameFilterDto = {};

    if (id) {
      filter.id = Number(id);
    }

    if (userFilter) {
      filter.userFilter = userFilter.split(',').map(Number);
    }

    if (toFilter) {
      filter.toFilter = toFilter.split(',').map(Number);
    }

    if (video === 'true') {
      filter.video = true;
    }

    return await this.gamesService.getGamesWithRatings(
      filter,
      page,
      pageSizeNum,
    );
  }

  @Get('top/:count')
  @Public()
  async getTopGames(@Param('count') count: string): Promise<GameListResponse> {
    const topCount = Number(count);

    if (isNaN(topCount) || topCount <= 0 || topCount > 100) {
      throw new HttpException(
        'Invalid count parameter. Must be between 1 and 100.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return await this.gamesService.getGamesWithRatings(
      {},
      1,
      topCount,
    );
  }

  @Get('chart-data')
  @Public()
  async getChartData(@Query() query: GetGameChartQueryDto) {
    const { type, userId, fromDate } = query;
    if (type === 'winType') {
      if (!userId) {
        throw new HttpException(
          'Invalid query parameters',
          HttpStatus.BAD_REQUEST,
        );
      }
      const date = fromDate ? new Date(fromDate) : undefined;
      const result = await this.gamesService.getWinTypeChartData(userId, date);
      const serializedData = JSON.stringify(result, (_, value) => {
        if (typeof value === "bigint") {
          return value.toString();
        }
        return value;
      });
      return serializedData;
    }
  }

  @Get(':id')
  @Public()
  async getGameById(@Param('id') id: string) {
    const game = await this.gamesService.getGameById(id);
    if (!game) {
      throw new HttpException(
        'Game not found',
        HttpStatus.NOT_FOUND,
      );
    }

    return game;
  }


  getSeriesWinner(games: {
    id: bigint;
    usa_player_id: bigint;
    ussr_player_id: bigint;
    game_winner: string;
}[], bestOf: number, player1Seed: SeedType, player2Seed: SeedType): bigint | null {
    if (games.length === 0) return null;

    const countWins = new Map<number, number>();
    let tieCase = false
    for (const game of games) {
      if (game.game_winner === "1") {
        const usaId = Number(game.usa_player_id)
        countWins.set(usaId, (countWins.get(usaId) || 0) + 1)
      }
      if (game.game_winner === "2") {
        const ussrId = Number(game.ussr_player_id)
        countWins.set(ussrId, (countWins.get(ussrId) || 0) + 1)
      }
      if (game.game_winner === "3") {
        tieCase = true
      }
    }

    const neededToWin = Math.ceil(bestOf / 2);
    let winnerId = null
    for (const [key, value] of countWins) {
      if (value === neededToWin) winnerId = key;
    }

    // if there is a tie, there's a winner if the higher seed has won 1 game
    if (tieCase && games.length === 2 && !winnerId) {
      console.log("special tie case!", countWins, countWins.entries.length)
      if (countWins.size > 0) {
        const [firstKey, firstValue] = countWins.entries().next().value
        console.log("special tie inside", firstKey, firstValue)
        // we check if winner is higher seed
        if (Number(player1Seed.userId) === firstKey && player1Seed.seed < player2Seed.seed) {
          return player1Seed.userId
        }
        if (Number(player2Seed.userId) === firstKey && player1Seed.seed > player2Seed.seed) {
          return player2Seed.userId
        }
      }
    }

    // if no winner after 3 games, higher seed wins
    if (games.length === 3 && !winnerId) {
      console.log("higher seed wins!")
      if (player1Seed.seed < player2Seed.seed) {
        return player1Seed.userId
      } else {
        return player2Seed.userId
      }
    }
    return winnerId;
  }

  async updateGamesScheduleWithBestOf(data: SubmitGameDto, due_date: Date, bestOf: number) {
    // Check best_of_games
    let winnerId = null;
    if (bestOf > 1) {
      // Select on game_results games 30 days old by tId, the 2 players
      const games = await this.gamesService.getGameByUsers(BigInt(data.usaPlayerId), BigInt(data.ussrPlayerId), Number(data.tournamentId))
      const player1Seed = await this.playoffsService.getSeedsFromPlayers(BigInt(data.usaPlayerId), Number(data.tournamentId))
      const player2Seed = await this.playoffsService.getSeedsFromPlayers(BigInt(data.ussrPlayerId), Number(data.tournamentId))
      const winnerId = this.getSeriesWinner(games, bestOf, player1Seed, player2Seed)

      // if there's a winner considering BO
      if (!winnerId) {
        // create a new schedule with sides switched
        this.scheduleService.addSchedulePlayers(
          data.ussrPlayerId,
          data.usaPlayerId,
          Number(data.tournamentId),
          due_date,
          this.scheduleService.generateCode(),
          bestOf,
          false
        )
      }
    }
  }

  @Post('submit')
  async submitGame(@Body() submitGameRequest: SubmitGameRequestDto, @CurrentUser() user: JwtPayloadDto) {
    const data = submitGameRequest.data;

    const result = await this.gamesService.submitGame(submitGameRequest.data);

    if (result && submitGameRequest.data.scheduleId) {
      const updatedSchedule = await this.scheduleService.updateSchedule({
        gameResultId: result.id,
        scheduleId: Number(submitGameRequest.data.scheduleId),
      });

      if (updatedSchedule.best_of) {
        // this.updateGamesScheduleWithBestOf(data, updatedSchedule.due_date, updatedSchedule.best_of)
      }
    }
    return result;
  }

  @Post('recreate')
  @UseGuards(JwtAuthGuard)
  async recreateGame(@Body() body: { data: RecreateGameDto }, @Req() req: any) {
    const user = req.user;
    const data = body.data;
    const result = await this.gamesService.recreateGame(data, user.role, user.mail);

    if (result && data.scheduleId) {
      await this.scheduleService.updateSchedule({
        gameResultId: result.id,
        scheduleId: Number(data.scheduleId),
      });
    }

    const resultParsed = JSON.stringify(result, (_key, value) =>
      typeof value === 'bigint' ? value.toString() : value,
    );

    return JSON.parse(resultParsed);
  }

  @Post(':id/resync')
  async resyncGame(@Param('id') id: string, @Req() req: any) {
    const user = req.user;
    const gameId = BigInt(id);
    const tournamentId = await this.gamesService.getTournamentIdForGame(gameId);

    const isTournamentAdmin = await this.tournamentsService.isUserAdminForTournament(
      user?.role,
      user?.id?.toString(),
      tournamentId ?? undefined,
    );

    if (!isTournamentAdmin) {
      throw new HttpException('You are not admin of this tournament', HttpStatus.FORBIDDEN);
    }

    try {
      await this.gamesService.resyncGame(gameId);
      return { ok: true };
    } catch (error) {
      throw new HttpException(
        error.message || 'Could not send the result to shrkbot',
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  @Get('health')
  @Public()
  getHealth() {
    return {
      status: 'Games API is healthy',
      timestamp: new Date().toISOString(),
    };
  }
}
