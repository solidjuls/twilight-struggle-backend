import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PlayoffEntryDto {
  @ApiPropertyOptional({ description: 'Playoff entry ID' })
  id?: number;

  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: number;

  @ApiProperty({ description: 'Next bracket square identifier' })
  nextSquare: string;

  @ApiProperty({ description: 'Current playoff square identifier' })
  playoffSquare: string;

  @ApiPropertyOptional({ description: 'Player user ID', nullable: true })
  userId: number | null;

  @ApiProperty({ description: 'Seed number in bracket' })
  seed: number;
}

export class PlayoffBracketResponseDto {
  @ApiProperty({ description: 'Bracket entry ID' })
  id: string;

  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: string;

  @ApiPropertyOptional({ description: 'Player user ID', nullable: true })
  userId: number | null;

  @ApiProperty({ description: 'Seed number in bracket' })
  seed: number;

  @ApiProperty({ description: 'Current playoff square identifier' })
  playoffSquare: string;

  @ApiProperty({ description: 'Next bracket square identifier' })
  nextSquare: string;

  @ApiPropertyOptional({ description: 'Player display name' })
  userName?: string;

  @ApiPropertyOptional({ description: 'Player country code' })
  countryCode?: string;

  @ApiProperty({ description: 'Whether this user is the winner' })
  winnerUserId: boolean;
}

export class CreatePlayoffBracketResultDto {
  @ApiProperty({ description: 'Operation success status' })
  success: boolean;

  @ApiProperty({ description: 'Result message' })
  message: string;

  @ApiProperty({ description: 'Number of bracket entries created' })
  bracketEntriesCreated: number;

  @ApiProperty({ description: 'Number of schedules created' })
  schedulesCreated: number;
}

export class BracketConfigDto {
  @ApiProperty({ description: 'Match container ID prefix' })
  matchContainerPrefix: string;

  @ApiProperty({ description: 'Round definitions' })
  rounds: {
    key: string;
    title: string;
    subtitle?: string;
    slotIdPrefix: string;
    slotIds: string[];
  }[];
}

export class PlayoffSummaryDto {
  @ApiProperty({ description: 'Playoff tournament ID' })
  id: number;

  @ApiProperty({ description: 'Playoff tournament name' })
  name: string;

  @ApiPropertyOptional({ description: 'Parent tournament ID' })
  parentTournamentId: number | null;

  @ApiPropertyOptional({ description: 'Parent tournament name' })
  parentTournamentName: string | null;

  @ApiPropertyOptional({ description: 'Bracket configuration' })
  bracketConfig: BracketConfigDto | null;
}

export class PlayoffBracketFullResponseDto {
  @ApiProperty({ description: 'Bracket configuration' })
  config: BracketConfigDto;

  @ApiProperty({ description: 'Bracket entries' })
  entries: PlayoffBracketResponseDto[];
}

export class CreatePlayoffScheduleDto {
  @ApiProperty({ description: 'USA player user ID' })
  usaPlayerId: string;

  @ApiProperty({ description: 'USSR player user ID' })
  ussrPlayerId: string;

  @ApiProperty({ description: 'USA player seed' })
  usaSeed: string;

  @ApiProperty({ description: 'USSR player seed' })
  ussrSeed: string;

  @ApiProperty({ description: 'Whether to randomize sides' })
  randomSides: boolean;

  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: number;

  @ApiProperty({ description: 'Tournament name' })
  tournamentName: string;

  @ApiProperty({ description: 'Game code identifier' })
  gameCode: string;

  @ApiProperty({ description: 'Due date for the match' })
  due_date: Date;

  @ApiProperty({ description: 'Best of format (e.g., bo3, bo5)' })
  bo: string;
}

export class CreatePlayoffScheduleResultDto {
  @ApiProperty({ description: 'Operation success status' })
  success: boolean;

  @ApiProperty({ description: 'Result message' })
  message: string;

  @ApiPropertyOptional({ description: 'Created schedule ID' })
  scheduleId?: number;

  @ApiPropertyOptional({ description: 'Whether reminder email was sent' })
  emailSent?: boolean;
}

export class UpdatePlayoffBracketResultDto {
  @ApiProperty({ description: 'Operation success status' })
  success: boolean;

  @ApiProperty({ description: 'Result message' })
  message: string;

  @ApiProperty({ description: 'Number of bracket entries updated' })
  updatedEntries: number;
}

export class UpdatePlayoffWinnerDto {
  @ApiProperty({ description: 'Bracket entry ID' })
  id: number;

  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: number;

  @ApiProperty({ description: 'User ID of the winner' })
  winnerUserId: boolean;
}

export class UpdatePlayoffWinnerResultDto {
  @ApiProperty({ description: 'Operation success status' })
  success: boolean;

  @ApiProperty({ description: 'Result message' })
  message: string;
}
