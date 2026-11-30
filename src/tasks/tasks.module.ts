import { Module } from '@nestjs/common';
import { TasksController } from './tasks.controller';
import { EmailModule } from '../email/email.module';
import { EmailLogModule } from '../email-log/email-log.module';
import { ShrkbotModule } from '../shrkbot/shrkbot.module';
import { ScheduleModule } from '../schedule/schedule.module';
import { TaskQueueModule } from '../task-queue/task-queue.module';

@Module({
  imports: [EmailModule, EmailLogModule, ShrkbotModule, ScheduleModule, TaskQueueModule],
  controllers: [TasksController],
})
export class TasksModule {}
