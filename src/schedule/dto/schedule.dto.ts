import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ScheduleDto {
  @ApiProperty({ description: 'Schedule entry ID' })
  id: string;

  @ApiPropertyOptional({ description: 'Winner of the game', nullable: true })
  gameWinner: string | null;

  @ApiPropertyOptional({ description: 'Date the game was played', nullable: true })
  gameDate: string | null;

  @ApiProperty({ description: 'Due date for the game' })
  dueDate: string;

  @ApiPropertyOptional({ description: 'Whether sides are randomly assigned' })
  randomSides?: boolean;

  @ApiPropertyOptional({ description: 'Best of series length', nullable: true })
  bestOf?: number | null;

  @ApiPropertyOptional({ description: 'Best of series identifier', nullable: true })
  boSeriesId?: string | null;

  @ApiProperty({ description: 'Game code identifier' })
  gameCode: string;

  @ApiPropertyOptional({ description: 'Game results ID', nullable: true })
  gameResultsId: string | null;

  @ApiProperty({ description: 'USA player name' })
  nameUsa: string;

  @ApiProperty({ description: 'USSR player name' })
  nameUssr: string;

  @ApiProperty({ description: 'USA player user ID' })
  idUsa: string;

  @ApiProperty({ description: 'USSR player user ID' })
  idUssr: string;

  @ApiPropertyOptional({ description: 'USA player country', nullable: true })
  countryUsa: string | null;

  @ApiPropertyOptional({ description: 'USSR player country', nullable: true })
  countryUssr: string | null;

  @ApiProperty({ description: 'Tournament name' })
  tournamentName: string;

  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: string;
}

export class GetSchedulesQueryDto {
  @ApiPropertyOptional({ description: 'User ID to filter schedules' })
  userId?: string;

  @ApiPropertyOptional({ description: 'Tournament ID to filter schedules' })
  tournamentId?: string;

  @ApiPropertyOptional({ description: 'Page number for pagination' })
  page?: string;

  @ApiPropertyOptional({ description: 'Number of items per page' })
  pageSize?: string;

  @ApiPropertyOptional({ description: "Filter only pending games (without results) - 'true' or 'false'" })
  onlyPending?: string;

  @ApiPropertyOptional({ description: 'Field to order by', enum: ['dueDate', 'gameDate', 'tournamentName'] })
  orderBy?: 'dueDate' | 'gameDate' | 'tournamentName';

  @ApiPropertyOptional({ description: 'Order direction', enum: ['asc', 'desc'] })
  orderDirection?: 'asc' | 'desc';

  @ApiPropertyOptional({ description: 'View full tournament schedule' })
  fullSchedule?: boolean;

  @ApiPropertyOptional({ description: 'Admin: return all unplayed games (game_results_id is null)' })
  missingGames?: boolean;

  @ApiPropertyOptional({ description: 'userId (legacy)' })
  uid?: string;

  @ApiPropertyOptional({ description: 'Tournament IDs, comma-separated (legacy)' })
  t?: string;

  @ApiPropertyOptional({ description: 'User filter (legacy)' })
  u?: string;

  @ApiPropertyOptional({ description: 'Page (legacy)' })
  p?: string;

  @ApiPropertyOptional({ description: 'Page size (legacy)' })
  pso?: string;

  @ApiPropertyOptional({ description: 'Admin view flag, 1 or 0 (legacy)' })
  a?: string;
}

export class CreateScheduleDto {
  @ApiPropertyOptional({ description: 'Existing schedule ID — if present, updates instead of creating' })
  scheduleId?: number;

  @ApiProperty({ description: 'USA player ID' })
  usa: string;

  @ApiProperty({ description: 'USSR player ID' })
  ussr: string;

  @ApiProperty({ description: 'Tournament ID' })
  t: number;

  @ApiProperty({ description: 'Due date' })
  d: Date;

  @ApiProperty({ description: 'Whether sides are random' })
  r: boolean;

  @ApiProperty({ description: 'Game code' })
  gc: string;

  @ApiPropertyOptional({ description: 'Random sides' })
  randomSides?: boolean;

  @ApiPropertyOptional({ description: 'Best of series length', enum: [1, 3, 5, 7], nullable: true })
  best_of?: 1 | 3 | 5 | 7 | null;
}

export class CsvScheduleRow {
  @ApiProperty({ description: 'Due date for the game' })
  due_date: string;

  @ApiProperty({ description: 'Game code' })
  game_code: string;

  @ApiProperty({ description: 'USA player ID' })
  usa_player_id: string;

  @ApiProperty({ description: 'USSR player ID' })
  ussr_player_id: string;

  @ApiPropertyOptional({ description: 'Whether sides are random (1=yes, 0=no)' })
  random?: 1 | 0;
}

export class UploadCsvScheduleDto {
  @ApiProperty({ description: 'CSV rows to upload', type: [CsvScheduleRow] })
  file: CsvScheduleRow[];

  @ApiProperty({ description: 'Tournament ID' })
  tournament: string;
}

export class UpdateScheduleDto {
  @ApiProperty({ description: 'Tournament ID' })
  tournaments_id: number;

  @ApiProperty({ description: 'Game code' })
  game_code: string;

  @ApiPropertyOptional({ description: 'USA player ID', nullable: true })
  usa_player_id: string | null;

  @ApiPropertyOptional({ description: 'USSR player ID', nullable: true })
  ussr_player_id: string | null;

  @ApiProperty({ description: 'Due date' })
  due_date: string;

  @ApiPropertyOptional({ description: 'Game results ID', nullable: true })
  game_results_id?: bigint | null;

  @ApiProperty({ description: 'Schedule entry ID' })
  id: number;
}

export class ReplacePlayersDto {
  @ApiProperty({ description: 'Old player ID to replace' })
  pold: string;

  @ApiProperty({ description: 'New player ID' })
  pnew: string;

  @ApiProperty({ description: 'Tournament ID' })
  t: number;
}

export class DeletePlayerDto {
  @ApiProperty({ description: 'User ID to delete' })
  u: number;

  @ApiProperty({ description: 'Tournament ID' })
  t: number;
}

export class ValidateScheduleDto {
  @ApiProperty({ description: 'USA player ID' })
  usaPlayerId: number;

  @ApiProperty({ description: 'Schedule entry ID' })
  id: number;

  @ApiProperty({ description: 'USSR player ID' })
  ussrPlayerId: number;

  @ApiProperty({ description: 'Game code' })
  gameCode: string;

  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: number;
}

export class ScheduleValidationResult {
  @ApiPropertyOptional({ description: 'Game results ID', nullable: true })
  game_results_id: bigint | null;

  @ApiProperty({ description: 'Schedule entry ID' })
  id: number;
}

export class ScheduleUpdateResult {
  @ApiProperty({ description: 'Schedule entry ID' })
  id: number;

  @ApiProperty({ description: 'Tournament ID' })
  tournaments_id: number;

  @ApiProperty({ description: 'Game code' })
  game_code: string;

  @ApiPropertyOptional({ description: 'USA player ID', nullable: true })
  usa_player_id: string | null;

  @ApiPropertyOptional({ description: 'USSR player ID', nullable: true })
  ussr_player_id: string | null;

  @ApiProperty({ description: 'Due date' })
  due_date: Date;

  @ApiPropertyOptional({ description: 'Game results ID', nullable: true })
  game_results_id: bigint | null;

  @ApiPropertyOptional({ description: 'Creation timestamp', nullable: true })
  created_at: Date | null;

  @ApiPropertyOptional({ description: 'Last update timestamp', nullable: true })
  updated_at: Date | null;

  @ApiPropertyOptional({ description: 'Best of series length', nullable: true })
  best_of: number | null;

  @ApiPropertyOptional({ description: 'Best of series identifier', nullable: true })
  bo_series_id: string | null;
}

export class ScheduleListResponse {
  @ApiProperty({ description: 'List of schedule entries', type: [ScheduleDto] })
  results: ScheduleDto[];

  @ApiProperty({ description: 'Total number of rows' })
  totalRows: number;

  @ApiProperty({ description: 'Current page number' })
  currentPage: number;

  @ApiProperty({ description: 'Total number of pages' })
  totalPages: number;

  @ApiPropertyOptional({ description: 'User tournaments' })
  userTournaments?: any[];

  @ApiPropertyOptional({ description: 'Default tournament ID' })
  defaultTournament?: string;
}

export class UpcomingScheduleDto {
  @ApiProperty({ description: 'USA player user ID' })
  idUsa: string;

  @ApiProperty({ description: 'USSR player user ID' })
  idUssr: string;

  @ApiProperty({ description: 'USA player name' })
  nameUsa: string;

  @ApiProperty({ description: 'USSR player name' })
  nameUssr: string;

  @ApiProperty({ description: 'USA player email' })
  emailUsa: string;

  @ApiProperty({ description: 'USSR player email' })
  emailUssr: string;

  @ApiProperty({ description: 'USA player Playdek identifier' })
  playdekUsa: string;

  @ApiProperty({ description: 'USSR player Playdek identifier' })
  playdekUssr: string;

  @ApiProperty({ description: 'USA player timezone' })
  timezoneUsa: string;

  @ApiProperty({ description: 'USSR player timezone' })
  timezoneUssr: string;

  @ApiProperty({ description: 'Game code' })
  gameCode: string;

  @ApiProperty({ description: 'Due date for the game' })
  dueDate: string;
}

export class GetUpcomingSchedulesQueryDto {
  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: string;

  @ApiProperty({ description: 'Number of days to look ahead', enum: ['1', '5', '15', '30'] })
  days: '1' | '5' | '15' | '30';

  @ApiPropertyOptional({ description: 'Whether to include past schedules' })
  includePast?: boolean;
}
