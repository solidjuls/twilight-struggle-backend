import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class EmailLogService {
  private readonly logger = new Logger(EmailLogService.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async logEmail(params: {
    recipient: string;
    emailType: string;
    success: boolean;
    gameCode?: string;
    usaPlayerId?: bigint;
    ussrPlayerId?: bigint;
  }): Promise<void> {
    try {
      await this.databaseService.email_log.create({
        data: {
          recipient: params.recipient,
          email_type: params.emailType,
          success: params.success,
          game_code: params.gameCode || null,
          usa_player_id: params.usaPlayerId || null,
          ussr_player_id: params.ussrPlayerId || null,
        },
      });

      if (params.success) {
        this.logger.log(`Email logged: type=${params.emailType}, recipient=${params.recipient}`);
      } else {
        this.logger.warn(`Email failure logged: type=${params.emailType}, recipient=${params.recipient}`);
      }
    } catch (error) {
      this.logger.error(`Failed to write email_log entry: ${error.message}`);
    }
  }

  async countToday(): Promise<number> {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    return this.databaseService.email_log.count({
      where: {
        sent_at: { gte: startOfToday },
        success: true,
      },
    });
  }

  async hasReminderBeenSent(
    gameCode: string,
    usaPlayerId: bigint,
    ussrPlayerId: bigint,
    emailType: string,
  ): Promise<boolean> {
    const count = await this.databaseService.email_log.count({
      where: {
        game_code: gameCode,
        usa_player_id: usaPlayerId,
        ussr_player_id: ussrPlayerId,
        email_type: emailType,
        success: true,
      },
    });

    return count > 0;
  }
}
