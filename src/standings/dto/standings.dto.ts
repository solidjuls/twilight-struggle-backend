import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StandingsQueryDto {
  @ApiProperty({ description: 'Tournament ID' })
  id: string;

  @ApiPropertyOptional({ description: 'Division name' })
  division?: string;
}

export class PlayerStandingDto {
  @ApiProperty({ description: 'Player user ID' })
  userId: string;

  @ApiProperty({ description: 'Player display name' })
  name: string;

  @ApiPropertyOptional({ description: 'Secondary name (country)' })
  secondaryName?: string;

  @ApiProperty({ description: 'Standing group name' })
  standingName: string;

  @ApiProperty({ description: 'Top-level domain country code' })
  tldCode: string;

  @ApiProperty({ description: 'Number of games won' })
  gamesWon: number;

  @ApiProperty({ description: 'Number of games lost' })
  gamesLost: number;

  @ApiProperty({ description: 'Number of games tied' })
  gamesTied: number;

  @ApiProperty({ description: 'Win rate percentage' })
  winRate: number;

  @ApiProperty({ description: 'Strength of schedule score' })
  sos: number;

  @ApiProperty({ description: 'Standing order within group (1-based)' })
  standingOrder: number;

  @ApiProperty({ description: 'Playoff order within secondary name (1-based)' })
  playoffOrder: number;
}
