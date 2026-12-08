import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './database/database.module';
import { TournamentsModule } from './tournaments/tournaments.module';
import { AuthModule } from './auth/auth.module';
import { ScheduleModule } from './schedule/schedule.module';
import { GamesModule } from './games/games.module';
import { UsersModule } from './users/users.module';
import { CountriesModule } from './countries/countries.module';
import { CitiesModule } from './cities/cities.module';
import { RatingModule } from './rating/rating.module';
import { StandingsModule } from './standings/standings.module';
import { EmailModule } from './email/email.module';
import { HallOfFameModule } from './hall-of-fame/hall-of-fame.module';
import { PlayoffsModule } from './playoffs/playoffs.module';
import { HomepageModule } from './homepage/homepage.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { TasksModule } from './tasks/tasks.module';
import { TaskQueueModule } from './task-queue/task-queue.module';
import { EmailLogModule } from './email-log/email-log.module';
import { RecaptchaModule } from './recaptcha/recaptcha.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ThrottlerModule.forRoot([{
      ttl: 60000,
      limit: 100,
    }]),
    DatabaseModule,
    AuthModule,
    TournamentsModule,
    ScheduleModule,
    GamesModule,
    UsersModule,
    CountriesModule,
    CitiesModule,
    RatingModule,
    StandingsModule,
    EmailModule,
    HallOfFameModule,
    PlayoffsModule,
    HomepageModule,
    TaskQueueModule,
    EmailLogModule,
    TasksModule,
    RecaptchaModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule {}
