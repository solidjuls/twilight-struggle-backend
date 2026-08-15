export class ScheduleDto {
  id: string;
  gameWinner: string | null;
  gameDate: string | null;
  dueDate: string;
  randomSides?: boolean;
  bestOf?: number | null
  gameCode: string;
  gameResultsId: string | null;
  nameUsa: string;
  nameUssr: string;
  idUsa: string;
  idUssr: string;
  countryUsa: string | null;
  countryUssr: string | null;
  tournamentName: string;
  tournamentId: string;
}

export class GetSchedulesQueryDto {
  userId?: string; // User ID to filter schedules
  tournamentId?: string; // Tournament ID to filter schedules
  page?: string; // Page number for pagination
  pageSize?: string; // Number of items per page
  onlyPending?: string; // Filter only pending games (without results) - 'true' or 'false'
  orderBy?: 'dueDate' | 'gameDate' | 'tournamentName'; // Field to order by
  orderDirection?: 'asc' | 'desc'; // Order direction
  fullSchedule?: boolean; // view full tournament schedule
  missingGames?: boolean; // admin: return all unplayed games (game_results_id is null)

  // Legacy parameters for backward compatibility
  uid?: string; // userId (legacy)
  t?: string; // tournament IDs (comma-separated) (legacy)
  u?: string; // userFilter (legacy)
  p?: string; // page (legacy)
  pso?: string; // pageSize (legacy)
  a?: string; // adminView (1 or 0) (legacy)
}

export class CreateScheduleDto {
  scheduleId?: number; // existing schedule ID — if present, updates instead of creating
  usa: string; // USA player ID
  ussr: string; // USSR player ID
  t: number; // tournament ID
  d: Date; // due date
  r: boolean; // is random
  gc: string; // game code
  randomSides?: boolean; // random sides
  best_of?: 1 | 3 | 5 | 7 | null;
}

export class CsvScheduleRow {
  due_date: string;
  game_code: string;
  usa_player_id: string;
  ussr_player_id: string;
  random?: 1 | 0
}

export class UploadCsvScheduleDto {
  file: CsvScheduleRow[];
  tournament: string;
}

export class UpdateScheduleDto {
  tournaments_id: number;
  game_code: string;
  usa_player_id: string | null;
  ussr_player_id: string | null;
  due_date: string;
  game_results_id?: bigint | null;
  id: number;
}

export class ReplacePlayersDto {
  pold: string; // old player ID
  pnew: string; // new player ID
  t: number; // tournament ID
}

export class DeletePlayerDto {
  u: number; // user ID to delete
  t: number; // tournament ID
}

export class ValidateScheduleDto {
  usaPlayerId: number;
  id: number;
  ussrPlayerId: number;
  gameCode: string;
  tournamentId: number;
}

export class ScheduleValidationResult {
  game_results_id: bigint | null;
  id: number;
}

export class ScheduleUpdateResult {
  id: number;
  tournaments_id: number;
  game_code: string;
  usa_player_id: string | null;
  ussr_player_id: string | null;
  due_date: Date;
  game_results_id: bigint | null;
  created_at: Date | null;
  updated_at: Date | null;
  best_of: number | null;
}

export class ScheduleListResponse {
  results: ScheduleDto[];
  totalRows: number;
  currentPage: number;
  totalPages: number;
  userTournaments?: any[];
  defaultTournament?: string;
}

export interface UpcomingScheduleDto {
  idUsa: string;
  idUssr: string;
  nameUsa: string;
  nameUssr: string;
  emailUsa: string;
  emailUssr: string;
  playdekUsa: string;
  playdekUssr: string;
  timezoneUsa: string;
  timezoneUssr: string;
  gameCode: string;
  dueDate: string;
}

export interface GetUpcomingSchedulesQueryDto {
  tournamentId: string;
  days: '1' | '5' | '15' | '30';
  includePast?: boolean;
}
