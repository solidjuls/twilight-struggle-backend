
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class GameRatingDto {
  @ApiProperty({ description: 'Current rating after the game' })
  rating: number;

  @ApiProperty({ description: 'Rating before the game' })
  previousRating: number;
}

export class GetGameChartQueryDto {
  @ApiProperty({ description: 'Chart type filter' })
  type: 'winType';

  @ApiProperty({ description: 'User ID to fetch chart data for' })
  userId: string;

  @ApiProperty({ description: 'Start date for the chart range (ISO string)' })
  fromDate: string;
}

export class GameDto {
  @ApiProperty({ description: 'Game unique identifier' })
  id: string;

  @ApiProperty({ description: 'USA player user ID' })
  usaPlayerId: string;

  @ApiProperty({ description: 'USSR player user ID' })
  ussrPlayerId: string;

  @ApiProperty({ description: 'Rating difference for the USA player after this game' })
  usaRatingDifference: number;

  @ApiProperty({ description: 'Rating difference for the USSR player after this game' })
  ussrRatingDifference: number;

  @ApiProperty({ description: 'Tournament ID the game belongs to' })
  tournamentId: string;

  @ApiProperty({ description: 'Game code (e.g. scenario or ruleset identifier)' })
  game_code: string;

  @ApiProperty({ description: 'Date the game was reported' })
  reported_at: Date;

  @ApiProperty({ description: 'Game winner: "1" (USA), "2" (USSR), or "3" (Draw)' })
  gameWinner: string;

  @ApiProperty({ description: 'Turn number when the game ended', nullable: true })
  endTurn: number | null;

  @ApiProperty({ description: 'Mode/manner in which the game ended', nullable: true })
  endMode: string | null;

  @ApiProperty({ description: 'Date the game was played' })
  gameDate: Date;

  @ApiProperty({ description: 'Optional first video URL', nullable: true })
  video1: string | null;

  @ApiProperty({ description: 'Game video URL' })
  videoURL: string;

  @ApiProperty({ description: 'ID of the user who reported the game', nullable: true })
  reporter_id: string | null;

  @ApiProperty({ description: 'USA player country code' })
  usaCountryCode: string;

  @ApiProperty({ description: 'USSR player country code' })
  ussrCountryCode: string;

  @ApiProperty({ description: 'USA player display name' })
  usaPlayer: string;

  @ApiProperty({ description: 'USSR player display name' })
  ussrPlayer: string;

  @ApiProperty({ description: 'USA player rating details', type: () => GameRatingDto })
  ratingsUSA: GameRatingDto;

  @ApiProperty({ description: 'USSR player rating details', type: () => GameRatingDto })
  ratingsUSSR: GameRatingDto;
}

export type GameWinner = "1" | "2" | "3";

export class SeedType {
  @ApiProperty({ description: 'User ID', type: String })
  userId: bigint;

  @ApiProperty({ description: 'Seed number for the player' })
  seed: number;
}

export class SubmitGameDto {
  @ApiPropertyOptional({ description: 'Schedule ID associated with this game' })
  scheduleId?: string;

  @ApiProperty({ description: 'Game winner: "1" (USA), "2" (USSR), or "3" (Draw)' })
  gameWinner: GameWinner;

  @ApiProperty({ description: 'Game code identifier' })
  gameCode: string;

  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: string;

  @ApiProperty({ description: 'USA player user ID' })
  usaPlayerId: string;

  @ApiProperty({ description: 'USSR player user ID' })
  ussrPlayerId: string;

  @ApiProperty({ description: 'Turn number when the game ended' })
  endTurn: string;

  @ApiProperty({ description: 'End mode/manner of the game' })
  endMode: string;

  @ApiPropertyOptional({ description: 'Optional video URL' })
  video1?: string;
}

export class RecreateGameDto {
  @ApiPropertyOptional({ description: 'Original game ID to recreate from' })
  oldId?: string;

  @ApiPropertyOptional({ description: 'Game date (ISO string)' })
  gameDate?: string;

  @ApiPropertyOptional({ description: 'Whether to insert the recreated game' })
  insert?: boolean;

  @ApiPropertyOptional({ description: 'Operation type' })
  op?: 'delete';

  @ApiProperty({ description: 'Game winner: "1" (USA), "2" (USSR), or "3" (Draw)' })
  gameWinner: GameWinner;

  @ApiProperty({ description: 'Game code identifier' })
  gameCode: string;

  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: string;

  @ApiProperty({ description: 'USA player user ID' })
  usaPlayerId: string;

  @ApiProperty({ description: 'USSR player user ID' })
  ussrPlayerId: string;

  @ApiProperty({ description: 'Turn number when the game ended' })
  endTurn: string;

  @ApiProperty({ description: 'End mode/manner of the game' })
  endMode: string;

  @ApiPropertyOptional({ description: 'Optional video URL' })
  video1?: string;

  @ApiPropertyOptional({ description: 'Schedule ID' })
  scheduleId?: string;
}

export class SubmitGameRequestDto {
  @ApiProperty({ description: 'Game submission data', type: () => SubmitGameDto })
  data: SubmitGameDto;
}

export class GetGamesQueryDto {
  @ApiPropertyOptional({ description: 'Game ID filter' })
  id?: string;

  @ApiPropertyOptional({ description: 'Page number' })
  p?: string;

  @ApiPropertyOptional({ description: 'Number of results per page' })
  pageSize?: string;

  @ApiPropertyOptional({ description: 'Comma-separated user IDs to filter by' })
  userFilter?: string;

  @ApiPropertyOptional({ description: 'Comma-separated tournament IDs to filter by' })
  toFilter?: string;

  @ApiPropertyOptional({ description: 'Set to "true" to filter games with videos' })
  video?: string;
}

export class GameListResponse {
  @ApiProperty({ description: 'List of games', type: () => [GameDto] })
  results: GameDto[];

  @ApiProperty({ description: 'Total number of matching rows' })
  totalRows: number;
}

export class CreateGameDto {
  @ApiProperty({ description: 'USA player user ID' })
  usaPlayerId: string;

  @ApiProperty({ description: 'USSR player user ID' })
  ussrPlayerId: string;

  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: string;

  @ApiProperty({ description: 'Game code identifier' })
  gameCode: string;

  @ApiProperty({ description: 'Game winner' })
  gameWinner: string;

  @ApiProperty({ description: 'Turn number when the game ended' })
  endTurn: string;

  @ApiProperty({ description: 'End mode/manner of the game' })
  endMode: string;

  @ApiProperty({ description: 'Date the game was played (ISO string)' })
  gameDate: string;

  @ApiPropertyOptional({ description: 'Optional video URL' })
  video1?: string;
}

export class UpdateGameDto {
  @ApiProperty({ description: 'Game ID to update' })
  id: string;

  @ApiProperty({ description: 'USA player user ID' })
  usaPlayerId: string;

  @ApiProperty({ description: 'USSR player user ID' })
  ussrPlayerId: string;

  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: string;

  @ApiProperty({ description: 'Game code identifier' })
  gameCode: string;

  @ApiProperty({ description: 'Game winner' })
  gameWinner: string;

  @ApiProperty({ description: 'Turn number when the game ended' })
  endTurn: string;

  @ApiProperty({ description: 'End mode/manner of the game' })
  endMode: string;

  @ApiProperty({ description: 'Date the game was played (ISO string)' })
  gameDate: string;

  @ApiPropertyOptional({ description: 'Optional video URL' })
  video1?: string;
}

export class GameFilterDto {
  @ApiPropertyOptional({ description: 'Game ID filter' })
  id?: number;

  @ApiPropertyOptional({ description: 'Array of user IDs to filter by', type: () => [Number] })
  userFilter?: number[];

  @ApiPropertyOptional({ description: 'Array of tournament IDs to filter by', type: () => [Number] })
  toFilter?: number[];

  @ApiPropertyOptional({ description: 'Whether to filter games with videos' })
  video?: boolean;
}


export class PlayerRatingDto {
  @ApiProperty({ description: 'Player user ID' })
  id: string;

  @ApiProperty({ description: 'Player rank in the leaderboard' })
  rank: number;

  @ApiProperty({ description: 'Player display name' })
  name: string;

  @ApiProperty({ description: 'Player first name' })
  first_name: string;

  @ApiProperty({ description: 'Player last name' })
  last_name: string;

  @ApiPropertyOptional({ description: 'Player country code' })
  countryCode?: string;

  @ApiPropertyOptional({ description: 'Player country name' })
  country_name?: string;

  @ApiProperty({ description: 'Player rating value' })
  rating: number;

  @ApiPropertyOptional({ description: 'Player Playdek username' })
  playdek_name?: string;
}

export class PlayerRatingHistoryDto {
  @ApiProperty({ description: 'User ID to fetch rating history for' })
  userId: string;

  @ApiProperty({ description: 'Start date as a timestamp/number' })
  fromDate: number;
}

export class PlayerRatingListResponse {
  @ApiProperty({ description: 'List of player ratings', type: () => [PlayerRatingDto] })
  results: PlayerRatingDto[];

  @ApiProperty({ description: 'Total number of matching rows' })
  totalRows: number;

  @ApiProperty({ description: 'Current page number' })
  currentPage: number;

  @ApiProperty({ description: 'Total number of pages' })
  totalPages: number;
}

export class GetPlayerRatingsQueryDto {
  @ApiPropertyOptional({ description: 'Page number (legacy parameter)' })
  p?: string;

  @ApiPropertyOptional({ description: 'Page size (legacy parameter)' })
  pso?: string;

  @ApiPropertyOptional({ description: 'Page number' })
  page?: string;

  @ApiPropertyOptional({ description: 'Number of results per page' })
  pageSize?: string;

  @ApiPropertyOptional({ description: 'Comma-separated player IDs to filter by' })
  playerFilter?: string;

  @ApiPropertyOptional({ description: 'Country ID to filter by' })
  countrySelected?: string;

  @ApiPropertyOptional({ description: 'Playdek name filter' })
  playdeck?: string;

  @ApiPropertyOptional({ description: 'Sort direction for results' })
  orderDirection?: 'asc' | 'desc';
}
