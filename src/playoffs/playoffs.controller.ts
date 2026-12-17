import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  HttpException,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { PlayoffsService } from './playoffs.service';
import { ScheduleService } from '../schedule/schedule.service';
import { EmailService, SMTPConfig } from '../email/email.service';
import { UsersService } from '../users/users.service';
import { TournamentsService } from 'src/tournaments/tournaments.service';
import {
  CreatePlayoffBracketResultDto,
  PlayoffBracketFullResponseDto,
  PlayoffBracketResponseDto,
  PlayoffEntryDto,
  PlayoffSummaryDto,
  CreatePlayoffScheduleDto,
  CreatePlayoffScheduleResultDto,
  UpdatePlayoffBracketResultDto,
  UpdatePlayoffWinnerDto,
  UpdatePlayoffWinnerResultDto,
} from './dto/playoffs.dto';
import { Public, USER_ROLES } from 'src/auth/decorators/auth.decorators';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtPayloadDto } from 'src/auth/dto/auth.dto';

@Controller('playoffs')
@UseGuards(JwtAuthGuard)
export class PlayoffsController {
  constructor(
    private readonly playoffsService: PlayoffsService,
    private readonly scheduleService: ScheduleService,
    private readonly tournamentService: TournamentsService,
    private readonly emailService: EmailService,
    private readonly usersService: UsersService,
  ) {}

  @Get('health')
  @Public()
  getHealth(): { status: string; timestamp: string } {
    return {
      status: 'Playoffs API is healthy',
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * POST /api/playoffs
   * Creates a playoff bracket and schedules for a tournament.
   */
  @Post()
  async createPlayoffBracket(
    @Body() body: PlayoffEntryDto[],
    @CurrentUser() user: JwtPayloadDto,
  ): Promise<CreatePlayoffBracketResultDto> {
    const tournamentId = body[0]?.tournamentId;
    if (user.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentService.isUserAdminForTournament(user.role, user.id, tournamentId))) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }
    return await this.playoffsService.createPlayoffBracket(body);
  }

  /**
   * PUT /api/playoffs
   * Updates the playoff bracket entries by their IDs.
   */
  @Put()
  async updatePlayoffBracket(
    @Body() body: PlayoffEntryDto[],
    @CurrentUser() user: JwtPayloadDto,
  ): Promise<UpdatePlayoffBracketResultDto> {
    const tournamentId = body[0]?.tournamentId;
    if (user.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentService.isUserAdminForTournament(user.role, user.id, tournamentId))) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }
    return await this.playoffsService.updatePlayoffBracket(body);
  }

  /**
   * PUT /api/playoffs/winner
   * Updates the winnerUserId field for a playoff bracket entry.
   */
  @Put('winner')
  async updatePlayoffWinner(
    @Body() body: UpdatePlayoffWinnerDto,
    @CurrentUser() user: JwtPayloadDto,
  ): Promise<UpdatePlayoffWinnerResultDto> {
    if (user.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentService.isUserAdminForTournament(user.role, user.id, body.tournamentId))) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }
    return await this.playoffsService.updatePlayoffWinner(body);
  }

  /**
   * GET /api/playoffs/getAll
   * Returns all playoffs names and IDs.
   */
  @Get('getAll')
  @Public()
  async getAllPlayoffs(): Promise<PlayoffSummaryDto[]> {
    return await this.playoffsService.getAllPlayoffs();
  }

  /**
   * GET /api/playoffs/:tournamentId
   * Returns the bracket config + entries for a tournament.
   */
  @Get(':tournamentId')
  @Public()
  async getPlayoffBracket(
    @Param('tournamentId') tournamentId: string,
  ): Promise<PlayoffBracketFullResponseDto> {
    const id = parseInt(tournamentId, 10);
    if (isNaN(id)) {
      throw new HttpException(
        'Invalid tournament ID',
        HttpStatus.BAD_REQUEST,
      );
    }
    return await this.playoffsService.getPlayoffBracketFull(id);
  }

  /**
   * POST /api/playoffs/schedule
   * Creates a schedule and sends playoff email to both players.
   */
  @Post('schedule')
  async createPlayoffSchedule(
    @Body() body: CreatePlayoffScheduleDto,
    @CurrentUser() user: JwtPayloadDto,
  ): Promise<CreatePlayoffScheduleResultDto> {
    const { usaPlayerId, ussrPlayerId, usaSeed, ussrSeed, tournamentId, randomSides, bo, due_date } = body;

    if (user.role !== USER_ROLES.SUPERADMIN && !(await this.tournamentService.isUserAdminForTournament(user.role, user.id, tournamentId))) {
      throw new HttpException('Insufficient permissions', HttpStatus.FORBIDDEN);
    }

    if (!usaPlayerId || !ussrPlayerId || !tournamentId || !due_date) {
      throw new HttpException(
        'Missing required fields: usaPlayerId, ussrPlayerId, tournamentId, due_date',
        HttpStatus.BAD_REQUEST,
      );
    }

    const [userUsa, userUssr] = await Promise.all([
      this.usersService.getUserById(usaPlayerId),
      this.usersService.getUserById(ussrPlayerId),
    ]);

    if (!userUsa || !userUssr) {
      throw new HttpException(
        'One or both players not found',
        HttpStatus.NOT_FOUND,
      );
    }

    const dueDate = new Date(due_date);
    const dueDateFormatted = dueDate.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const gameCode = this.scheduleService.generateCode()
    let bestOf = null
    if (bo) bestOf = Number(bo)

    const schedule = await this.scheduleService.addSchedulePlayers(
      usaPlayerId,
      ussrPlayerId,
      tournamentId,
      dueDate,
      gameCode,
      bestOf,
      randomSides
    );
    const tournament = await this.tournamentService.getTournamentsById([tournamentId.toString()])

    const playerUsa = `${userUsa.first_name} ${userUsa.last_name} Seed: ${usaSeed} (Playdek: ${userUsa.playdek_name})`;
    const playerUssr = `${userUssr.first_name} ${userUssr.last_name} Seed: ${ussrSeed} (Playdek: ${userUssr.playdek_name})`;

    const smtpConfig: SMTPConfig = {
      host: process.env.SMTP_HOST || 'localhost',
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER_JUNTA || '',
      password: process.env.SMTP_PWD_JUNTA || '',
    };

    const destEmails = [userUsa.email, userUssr.email].filter(Boolean) as string[];

    let emailSent = false;
// && process.env.NODE_ENV !== 'development'
    if (destEmails.length > 0) {
      const usaSeedn = Number(usaSeed)
      const ussrSeedn = Number(ussrSeed)
      let higher = null
      let lower = null
      // lower seed is "higher", don't forget
      if(usaSeedn < ussrSeedn) {
        higher = playerUsa
        lower = playerUssr
      } else {
         higher = playerUssr
         lower = playerUsa
      }

      await this.emailService.sendPlayoffsEmail(
        destEmails,
        tournament[0].tournament_name,
        dueDateFormatted,
        higher,
        lower,
        smtpConfig,
      );
      emailSent = true;
    }

    return {
      success: true,
      message: 'Playoff schedule created and email sent successfully',
      scheduleId: schedule.id,
      emailSent,
    };
  }
}
