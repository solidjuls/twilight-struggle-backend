import { Controller, Post, Get, Query, Body, HttpCode, HttpStatus, HttpException, UseGuards } from '@nestjs/common';
import { EmailService, SMTPConfig } from './email.service';
import { Public, USER_ROLES } from '../auth/decorators/auth.decorators';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayloadDto } from '../auth/dto/auth.dto';
import { TournamentsService } from '../tournaments/tournaments.service';
import { ScheduleService } from '../schedule/schedule.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface TestEmailDto {
  to: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPassword: string;
}

interface SendEmailDto {
  to: string[];
  subject: string;
  html?: string;
  text?: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPassword: string;
}

interface ReminderDto {
  gameCode: string;
  daysLeft: number;
  dueDate: string;
  usaEmail: string;
  ussrEmail: string;
  usaPlayerFullName: string;
  usaPlaydekName: string;
  ussrPlayerFullName: string;
  ussrPlaydekName: string;
  usaTimezone: string;
  ussrTimezone: string;
}

interface PlayerReminderDto {
  gameCode: string;
  playerName: string;
  playerEmail: string;
}

interface PlayerReminderBody {
  data: PlayerReminderDto[];
  ghostOp?: boolean;
  bothOp?: boolean;
}

@Controller('email')
@UseGuards(JwtAuthGuard)
export class EmailController {
  constructor(
    private emailService: EmailService,
    private tournamentsService: TournamentsService,
    private scheduleService: ScheduleService,
  ) {}

  @Post('test')
  @HttpCode(HttpStatus.OK)
  async sendTestEmail(@Body() testEmailDto: TestEmailDto, @CurrentUser() user: JwtPayloadDto) {
    if (user.role !== USER_ROLES.SUPERADMIN) {
      throw new HttpException('Only superadmins can send test emails', HttpStatus.FORBIDDEN);
    }

    const smtpConfig: SMTPConfig = {
      host: testEmailDto.smtpHost,
      port: testEmailDto.smtpPort,
      secure: testEmailDto.smtpSecure,
      user: testEmailDto.smtpUser,
      password: testEmailDto.smtpPassword,
    };

    try {
      const success = await this.emailService.sendTestEmail(testEmailDto.to, smtpConfig);
      
      return {
        success,
        message: success 
          ? 'Test email sent successfully!' 
          : 'Failed to send test email. Please check your SMTP configuration.',
      };
    } catch (error) {
      return {
        success: false,
        message: 'Error sending test email: ' + error.message,
      };
    }
  }

  @Post('send')
  @HttpCode(HttpStatus.OK)
  async sendEmail(@Body() sendEmailDto: SendEmailDto, @CurrentUser() user: JwtPayloadDto) {
    if (user.role !== USER_ROLES.SUPERADMIN) {
      throw new HttpException('Only superadmins can send emails', HttpStatus.FORBIDDEN);
    }

    const smtpConfig: SMTPConfig = {
      host: sendEmailDto.smtpHost,
      port: sendEmailDto.smtpPort,
      secure: sendEmailDto.smtpSecure,
      user: sendEmailDto.smtpUser,
      password: sendEmailDto.smtpPassword,
    };

    try {
      const success = await this.emailService.sendEmail({
        to: sendEmailDto.to,
        subject: sendEmailDto.subject,
        html: sendEmailDto.html,
        text: sendEmailDto.text,
      }, smtpConfig);

      return {
        success,
        message: success
          ? 'Email sent successfully!'
          : 'Failed to send email. Please check your SMTP configuration.',
      };
    } catch (error) {
      return {
        success: false,
        message: 'Error sending email: ' + error.message,
      };
    }
  }

  @Post('reminders')
  @HttpCode(HttpStatus.OK)
  async sendReminders(@Body() reminders: ReminderDto[], @CurrentUser() user: JwtPayloadDto) {
    const isAdmin = await this.tournamentsService.isUserAdminForTournament(
      user.role,
      user.id,
      359,
    );

    if (!isAdmin) {
      throw new HttpException(
        'You are not admin of this tournament',
        HttpStatus.FORBIDDEN,
      );
    }

    const smtpConfig: SMTPConfig = {
      host: process.env.SMTP_HOST || 'localhost',
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER_JUNTA || '',
      password: process.env.SMTP_PWD_JUNTA || '',
    };

    const results = [];
    const transporter = this.emailService.createTransporter(smtpConfig);

    try {
      await transporter.verify();
    } catch (error) {
      return { success: false, total: reminders.length, results: [], error: error.message };
    }

    for (const reminder of reminders) {
      const destEmails = [reminder.usaEmail, reminder.ussrEmail].filter(Boolean);

      try {
        const success = await this.emailService.sendReminderEmail(
          destEmails,
          reminder.gameCode,
          reminder.daysLeft,
          reminder.dueDate,
          reminder.usaPlayerFullName,
          reminder.usaPlaydekName,
          reminder.usaTimezone,
          reminder.ussrPlayerFullName,
          reminder.ussrPlaydekName,
          reminder.ussrTimezone,
          smtpConfig,
          transporter,
        );

        results.push({
          gameCode: reminder.gameCode,
          success,
        });
      } catch (error) {
        results.push({
          gameCode: reminder.gameCode,
          success: false,
          error: error.message,
        });
      }
    }

    transporter.close();

    return {
      success: true,
      total: reminders.length,
      results,
    };
  }

  @Post('player-reminder')
  @HttpCode(HttpStatus.OK)
  async sendPlayerReminder(
    @Body() body: PlayerReminderBody,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    const isAdmin = await this.tournamentsService.isUserAdminForTournament(
      user.role,
      user.id,
      359,
    );

    if (!isAdmin) {
      throw new HttpException(
        'You are not admin of this tournament',
        HttpStatus.FORBIDDEN,
      );
    }

    const smtpConfig: SMTPConfig = {
      host: process.env.SMTP_HOST || 'localhost',
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER_JUNTA || '',
      password: process.env.SMTP_PWD_JUNTA || '',
    };

    const results = [];
    const bodyType = body.bothOp ? 'both-op' : 'ghost-op';
    const transporter = this.emailService.createTransporter(smtpConfig);

    try {
      await transporter.verify();
    } catch (error) {
      return { success: false, total: body.data.length, results: [], error: error.message };
    }

    for (const reminder of body.data) {
      try {
        const success = await this.emailService.sendPlayerReminderEmail(
          reminder.playerEmail,
          reminder.playerName,
          reminder.gameCode,
          smtpConfig,
          bodyType,
          transporter,
        );

        results.push({
          gameCode: reminder.gameCode,
          playerName: reminder.playerName,
          success,
        });
      } catch (error) {
        results.push({
          gameCode: reminder.gameCode,
          playerName: reminder.playerName,
          success: false,
          error: error.message,
        });
      }
    }

    transporter.close();

    return {
      success: true,
      total: body.data.length,
      results,
    };
  }

  @Get('overdue-games')
  @HttpCode(HttpStatus.OK)
  async getOverdueGames(
    @Query('tournamentId') tournamentId: string,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    const isAdmin = await this.tournamentsService.isUserAdminForTournament(
      user.role,
      user.id,
      359,
    );

    if (!isAdmin) {
      throw new HttpException(
        'You are not admin of this tournament',
        HttpStatus.FORBIDDEN,
      );
    }

    const tournamentIdNum = Number(tournamentId);
    if (!tournamentIdNum) {
      throw new HttpException(
        'tournamentId is required',
        HttpStatus.BAD_REQUEST,
      );
    }

    const overdueGames = await this.scheduleService.getOverdueSchedules(tournamentIdNum);

    return {
      success: true,
      total: overdueGames.length,
      games: overdueGames,
    };
  }
}
