import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TournamentDto {
  @ApiProperty({ description: 'Unique tournament identifier' })
  id: string;

  @ApiProperty({ description: 'Tournament name' })
  tournament_name: string;

  @ApiProperty({ description: 'Tournament status ID' })
  status_id: number;

  @ApiProperty({ description: 'Whether the tournament has a waitlist' })
  waitlist: boolean;

  @ApiPropertyOptional({ description: 'Tournament starting date', nullable: true })
  starting_date: Date | null;

  @ApiProperty({ description: 'Array of admin user IDs', type: [String] })
  adminId: string[];

  @ApiProperty({ description: 'Array of admin names', type: [String] })
  adminName: string[];

  @ApiPropertyOptional({ description: 'Tournament description', nullable: true })
  description?: string | null;

  @ApiPropertyOptional({ description: 'Creation timestamp', nullable: true })
  created_at?: Date | null;

  @ApiPropertyOptional({ description: 'Last update timestamp', nullable: true })
  updated_at?: Date | null;
}

export class RegisteredPlayerDto {
  @ApiProperty({ description: 'Registration ID' })
  registrationId: number;

  @ApiProperty({ description: 'Player email address' })
  email: string;

  @ApiProperty({ description: 'Registration timestamp' })
  registeredAt: Date;

  @ApiPropertyOptional({ description: 'Player user ID' })
  userId?: string;

  @ApiProperty({ description: 'Player name' })
  name: string;

  @ApiPropertyOptional({ description: 'Player country code' })
  countryCode?: string;
}

export class RegisteredPlayerPublicDto {
  @ApiProperty({ description: 'Registration ID' })
  registrationId: number;

  @ApiProperty({ description: 'Registration status' })
  status: string;

  @ApiProperty({ description: 'Registration timestamp' })
  registeredAt: Date;

  @ApiPropertyOptional({ description: 'Player user ID' })
  userId?: string;

  @ApiProperty({ description: 'Player name' })
  name: string;

  @ApiPropertyOptional({ description: 'Player country code' })
  countryCode?: string;
}

export class WaitlistPlayerDto {
  @ApiProperty({ description: 'Waitlist entry ID' })
  waitlistId: number;

  @ApiProperty({ description: 'Player email (empty for non-admin users)' })
  email: string;

  @ApiProperty({ description: 'Waitlist timestamp' })
  waitlistedAt: Date;

  @ApiPropertyOptional({ description: 'Player user ID' })
  userId?: string;

  @ApiProperty({ description: 'Player name' })
  name: string;

  @ApiPropertyOptional({ description: 'Player country code' })
  countryCode?: string;
}

export class WaitlistPlayerPublicDto {
  @ApiProperty({ description: 'Waitlist entry ID' })
  waitlistId: number;

  @ApiProperty({ description: 'Waitlist timestamp' })
  waitlistedAt: Date;

  @ApiPropertyOptional({ description: 'Player user ID' })
  userId?: string;

  @ApiProperty({ description: 'Player name' })
  name: string;

  @ApiPropertyOptional({ description: 'Player country code' })
  countryCode?: string;
}

export class GetTournamentsQueryDto {
  @ApiPropertyOptional({ description: 'Tournament ID filter' })
  id?: string;

  @ApiPropertyOptional({ description: 'Tournament status filter' })
  status?: string;

  @ApiPropertyOptional({ description: 'Players filter' })
  players?: string;
}

export class CreateTournamentDto {
  @ApiProperty({ description: 'Tournament name' })
  tournamentName: string;

  @ApiProperty({ description: 'Tournament status' })
  status: number;

  @ApiPropertyOptional({ description: 'Whether the tournament has a waitlist' })
  waitlist?: boolean;

  @ApiPropertyOptional({ description: 'Admin user IDs' })
  admins?: string;

  @ApiPropertyOptional({ description: 'Tournament starting date' })
  startingDate?: Date;

  @ApiPropertyOptional({ description: 'Tournament description' })
  description?: string;
}

export class UpdateTournamentDto {
  @ApiProperty({ description: 'Tournament ID' })
  id: number;

  @ApiPropertyOptional({ description: 'Tournament name' })
  tournamentName?: string;

  @ApiPropertyOptional({ description: 'Tournament status' })
  status?: number;

  @ApiPropertyOptional({ description: 'Whether the tournament has a waitlist' })
  waitlist?: boolean;

  @ApiPropertyOptional({ description: 'Tournament starting date' })
  startingDate?: Date;

  @ApiPropertyOptional({ description: 'Tournament description' })
  description?: string;
}

export class RegisterTournamentDto {
  @ApiProperty({ description: 'Tournament ID' })
  id: number;

  @ApiProperty({ description: 'User ID registering for the tournament' })
  userId: string;
}

export class AddTournamentAdminDto {
  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: number;

  @ApiProperty({ description: 'User ID to add as admin' })
  userId: string;
}

export class RemoveTournamentAdminDto {
  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: number;

  @ApiProperty({ description: 'User ID to remove as admin' })
  userId: string;
}

export class TournamentAdminDto {
  @ApiProperty({ description: 'Admin user ID' })
  userId: string;

  @ApiProperty({ description: 'Admin name' })
  name: string;

  @ApiPropertyOptional({ description: 'Admin email (only visible to admins)' })
  email?: string;
}

export class UpdateTournamentStatusDto {
  @ApiProperty({ description: 'Tournament ID' })
  tournamentId: number;

  @ApiProperty({ description: 'New status (2=START_REGISTRATION, 3=CLOSE_REGISTRATION, 4=START_TOURNAMENT, 5=CLOSE_TOURNAMENT)' })
  status: number;
}

export class CreateSubtournamentDto {
  @ApiProperty({ description: 'Subtournament name' })
  tournamentName: string;

  @ApiPropertyOptional({ description: 'Subtournament description' })
  description?: string;

  @ApiPropertyOptional({ description: 'Subtournament starting date' })
  startingDate?: Date;
}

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

