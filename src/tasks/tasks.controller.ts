import { Controller, Post, Body, UseGuards, HttpCode, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle } from '@nestjs/throttler';
import { CloudTaskGuard } from './guards/cloud-task.guard';
import { EmailService, SMTPConfig } from '../email/email.service';
import { EmailLogService } from '../email-log/email-log.service';
import { ShrkbotService } from '../shrkbot/shrkbot.service';
import { ScheduleService } from '../schedule/schedule.service';
import { TaskQueueService, EmailTaskPayload, DiscordTaskPayload } from '../task-queue/task-queue.service';
import { Public } from '../auth/decorators/public.decorator';

@Controller('tasks')
@Public()
@SkipThrottle()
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
    // TODO: TEST MODE — email sending disabled, restore SMTP code before production
    this.logger.log(
      `[EMAIL SENT] type=${payload.type}, scheduleId=${payload.scheduleId || 'N/A'}, gameCode=${payload.gameCode || 'N/A'}, to=${payload.to.join(',')}`,
    );

    // Only log reminder emails to email_log (for dedup tracking)
    // Game-submitted emails to tournament admins are not tracked
    const isReminder = payload.type.startsWith('reminder-');
    if (isReminder) {
      for (const recipient of payload.to) {
        await this.emailLogService.logEmail({
          recipient,
          emailType: payload.type,
          success: true,
          scheduleId: payload.scheduleId,
          gameCode: payload.gameCode,
          usaPlayerId: payload.usaPlayerId ? BigInt(payload.usaPlayerId) : undefined,
          ussrPlayerId: payload.ussrPlayerId ? BigInt(payload.ussrPlayerId) : undefined,
        });
      }
    }

    return { success: true };

    // --- Original code (restore before production) ---
    // const smtpConfig: SMTPConfig = {
    //   host: this.configService.get<string>('SMTP_HOST', 'localhost'),
    //   port: parseInt(this.configService.get<string>('SMTP_PORT', '587')),
    //   secure: this.configService.get<string>('SMTP_SECURE', 'true') === 'true',
    //   user: this.configService.get<string>('SMTP_USER_JUNTA', ''),
    //   password: this.configService.get<string>('SMTP_PWD_JUNTA', ''),
    // };
    //
    // const TEST_RECIPIENT = 'juli.arnalot@gmail.com';
    // const originalRecipients = [...payload.to];
    // payload.to = [TEST_RECIPIENT];
    // this.logger.log(`[TEST MODE] Redirected email: original=${originalRecipients.join(',')} → ${TEST_RECIPIENT}`);
    //
    // const success = await this.emailService.sendEmail(
    //   {
    //     to: payload.to,
    //     subject: `[TEST] ${payload.subject}`,
    //     html: `<p><strong>⚠️ TEST MODE — Original recipients: ${originalRecipients.join(', ')}</strong></p><hr/>${payload.html}`,
    //     text: payload.text,
    //   },
    //   smtpConfig,
    // );
    //
    // for (const recipient of payload.to) {
    //   await this.emailLogService.logEmail({
    //     recipient,
    //     emailType: payload.type,
    //     success,
    //     gameCode: payload.gameCode,
    //     usaPlayerId: payload.usaPlayerId ? BigInt(payload.usaPlayerId) : undefined,
    //     ussrPlayerId: payload.ussrPlayerId ? BigInt(payload.ussrPlayerId) : undefined,
    //   });
    // }
    //
    // if (!success) {
    //   this.logger.error(`Email task failed: type=${payload.type}, to=${payload.to.join(',')}`);
    //   throw new Error(`Failed to send email to ${payload.to.join(',')}`);
    // }
    //
    // return { success: true };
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

    const now = new Date();
    now.setHours(0, 0, 0, 0);

    // Bucket definitions: [name, emailType, dueDateRange]
    const buckets: Array<{
      name: '1d' | '5d' | '15d' | '30d';
      emailType: string;
      range: { gte: Date; lte: Date };
    }> = [
      { name: '1d', emailType: 'reminder-1d', range: { gte: new Date(0), lte: new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000) } },
      { name: '5d', emailType: 'reminder-5d', range: { gte: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000), lte: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000) } },
      { name: '15d', emailType: 'reminder-15d', range: { gte: new Date(now.getTime() + 6 * 24 * 60 * 60 * 1000), lte: new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000) } },
      { name: '30d', emailType: 'reminder-30d', range: { gte: new Date(now.getTime() + 16 * 24 * 60 * 60 * 1000), lte: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) } },
    ];

    let enqueued = 0;

    for (const bucket of buckets) {
      if (remaining <= 0) break;

      // Single query: gets eligible schedules AND filters out already-sent reminders
      const schedules = await this.scheduleService.getReminderEligibleSchedules(359, bucket.emailType, bucket.range);
      this.logger.log(`Bucket ${bucket.name}: ${schedules.length} schedules (dedup applied in query)`);

      for (const schedule of schedules) {
        if (remaining <= 0) break;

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
          type: bucket.emailType as EmailTaskPayload['type'],
          to: destEmails,
          subject,
          html,
          scheduleId: schedule.scheduleId,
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
