import { Controller, Post, Body, UseGuards, HttpCode, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CloudTaskGuard } from './guards/cloud-task.guard';
import { EmailService, SMTPConfig } from '../email/email.service';
import { EmailLogService } from '../email-log/email-log.service';
import { ShrkbotService } from '../shrkbot/shrkbot.service';
import { ScheduleService } from '../schedule/schedule.service';
import { TaskQueueService, EmailTaskPayload, DiscordTaskPayload } from '../task-queue/task-queue.service';
import { Public } from '../auth/decorators/public.decorator';

@Controller('tasks')
@Public()
@UseGuards(CloudTaskGuard)
export class TasksController {
  private readonly logger = new Logger(TasksController.name);

  constructor(
    private readonly emailService: EmailService,
    private readonly emailLogService: EmailLogService,
    private readonly shrkbotService: ShrkbotService,
    private readonly scheduleService: ScheduleService,
    private readonly taskQueueService: TaskQueueService,
    private readonly configService: ConfigService,
  ) {}

  @Post('send-email')
  @HttpCode(HttpStatus.OK)
  async sendEmail(@Body() payload: EmailTaskPayload) {
    const smtpConfig: SMTPConfig = {
      host: this.configService.get<string>('SMTP_HOST', 'localhost'),
      port: parseInt(this.configService.get<string>('SMTP_PORT', '587')),
      secure: this.configService.get<string>('SMTP_SECURE', 'true') === 'true',
      user: this.configService.get<string>('SMTP_USER_JUNTA', ''),
      password: this.configService.get<string>('SMTP_PWD_JUNTA', ''),
    };

    // TODO: TEST MODE — remove before deploying to production
    const TEST_RECIPIENT = 'juli.arnalot@gmail.com';
    const originalRecipients = [...payload.to];
    payload.to = [TEST_RECIPIENT];
    this.logger.log(`[TEST MODE] Redirected email: original=${originalRecipients.join(',')} → ${TEST_RECIPIENT}`);

    const success = await this.emailService.sendEmail(
      {
        to: payload.to,
        subject: `[TEST] ${payload.subject}`,
        html: `<p><strong>⚠️ TEST MODE — Original recipients: ${originalRecipients.join(', ')}</strong></p><hr/>${payload.html}`,
        text: payload.text,
      },
      smtpConfig,
    );

    for (const recipient of payload.to) {
      await this.emailLogService.logEmail({
        recipient,
        emailType: payload.type,
        success,
        gameCode: payload.gameCode,
        usaPlayerId: payload.usaPlayerId ? BigInt(payload.usaPlayerId) : undefined,
        ussrPlayerId: payload.ussrPlayerId ? BigInt(payload.ussrPlayerId) : undefined,
      });
    }

    if (!success) {
      this.logger.error(`Email task failed: type=${payload.type}, to=${payload.to.join(',')}`);
      throw new Error(`Failed to send email to ${payload.to.join(',')}`);
    }

    return { success: true };
  }

  @Post('notify-discord')
  @HttpCode(HttpStatus.OK)
  async notifyDiscord(@Body() payload: DiscordTaskPayload) {
    // TODO: TEST MODE — Discord disabled for testing, restore shrkbot calls before production
    this.logger.log(
      `[TEST MODE] Discord notification skipped — type=${payload.type}, gameId=${payload.gameId || 'N/A'}, tournamentId=${payload.tournamentId || 'N/A'}`,
    );
    return { success: true, testMode: true };

    // --- Original code (restore before production) ---
    // try {
    //   switch (payload.type) {
    //     case 'sync-game':
    //       await this.shrkbotService.pushGame(BigInt(payload.gameId!));
    //       break;
    //     case 'sync-tournament':
    //       await this.shrkbotService.pushTournamentLineage(payload.tournamentId!);
    //       break;
    //     case 'delete-game':
    //       await this.shrkbotService.deleteGame(BigInt(payload.gameId!));
    //       break;
    //     case 'delete-tournament':
    //       await this.shrkbotService.deleteTournament(payload.tournamentId!);
    //       break;
    //     default:
    //       this.logger.warn(`Unknown Discord task type: ${payload.type}`);
    //   }
    //
    //   this.logger.log(`Discord task completed: type=${payload.type}`);
    //   return { success: true };
    // } catch (error) {
    //   this.logger.error(`Discord task failed: type=${payload.type}, error=${error.message}`);
    //   throw error;
    // }
  }

  @Post('daily-reminders')
  @HttpCode(HttpStatus.OK)
  async dailyReminders() {
    const limit = parseInt(this.configService.get<string>('GMAIL_DAILY_SEND_LIMIT', '300'));
    const sentToday = await this.emailLogService.countToday();
    let remaining = limit - sentToday;

    this.logger.log(`Daily reminders: sent=${sentToday}, limit=${limit}, remaining=${remaining}`);

    if (remaining <= 0) {
      this.logger.warn('Daily email limit reached, skipping reminders');
      return { success: false, reason: 'limit-reached', sentToday, limit };
    }

    const schedules = await this.scheduleService.getReminderEligibleSchedules(359);
    this.logger.log(`Found ${schedules.length} eligible schedules for reminders`);

    if (schedules.length === 0) {
      return { success: true, enqueued: 0 };
    }

    const buckets = this.bucketSchedulesByDaysRemaining(schedules);
    const priority: Array<'1d' | '5d' | '15d' | '30d'> = ['1d', '5d', '15d', '30d'];
    let enqueued = 0;

    for (const bucket of priority) {
      if (remaining <= 0) break;

      const bucketSchedules = buckets[bucket] || [];
      this.logger.log(`Bucket ${bucket}: ${bucketSchedules.length} schedules`);

      for (const schedule of bucketSchedules) {
        if (remaining <= 0) break;

        const usaPlayerId = BigInt(schedule.usaPlayer.id);
        const ussrPlayerId = BigInt(schedule.ussrPlayer.id);
        const emailType = `reminder-${bucket}`;

        const alreadySent = await this.emailLogService.hasReminderBeenSent(
          schedule.gameCode,
          usaPlayerId,
          ussrPlayerId,
          emailType,
        );

        if (alreadySent) {
          this.logger.log(`Skipping ${emailType} for game ${schedule.gameCode} — already sent`);
          continue;
        }

        const destEmails = [schedule.usaPlayer.email, schedule.ussrPlayer.email].filter(Boolean);
        if (destEmails.length === 0) continue;

        const daysLeft = this.getDaysLeft(schedule.dueDate);
        const daysLeftText = this.getDaysLeftText(daysLeft);
        const subject = this.getReminderSubject(schedule.gameCode, daysLeft);

        const html = this.emailService.reminderBodyEmail(
          schedule.gameCode,
          daysLeftText,
          schedule.dueDate.slice(0, 10),
          schedule.usaPlayer.name,
          schedule.usaPlayer.playdekName,
          schedule.usaPlayer.timezone,
          schedule.ussrPlayer.name,
          schedule.ussrPlayer.playdekName,
          schedule.ussrPlayer.timezone,
        );

        await this.taskQueueService.enqueueEmailTask({
          type: emailType as EmailTaskPayload['type'],
          to: destEmails,
          subject,
          html,
          gameCode: schedule.gameCode,
          usaPlayerId: schedule.usaPlayer.id,
          ussrPlayerId: schedule.ussrPlayer.id,
        });

        remaining--;
        enqueued++;
      }
    }

    this.logger.log(`Daily reminders: enqueued ${enqueued} email tasks`);
    return { success: true, enqueued };
  }

  private bucketSchedulesByDaysRemaining(
    schedules: Array<{ gameCode: string; dueDate: string; usaPlayer: any; ussrPlayer: any }>,
  ): Record<'1d' | '5d' | '15d' | '30d', typeof schedules> {
    const buckets: Record<'1d' | '5d' | '15d' | '30d', typeof schedules> = {
      '1d': [],
      '5d': [],
      '15d': [],
      '30d': [],
    };

    for (const schedule of schedules) {
      const daysLeft = this.getDaysLeft(schedule.dueDate);

      if (daysLeft <= 1) {
        buckets['1d'].push(schedule);
      } else if (daysLeft <= 5) {
        buckets['5d'].push(schedule);
      } else if (daysLeft <= 15) {
        buckets['15d'].push(schedule);
      } else if (daysLeft <= 30) {
        buckets['30d'].push(schedule);
      }
    }

    return buckets;
  }

  private getDaysLeft(dueDate: string): number {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const due = new Date(dueDate);
    due.setHours(0, 0, 0, 0);
    return Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  }

  private getDaysLeftText(daysLeft: number): string {
    if (daysLeft < 0) return `is due ${Math.abs(daysLeft)} days`;
    if (daysLeft <= 1) return 'is due tomorrow';
    if (daysLeft <= 5) return 'is in less than 5 days';
    if (daysLeft <= 15) return 'is in less than 15 days';
    return 'is in less than 30 days';
  }

  private getReminderSubject(gameCode: string, daysLeft: number): string {
    if (daysLeft <= 0) {
      return `ITSL Season 16 – Game ${gameCode} is due`;
    }
    return `ITSL Season 16 - Game ${gameCode} ALERT`;
  }
}
