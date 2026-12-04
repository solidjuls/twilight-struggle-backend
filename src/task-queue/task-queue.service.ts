import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CloudTasksClient } from '@google-cloud/tasks';

export interface EmailTaskPayload {
  type: 'game-submitted' | 'reminder-30d' | 'reminder-15d' | 'reminder-5d' | 'reminder-1d';
  to: string[];
  subject: string;
  html: string;
  text?: string;
  scheduleId?: number;
  gameCode?: string;
  usaPlayerId?: string;
  ussrPlayerId?: string;
}

export interface DiscordTaskPayload {
  type: 'sync-game' | 'sync-tournament' | 'delete-game' | 'delete-tournament';
  gameId?: string;
  tournamentId?: number;
}

@Injectable()
export class TaskQueueService implements OnModuleInit {
  private readonly logger = new Logger(TaskQueueService.name);
  private client: CloudTasksClient;
  private readonly projectId: string;
  private readonly location: string;
  private readonly parentPath: string;
  private readonly serviceUrl: string;
  private readonly serviceAccountEmail: string;
  private readonly enabled: boolean;

  constructor(private readonly configService: ConfigService) {
    this.projectId = this.configService.get<string>('GCP_PROJECT_ID', '');
    this.location = this.configService.get<string>('GCP_REGION', 'us-central1');
    this.serviceUrl = this.configService.get<string>('SERVICE_URL', '');
    this.serviceAccountEmail = this.configService.get<string>('CLOUD_TASKS_SERVICE_ACCOUNT', '');
    this.enabled = !!this.projectId && !!this.serviceUrl;

    if (this.enabled) {
      this.parentPath = `projects/${this.projectId}/locations/${this.location}`;
      this.client = new CloudTasksClient();
    }
  }

  onModuleInit() {
    if (!this.enabled) {
      this.logger.warn(
        'Cloud Tasks not configured (missing GCP_PROJECT_ID or SERVICE_URL). Tasks will be logged but not enqueued.',
      );
    }
  }

  async enqueueEmailTask(payload: EmailTaskPayload): Promise<void> {
    if (!this.enabled) {
      this.logger.log(`[DRY-RUN] Email task: type=${payload.type}, to=${payload.to.join(',')}`);
      return;
    }

    await this.enqueue('email-queue', `${this.serviceUrl}/api/tasks/send-email`, payload);
  }

  async enqueueDiscordTask(payload: DiscordTaskPayload): Promise<void> {
    if (!this.enabled) {
      this.logger.log(`[DRY-RUN] Discord task: type=${payload.type}, gameId=${payload.gameId}`);
      return;
    }

    await this.enqueue('discord-queue', `${this.serviceUrl}/api/tasks/notify-discord`, payload);
  }

  private async enqueue(queueName: string, url: string, payload: unknown): Promise<void> {
    const task = {
      httpRequest: {
        httpMethod: 'POST' as const,
        url,
        headers: {
          'Content-Type': 'application/json',
        },
        body: Buffer.from(JSON.stringify(payload)).toString('base64'),
        ...(this.serviceAccountEmail && {
          oidcToken: {
            serviceAccountEmail: this.serviceAccountEmail,
          },
        }),
      },
    };

    const queuePath = `${this.parentPath}/queues/${queueName}`;

    try {
      const [response] = await this.client.createTask({
        parent: queuePath,
        task,
      });
      this.logger.log(`Task enqueued: ${queueName}, name=${response.name}`);
    } catch (error) {
      this.logger.error(`Failed to enqueue task to ${queueName}: ${error.message}`);
      throw error;
    }
  }
}
