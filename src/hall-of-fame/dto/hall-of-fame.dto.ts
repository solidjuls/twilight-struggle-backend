import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class HallOfFameQueryDto {
  @ApiPropertyOptional({ description: 'Season filter' })
  season?: string;

  @ApiPropertyOptional({ description: 'League type filter' })
  league?: string;
}

export class PlayerDto {
  @ApiPropertyOptional({ description: 'Player user ID', nullable: true })
  id: string | null;

  @ApiProperty({ description: 'Player display name' })
  name: string;
}

export class HallOfFameEntryDto {
  @ApiProperty({ description: 'Hall of fame entry ID' })
  id: string;

  @ApiProperty({ description: 'Season identifier' })
  season: string;

  @ApiProperty({ description: 'League type' })
  league_type: string;

  @ApiPropertyOptional({ description: 'Link to tournament or replay', nullable: true })
  link: string | null;

  @ApiPropertyOptional({ description: 'Number of players', nullable: true })
  players: number | null;

  @ApiPropertyOptional({ description: 'Winner user ID', nullable: true })
  winner_id: string | null;

  @ApiPropertyOptional({ description: 'Second place user ID', nullable: true })
  second_id: string | null;

  @ApiPropertyOptional({ description: 'Third place user ID', nullable: true })
  third_id: string | null;

  @ApiPropertyOptional({ description: 'Winner country flag code', nullable: true })
  flag1: string | null;

  @ApiPropertyOptional({ description: 'Second place country flag code', nullable: true })
  flag2: string | null;

  @ApiPropertyOptional({ description: 'Third place country flag code', nullable: true })
  flag3: string | null;

  @ApiPropertyOptional({ description: 'Winner player details', nullable: true, type: () => PlayerDto })
  winner: PlayerDto | null;

  @ApiPropertyOptional({ description: 'Second place player details', nullable: true, type: () => PlayerDto })
  second: PlayerDto | null;

  @ApiPropertyOptional({ description: 'Third place player details', nullable: true, type: () => PlayerDto })
  third: PlayerDto | null;
}

