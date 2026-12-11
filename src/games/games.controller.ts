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
import { CurrentUser, USER_ROLES } from '../auth/decorators/auth.decorators';
import { JwtPayloadDto } from '../auth/dto/auth.dto';
import {
  GetGamesQueryDto,
  GameListResponse,
  GameFilterDto,
  SubmitGameRequestDto,
  RecreateGameDto,
  GetGameChartQueryDto,
} from './dto/game.dto';
import { ScheduleService } from 'src/schedule/schedule.service';
import { PlayoffsService } from 'src/playoffs/playoffs.service';
import { UsersService } from 'src/users/users.service';
import { TournamentsService } from 'src/tournaments/tournaments.service';
import { BestOfService } from 'src/best-of/best-of.service';

@Controller('games')
@UseGuards(JwtAuthGuard)
export class GamesController {
  constructor(
    private readonly gamesService: GamesService,
    private readonly scheduleService: ScheduleService,
    private readonly playoffsService: PlayoffsService,
    private readonly usersService: UsersService,
    private readonly tournamentsService: TournamentsService,
    private readonly bestOfService: BestOfService,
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

  @Post('submit')
  async submitGame(@Body() submitGameRequest: SubmitGameRequestDto, @CurrentUser() user: JwtPayloadDto) {
    const data = submitGameRequest.data;

    const result = await this.gamesService.submitGame(submitGameRequest.data);

    if (result && submitGameRequest.data.scheduleId) {
      const updatedSchedule = await this.scheduleService.updateSchedule({
        gameResultId: result.id,
        scheduleId: Number(submitGameRequest.data.scheduleId),
      });

      if (updatedSchedule.best_of && updatedSchedule.best_of > 1) {
        await this.bestOfService.handlePostSubmission(
          Number(submitGameRequest.data.scheduleId),
          Number(result.id),
          updatedSchedule.best_of,
          data.usaPlayerId,
          data.ussrPlayerId,
          Number(data.tournamentId),
          updatedSchedule.due_date,
        );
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

    if (user?.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentsService.isUserAdminForTournament(
      user?.role,
      user?.id?.toString(),
      tournamentId ?? undefined,
    ))) {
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
