import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Query,
  Param,
  UseGuards,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ScheduleService } from './schedule.service';
import { TournamentsService } from '../tournaments/tournaments.service';
import { TournamentDto } from '../tournaments/dto/tournament.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayloadDto } from '../auth/dto/auth.dto';
import { Public } from '../auth/decorators/public.decorator';
import { USER_ROLES } from '../auth/decorators/auth.decorators';
import {
  GetSchedulesQueryDto,
  CreateScheduleDto,
  UpdateScheduleDto,
  ReplacePlayersDto,
  DeletePlayerDto,
  ScheduleListResponse,
  UploadCsvScheduleDto,
  GetUpcomingSchedulesQueryDto,
  UpcomingScheduleDto,
} from './dto/schedule.dto';

@Controller('schedule')
@UseGuards(JwtAuthGuard)
export class ScheduleController {
  constructor(
    private readonly scheduleService: ScheduleService,
    private readonly tournamentsService: TournamentsService,
  ) {}

  private async resolveWithChildTournaments(parentIds: string[]): Promise<string[]> {
    const children = await this.tournamentsService.getChildTournaments(parentIds.map(Number));
    const childIds = children.map(t => t.id.toString());
    return [...new Set([...parentIds, ...childIds])];
  }

  private async buildAllUserTournaments(
    ongoingRegistered: TournamentDto[],
    adminTournaments: TournamentDto[],
    userId: number,
  ): Promise<TournamentDto[]> {
    const tournamentIdsWithSchedules = await this.scheduleService.getTournamentIdsWithSchedulesForUser(userId);

    const ongoingWithSchedules = ongoingRegistered.filter(
      t => tournamentIdsWithSchedules.has(Number(t.id)),
    );

    const adminChildren = (
      await Promise.all(
        adminTournaments.map(t => this.tournamentsService.getChildTournaments([Number(t.id)])),
      )
    ).flat();
    const merged = [
      ...ongoingWithSchedules,
      ...adminChildren.map(c => ({ id: c.id.toString(), tournament_name: c.tournament_name } as TournamentDto)),
      ...adminTournaments
    ];

    return merged.filter((t, i, self) => self.findIndex(x => x.id === t.id) === i);
  }

  @Get()
  async getSchedules(
    @Query() query: GetSchedulesQueryDto,
    @CurrentUser() user: JwtPayloadDto,
  ): Promise<ScheduleListResponse> {
    const {
      tournamentId,
      userId,
      fullSchedule = false,
      missingGames = false,
      page = '1',
      pageSize = '20',
    } = query;

    const parsedPage = Number(page);
    const parsedPageSize = Number(pageSize);

    const userTournaments = await this.tournamentsService.getUserRegisteredTournaments(user.id.toString());
    const ongoingUserTournaments = userTournaments.filter(t => t.status_id === 4);
    const userAdminTournaments = await this.tournamentsService.getUserAdminTournaments(user.id.toString());
    const allUserTournaments = await this.buildAllUserTournaments(ongoingUserTournaments, userAdminTournaments, Number(user.id));
    const defaultTournament = allUserTournaments[0]?.id

    let tournamentIds: string[];

    if (tournamentId) {
      tournamentIds = await this.resolveWithChildTournaments(tournamentId.split(','));
    } else if (defaultTournament) {
      tournamentIds = await this.resolveWithChildTournaments([defaultTournament]);
    } else {
      return {
        results: [],
        totalRows: 0,
        currentPage: parsedPage,
        totalPages: 0,
        userTournaments: allUserTournaments,
        defaultTournament: '',
      };
    }

    const filterUserId = fullSchedule ? undefined : (userId ? Number(userId) : Number(user.id));

    const result = await this.scheduleService.getSchedules({
      tournamentIds,
      userId: filterUserId,
      missingGames,
      fullSchedule,
      page: parsedPage,
      pageSize: parsedPageSize,
    });

    return {
      ...result,
      userTournaments: allUserTournaments,
      defaultTournament,
    };
  }

  @Get('upcoming')
  async getUpcomingSchedules(
    @Query() query: GetUpcomingSchedulesQueryDto,
  ): Promise<UpcomingScheduleDto[]> {
    const { tournamentId, days, includePast = false } = query;
    const tournamentIdNum = Number(tournamentId);
    const daysNum = Number(days);

    return await this.scheduleService.getUpcomingSchedules(tournamentIdNum, daysNum, includePast);
  }

  @Get('players-with-missing-games')
  async playersWithMissingGames(
    @Query() query: any,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    const { tid } = query;
    const id = parseInt(tid);
    console.log("tournamentId", id, tid, query);

    const result = await this.scheduleService.getPlayersWithMissingGames(id, 20);

    return {
      success: true,
      message: 'Missing schedule pairs created',
      ...result
    };
  }

  @Post()
  async updateScheduleOrSubmit(
    @Body() body: { data: UpdateScheduleDto },
    @CurrentUser() user: JwtPayloadDto,
  ) {
    const schedules = body.data;

    if (schedules.due_date) {
      const scheduleResponse = await this.scheduleService.updateSchedule({
        dueDate: new Date(schedules.due_date),
        scheduleId: Number(schedules.id),
      });

      return {
        message: `Due date for schedule ${schedules.id} updated successfully`,
        data: scheduleResponse,
      };
    }
  }

  @Put()
  async addSchedule(@Body() body: { data: CreateScheduleDto }, @CurrentUser() user: JwtPayloadDto) {
    const { usa, ussr, t, d, gc, randomSides, best_of } = body.data;

    if (user.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentsService.isUserAdminForTournament(user.role, user.id.toString(), Number(t)))) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }

    if (best_of !== undefined && best_of !== null && ![1, 3, 5, 7].includes(best_of)) {
      throw new HttpException(
        'best_of must be 1, 3, 5, 7, or null',
        HttpStatus.BAD_REQUEST,
      );
    }

    return await this.scheduleService.addSchedulePlayers(
      usa,
      ussr,
      Number(t),
      new Date(d),
      gc,
      best_of ?? null,
      randomSides,
    );
  }

  @Put('create-schedules-bulk')
  async addSchedulesBulk(@Body() body: { data: CreateScheduleDto[] }, @CurrentUser() user: JwtPayloadDto) {
    const tournamentId = body.data[0]?.t;
    if (user.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentsService.isUserAdminForTournament(user.role, user.id.toString(), Number(tournamentId)))) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }

    const results: any[] = [];

    for (const item of body.data) {
      const { scheduleId, usa, ussr, t, d, gc, randomSides, best_of } = item;

      if (best_of !== undefined && best_of !== null && ![1, 3, 5, 7].includes(best_of)) {
        throw new HttpException(
          'best_of must be 1, 3, 5, 7, or null',
          HttpStatus.BAD_REQUEST,
        );
      }

      if (scheduleId) {
        const updated = await this.scheduleService.updateSchedulePlayers(
          scheduleId,
          usa,
          ussr,
          Number(t),
          new Date(d),
          gc,
          randomSides,
        );
        results.push(updated);
      } else {
        const updated = await this.scheduleService.addSchedulePlayers(
          usa,
          ussr,
          Number(t),
          new Date(d),
          gc,
          best_of ?? null,
          randomSides,
        );
        results.push(updated);
      }
    }
    return results;
  }

  @Patch()
  async replaceOrDeletePlayer(
    @Body() body: { data: ReplacePlayersDto | DeletePlayerDto },
    @CurrentUser() user: JwtPayloadDto,
  ) {
    const data = body.data;
    const tournamentId = 't' in data ? Number(data.t) : undefined;

    if (user.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentsService.isUserAdminForTournament(user.role, user.id.toString(), tournamentId))) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }

    if ('u' in data && data.u) {
      const updated = await this.scheduleService.deleteSchedulePlayer(
        Number(data.u),
        Number(data.t),
      );
      return `${JSON.stringify(updated)}`;
    }

    if ('pold' in data && 'pnew' in data) {
      return await this.scheduleService.replaceSchedulePlayers(
        data.pold,
        data.pnew,
        Number(data.t),
      );
    }

    throw new HttpException(
      'Invalid request data',
      HttpStatus.BAD_REQUEST,
    );
  }

  @Delete(':id')
  async deleteSchedule(
    @Param('id') id: string,
    @Query('tournamentId') tournamentId: string,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    if (!tournamentId) {
      throw new HttpException('tournamentId query parameter is required', HttpStatus.BAD_REQUEST);
    }

    if (user.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentsService.isUserAdminForTournament(user.role, user.id.toString(), Number(tournamentId)))) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }

    try {
      const result = await this.scheduleService.deleteSchedule(Number(id));
      return {
        success: result.success,
        message: `Schedule ${id} deleted successfully`,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      if (error.message?.includes('not found')) {
        throw new HttpException(error.message, HttpStatus.NOT_FOUND);
      }
      if (error.message?.includes('Cannot delete')) {
        throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
      }
      throw error;
    }
  }

  @Post('upload-csv')
  async uploadCsvSchedule(
    @Body() body: { data: UploadCsvScheduleDto },
    @CurrentUser() user: JwtPayloadDto,
  ) {
    console.log(`CSV upload started by user ${user.id}, processing ${body.data.file.length} rows`);
    const result = await this.scheduleService.uploadCsvSchedule(body.data);
    console.log(`CSV upload completed: ${result.created} created, ${result.errors.length} errors`);
    return {
      success: true,
      message: `Successfully created ${result.created} schedule entries`,
      created: result.created,
      errors: result.errors,
    };
  }

  @Get('health')
  @Public()
  getHealth() {
    return {
      status: 'Schedule API is healthy',
      timestamp: new Date().toISOString(),
      maxPayloadSize: '50mb',
      csvUploadSupported: true
    };
  }
}
