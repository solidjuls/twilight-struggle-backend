
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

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
