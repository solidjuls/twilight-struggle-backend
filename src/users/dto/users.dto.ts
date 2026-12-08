import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UserDto {
  @ApiProperty({ description: 'User ID' })
  id: string;

  @ApiProperty({ description: 'User display name' })
  name: string;

  @ApiPropertyOptional({ description: 'Country code' })
  countryCode?: string;

  @ApiPropertyOptional({ description: 'Player rating' })
  rating?: number;
}

export class UserWithEmailDto extends UserDto {
  @ApiProperty({ description: 'User email' })
  email: string;
}

export class UserDetailDto {
  @ApiProperty({ description: 'User ID' })
  id: string;

  @ApiProperty({ description: 'First name' })
  first_name: string;

  @ApiProperty({ description: 'Last name' })
  last_name: string;

  @ApiProperty({ description: 'Playdek username' })
  playdek_name: string;

  @ApiProperty({ description: 'User email' })
  email: string;

  @ApiPropertyOptional({ description: 'Discord user ID' })
  discord_user_id?: string;

  @ApiPropertyOptional({ description: 'Phone number' })
  phone_number?: string;

  @ApiPropertyOptional({ description: 'Last login timestamp' })
  last_login_at?: string;

  @ApiPropertyOptional({ description: 'Preferred gaming platform' })
  preferred_gaming_platform?: string;

  @ApiPropertyOptional({ description: 'Preferred game duration' })
  preferred_game_duration?: string;

  @ApiPropertyOptional({ description: 'Timezone ID' })
  timezone_id?: string;

  @ApiPropertyOptional({ description: 'City information' })
  cities?: {
    id: string;
    name: string;
  };

  @ApiPropertyOptional({ description: 'Country information' })
  countries?: {
    id: string;
    country_name: string;
    tld_code: string;
  };

  @ApiPropertyOptional({ description: 'Player rating' })
  rating?: number;
}

export class GetUsersQueryDto {
  @ApiPropertyOptional({ description: 'Filter by tournament ID' })
  tournamentId?: string;

  @ApiPropertyOptional({ description: 'Page number' })
  page?: string;

  @ApiPropertyOptional({ description: 'Page size' })
  pageSize?: string;

  @ApiPropertyOptional({ description: 'Search term' })
  search?: string;

  @ApiPropertyOptional({ description: 'Include email in response' })
  includeEmail?: string;

  @ApiPropertyOptional({ description: 'Legacy: tournament ID' })
  t?: string;

  @ApiPropertyOptional({ description: 'Legacy: page' })
  p?: string;

  @ApiPropertyOptional({ description: 'Legacy: sort order' })
  pso?: string;
}

export class UsersListResponse {
  @ApiProperty({ description: 'List of users', type: [UserDto] })
  results: UserDto[];

  @ApiProperty({ description: 'Total number of rows' })
  totalRows: number;

  @ApiProperty({ description: 'Current page number' })
  currentPage: number;

  @ApiProperty({ description: 'Total number of pages' })
  totalPages: number;
}

export class CreateUserDto {
  @ApiProperty({ description: 'First name' })
  first_name: string;

  @ApiProperty({ description: 'Last name' })
  last_name: string;

  @ApiProperty({ description: 'Playdek username' })
  playdek_name: string;

  @ApiProperty({ description: 'User email' })
  email: string;

  @ApiProperty({ description: 'User password' })
  password: string;

  @ApiPropertyOptional({ description: 'Phone number' })
  phone_number?: string;

  @ApiPropertyOptional({ description: 'Preferred gaming platform' })
  preferredGamingPlatform?: string;

  @ApiPropertyOptional({ description: 'Preferred game duration' })
  preferredGameDuration?: string;

  @ApiPropertyOptional({ description: 'City ID' })
  city?: number;

  @ApiPropertyOptional({ description: 'Country ID' })
  country?: number;

  @ApiPropertyOptional({ description: 'reCAPTCHA verification token' })
  recaptchaToken?: string;
}

export class UpdateUserDto {
  @ApiPropertyOptional({ description: 'First name' })
  firstName?: string;

  @ApiPropertyOptional({ description: 'Last name' })
  lastName?: string;

  @ApiPropertyOptional({ description: 'Playdek username' })
  playdek_name?: string;

  @ApiPropertyOptional({ description: 'Discord user ID' })
  discord_user_id?: string | null;

  @ApiPropertyOptional({ description: 'Phone number' })
  phone?: string;

  @ApiPropertyOptional({ description: 'Preferred gaming platform' })
  preferredGamingPlatform?: string;

  @ApiPropertyOptional({ description: 'Preferred game duration' })
  preferredGameDuration?: string;

  @ApiPropertyOptional({ description: 'City ID' })
  city?: number;

  @ApiPropertyOptional({ description: 'Country ID' })
  country?: number;

  @ApiPropertyOptional({ description: 'New password' })
  password?: string;
}

export class UpdatePasswordDto {
  @ApiProperty({ description: 'Current password' })
  currentPassword: string;

  @ApiProperty({ description: 'New password' })
  newPassword: string;

  @ApiProperty({ description: 'Confirm new password' })
  confirmPassword: string;
}

export class BanUserDto {
  @ApiProperty({ description: 'Whether user is banned' })
  banned: boolean;
}
