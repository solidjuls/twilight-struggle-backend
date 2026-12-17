import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Query,
  Body,
  Param,
  HttpException,
  HttpStatus,
  UseGuards
} from '@nestjs/common';
import { TournamentsService } from './tournaments.service';
import {
  GetTournamentsQueryDto,
  TournamentDto,
  RegisteredPlayerDto,
  CreateTournamentDto,
  UpdateTournamentDto,
  UpdateTournamentStatusDto,
  AddTournamentAdminDto,
  RemoveTournamentAdminDto,
  CreateSubtournamentDto
} from './dto/tournament.dto';
import { Public } from '../auth/decorators/public.decorator';
import { CurrentUser, USER_ROLES } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtPayloadDto } from '../auth/dto/auth.dto';
import { UsersService } from 'src/users/users.service';

@Controller('tournaments')
@UseGuards(JwtAuthGuard)
export class TournamentsController {
  constructor(
    private readonly tournamentsService: TournamentsService,
    private readonly userService: UsersService
  ) {}

  @Get()
  @Public()
  async getTournaments(@Query() query: GetTournamentsQueryDto, @CurrentUser() user?: JwtPayloadDto) {
    const { id, status, players } = query;

    if (typeof id === "string" && players === "true") {
      const { players: registeredPlayers } = await this.tournamentsService.getRegisteredPlayers(
        Number(id),
        user?.role,
        user?.id?.toString()
      );
      return registeredPlayers;
    }

    if (typeof id === "string") {
      return await this.tournamentsService.getTournamentsById(id.split(','));
    }

    if (typeof status === "string") {
      return await this.tournamentsService.getTournamentsByStatus(status.split(','));
    }

    return [];
  }

  @Post()
  async updateTournamentOrRegister(@Body() body: any, @CurrentUser() user: JwtPayloadDto) {
    const { id, status, userId } = body;

    if (id && (userId || user.id)) {
      const targetUserId = userId || user.id.toString();

      const registered = await this.tournamentsService.registerForTournament(Number(id), targetUserId);
      return {
        ...registered,
        userId: registered.userId.toString()
      };
    }

    if (id && status) {
      return await this.tournamentsService.updateTournament(Number(id), Number(status));
    }

    throw new HttpException('Missing required parameters', HttpStatus.BAD_REQUEST);
  }

  @Put()
  async updateTournamentFull(@Body() body: UpdateTournamentDto, @CurrentUser() user: JwtPayloadDto) {
    const { id, tournamentName, status, waitlist, startingDate, description } = body;

    if (!id) {
      throw new HttpException('Missing tournament ID', HttpStatus.BAD_REQUEST);
    }

    if (user.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentsService.isUserAdminForTournament(user.role, user.id.toString(), Number(id)))) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }

    const updateData: any = {};
    if (tournamentName) updateData.tournamentName = tournamentName;
    if (status) updateData.status = status;
    if (waitlist !== undefined) updateData.waitlist = waitlist;
    if (startingDate) updateData.startingDate = new Date(startingDate);
    if (description !== undefined) updateData.description = description;

    return await this.tournamentsService.updateTournamentFull(Number(id), updateData);
  }

  @Patch()
  async createTournament(@Body() body: CreateTournamentDto, @CurrentUser() user: JwtPayloadDto) {
    if (user.role !== USER_ROLES.SUPERADMIN) {
      throw new HttpException('Only superadmins can create tournaments', HttpStatus.FORBIDDEN);
    }

    const { tournamentName, status, waitlist, admins, startingDate, description } = body;

    if (!tournamentName || !status) {
      throw new HttpException('Missing name or status in request body', HttpStatus.BAD_REQUEST);
    }

    const startingDateFormatted = startingDate ? new Date(startingDate) : undefined;

    return await this.tournamentsService.createTournament({
      tournamentName,
      status,
      waitlist,
      admins: admins ? Number(admins) : undefined,
      startingDate: startingDateFormatted,
      description
    });
  }

  @Delete(':id')
  async deleteTournament(@Param('id') id: string, @CurrentUser() user: JwtPayloadDto) {
    if (!id) {
      throw new HttpException('Invalid or missing ID', HttpStatus.BAD_REQUEST);
    }

    if (user.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentsService.isUserAdminForTournament(user.role, user.id.toString(), Number(id)))) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }

    const removed = await this.tournamentsService.deleteTournament(id);
    return { id: removed.id };
  }

  @Delete(':id/unregister')
  async unregisterFromTournament(
    @Param('id') tournamentId: string,
    @Body() body: { regId?: string; userId?: string },
    @CurrentUser() user: JwtPayloadDto,
  ) {
    if (!tournamentId) {
      throw new HttpException('Tournament ID is required', HttpStatus.BAD_REQUEST);
    }

    let result: any;
    if (body.regId) {
      result = await this.tournamentsService.unregisterByRegistrationId(
        parseInt(tournamentId),
        body.regId
      );
    } else {
      const targetUserId = body.userId || user.id.toString();
      result = await this.tournamentsService.unregisterByUserId(
        parseInt(tournamentId),
        targetUserId
      );
    }

    return {
      message: 'Successfully unregistered from tournament',
      result
    };
  }

  @Patch(':id/forfeit')
  async forfeitPlayer(
    @Param('id') tournamentId: string,
    @Body() body: { registrationId: number },
    @CurrentUser() user: JwtPayloadDto,
  ) {
    if (!tournamentId) {
      throw new HttpException('Tournament ID is required', HttpStatus.BAD_REQUEST);
    }

    if (!body.registrationId) {
      throw new HttpException('Registration ID is required', HttpStatus.BAD_REQUEST);
    }

    if (user.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentsService.isUserAdminForTournament(user.role, user.id.toString(), parseInt(tournamentId)))) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }

    await this.tournamentsService.forfeitPlayer(
      parseInt(tournamentId),
      body.registrationId
    );

    return {
      message: 'Player has been forfeited from the tournament',
    };
  }

  @Get(':id/admins')
  async getTournamentAdmins(
    @Param('id') tournamentId: string,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    if (!tournamentId) {
      throw new HttpException('Tournament ID is required', HttpStatus.BAD_REQUEST);
    }

    return await this.tournamentsService.getTournamentAdmins(
      parseInt(tournamentId),
      user?.role
    );
  }

  @Post(':id/admins')
  async addTournamentAdmin(
    @Param('id') tournamentId: string,
    @Body() body: AddTournamentAdminDto,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    if (!tournamentId) {
      throw new HttpException('Tournament ID is required', HttpStatus.BAD_REQUEST);
    }

    if (!body.userId) {
      throw new HttpException('User ID is required', HttpStatus.BAD_REQUEST);
    }

    const isAdmin = await this.tournamentsService.isUserAdminForTournament(
      user?.role,
      user?.id?.toString(),
      parseInt(tournamentId)
    );

    if (!isAdmin) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }

    await this.tournamentsService.addTournamentAdmin(
      parseInt(tournamentId),
      body.userId
    );

    return {
      message: 'Successfully added tournament admin',
    };
  }

  @Delete(':id/admins')
  async removeTournamentAdmin(
    @Param('id') tournamentId: string,
    @Body() body: RemoveTournamentAdminDto,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    if (!tournamentId) {
      throw new HttpException('Tournament ID is required', HttpStatus.BAD_REQUEST);
    }

    if (!body.userId) {
      throw new HttpException('User ID is required', HttpStatus.BAD_REQUEST);
    }

    const isAdmin = await this.tournamentsService.isUserAdminForTournament(
      user?.role,
      user?.id?.toString(),
      parseInt(tournamentId)
    );

    if (!isAdmin) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }

    const result = await this.tournamentsService.removeTournamentAdmin(
      parseInt(tournamentId),
      body.userId
    );

    return {
      message: 'Successfully removed tournament admin',
      result
    };
  }

  @Get(':id/waitlist')
  async getWaitlistPlayers(@Param('id') id: string, @CurrentUser() user: JwtPayloadDto) {
    const tournamentId = Number(id);
    const userRole = user?.role || 3;
    const userId = user?.id?.toString() || '';

    return await this.tournamentsService.getWaitlistPlayers(tournamentId, userRole, userId);
  }

  @Post(':id/waitlist')
  async addToWaitlist(@Param('id') id: string, @Body() body: { userId?: string }, @CurrentUser() user: JwtPayloadDto) {
    const tournamentId = Number(id);
    const userId = body.userId || user?.id?.toString();

    if (!userId) {
      throw new HttpException('User ID is required', HttpStatus.BAD_REQUEST);
    }

    await this.tournamentsService.addToWaitlist(tournamentId, userId);

    return {
      message: 'Successfully added to waitlist',
    };
  }

  @Delete(':id/waitlist')
  async removeFromWaitlist(@Param('id') id: string, @Body() body: { userId?: string; waitlistId?: string }, @CurrentUser() user: JwtPayloadDto) {
    const tournamentId = Number(id);
    const { userId, waitlistId } = body;

    if (waitlistId) {
      return await this.tournamentsService.removeFromWaitlistById(tournamentId, waitlistId);
    }

    const targetUserId = userId || user?.id?.toString();
    if (!targetUserId) {
      throw new HttpException('User ID or waitlist ID is required', HttpStatus.BAD_REQUEST);
    }
    return await this.tournamentsService.removeFromWaitlist(tournamentId, targetUserId);
  }

  @Patch(':id/waitlist/toggle')
  async toggleWaitlist(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    const tournamentId = Number(id);

    const isAdmin = await this.tournamentsService.isUserAdminForTournament(
      user?.role,
      user?.id?.toString(),
      tournamentId
    );

    if (!isAdmin) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }

    const result = await this.tournamentsService.toggleWaitlist(tournamentId);
    return {
      success: true,
      message: `Waitlist ${result.waitlist ? 'enabled' : 'disabled'} for tournament`,
      tournament: result,
    };
  }

  @Get('user/registered')
  async getUserRegisteredTournaments(@CurrentUser() user: JwtPayloadDto) {
    return await this.tournamentsService.getUserRegisteredTournaments(user.id.toString());
  }

  @Get('user/admin')
  async getUserAdminTournaments(@CurrentUser() user: JwtPayloadDto) {
    return await this.tournamentsService.getUserAdminTournaments(user.id.toString());
  }

  @Get('user/available-with-schedule')
  async getUserAvailableTournamentsWithSchedule(@CurrentUser() user: JwtPayloadDto) {
    return await this.tournamentsService.getUserAvailableTournamentsWithSchedule(user.id.toString());
  }

  @Patch('status')
  async updateTournamentStatus(@Body() body: UpdateTournamentStatusDto, @CurrentUser() user: JwtPayloadDto) {
    const { tournamentId, status } = body;

    if (!tournamentId || !status) {
      throw new HttpException('Tournament ID and status are required', HttpStatus.BAD_REQUEST);
    }

    const validStatuses = [2, 3, 4, 5];
    if (!validStatuses.includes(status)) {
      throw new HttpException('Invalid status value. Must be 2, 3, 4, or 5', HttpStatus.BAD_REQUEST);
    }

    return await this.tournamentsService.updateTournamentStatus(tournamentId, status, user);
  }

  @Post(':id/bulk-register')
  async bulkRegisterUsers(@Param('id') tournamentId: string, @CurrentUser() user: JwtPayloadDto) {
    const id = parseInt(tournamentId);
    if (isNaN(id)) {
      throw new HttpException('Invalid tournament ID', HttpStatus.BAD_REQUEST);
    }

    if (user.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentsService.isUserAdminForTournament(user.role, user.id.toString(), id))) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }

    const result = await this.tournamentsService.bulkRegisterRandomUsers(id, user);
    return {
      success: true,
      message: 'Bulk registration completed',
      ...result
    };
  }

  @Post(':id/generate-schedule')
  async generateRandomSchedule(@Param('id') tournamentId: string, @CurrentUser() user: JwtPayloadDto) {
    const id = parseInt(tournamentId);
    if (isNaN(id)) {
      throw new HttpException('Invalid tournament ID', HttpStatus.BAD_REQUEST);
    }

    const result = await this.tournamentsService.generateRandomSchedule(id, user);
    return {
      success: true,
      message: 'Random schedule generated successfully',
      ...result
    };
  }

  @Get('generate-result-text')
  async getGameResultsForTextGeneration(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('tournamentId') tournamentId: string,
    @Query('video') video: string,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    if (!startDate || !endDate || !tournamentId) {
      throw new HttpException('startDate, endDate and tournamentId query parameters are required', HttpStatus.BAD_REQUEST);
    }

    const from = new Date(startDate);
    const to = new Date(endDate);
    if (isNaN(from.getTime()) || isNaN(to.getTime())) {
      throw new HttpException('Invalid date format', HttpStatus.BAD_REQUEST);
    }

    let videoFilter: boolean | undefined;
    if (video !== undefined && video !== '') {
      if (video === '1') videoFilter = true;
      else if (video === '0') videoFilter = false;
      else throw new HttpException('video must be 0 or 1', HttpStatus.BAD_REQUEST);
    }

    const parsedTournamentId = Number(tournamentId);
    const isSuperAdmin = user?.role === USER_ROLES.SUPERADMIN;
    const isAdmin = user?.role === USER_ROLES.TOURNAMENT_ADMIN;
    const isTournamentAdmin = await this.tournamentsService.isUserAdminForTournament(
      user?.role,
      user?.id?.toString(),
      parsedTournamentId,
    );

    if (!isSuperAdmin && !isAdmin && !isTournamentAdmin) {
      throw new HttpException('You are not admin of this tournament', HttpStatus.FORBIDDEN);
    }

    return await this.tournamentsService.getGameResultsForTextGeneration(from, to, parsedTournamentId, videoFilter);
  }

  @Get('ongoing-without-schedule')
  async getOngoingTournamentsWithoutSchedule(@CurrentUser() user: JwtPayloadDto) {
    return await this.tournamentsService.getOngoingTournamentsWithoutSchedule();
  }

  @Post('get-players-ratings')
  async getPlayersRatings(@Body() body: { userIds: string[] }) {
    if (!body.userIds || !Array.isArray(body.userIds)) {
      throw new HttpException('userIds array is required', HttpStatus.BAD_REQUEST);
    }

    const BATCH_SIZE = 10;
    const ratings: { userId: string; rating: number | null }[] = [];

    for (let i = 0; i < body.userIds.length; i += BATCH_SIZE) {
      const batch = body.userIds.slice(i, i + BATCH_SIZE);
      const batchResults = await Promise.all(
        batch.map(async (userId) => {
          const rating = await this.userService.getUserRating(BigInt(userId));
          return { userId, rating: rating ?? null };
        })
      );
      ratings.push(...batchResults);
    }

    return ratings;
  }

  @Get('health')
  getHealth() {
    return {
      status: 'ok',
      service: 'tournaments',
      timestamp: new Date().toISOString(),
    };
  }

  @Post('migrate')
  async migrateRegistrationUserIds(@CurrentUser() user: JwtPayloadDto) {
    if (user.role !== USER_ROLES.SUPERADMIN) {
      throw new HttpException('Only superadmins can run migrations', HttpStatus.FORBIDDEN);
    }

    const result = await this.tournamentsService.migrateRegistrationUserIds();
    return {
      success: true,
      message: 'Migration completed',
      ...result
    };
  }

  @Post(':id/subtournament')
  async createSubtournament(
    @Param('id') parentId: string,
    @Body() body: CreateSubtournamentDto,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    const id = parseInt(parentId);
    if (isNaN(id)) {
      throw new HttpException('Invalid tournament ID', HttpStatus.BAD_REQUEST);
    }

    if (!body.tournamentName) {
      throw new HttpException('Tournament name is required', HttpStatus.BAD_REQUEST);
    }

    const isAdmin = await this.tournamentsService.isUserAdminForTournament(
      user?.role,
      user?.id?.toString(),
      id,
    );

    if (!isAdmin) {
      throw new HttpException('Insufficient permissions to create subtournament', HttpStatus.FORBIDDEN);
    }

    const subtournament = await this.tournamentsService.createSubtournament(id, {
      tournamentName: body.tournamentName,
      description: body.description,
      startingDate: body.startingDate ? new Date(body.startingDate) : undefined,
    });

    return {
      success: true,
      message: 'Subtournament created successfully',
      subtournament: {
        id: subtournament.id,
        tournamentName: subtournament.tournament_name,
        parentId: subtournament.parent_id,
        type: subtournament.type,
        description: subtournament.description,
        startingDate: subtournament.starting_date,
      },
    };
  }
}
