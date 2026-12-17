import { Module } from '@nestjs/common';
import { BestOfService } from './best-of.service';
import { DatabaseModule } from '../database/database.module';
import { ScheduleModule } from '../schedule/schedule.module';
import { PlayoffsModule } from '../playoffs/playoffs.module';

@Module({
  imports: [DatabaseModule, ScheduleModule, PlayoffsModule],
  providers: [BestOfService],
  exports: [BestOfService],
})
export class BestOfModule {}
