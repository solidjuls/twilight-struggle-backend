import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ description: 'User email address' })
  mail: string;

  @ApiProperty({ description: 'User password' })
  pwd: string;

  @ApiPropertyOptional({ description: 'Remember me — persists cookie for 30 days if true' })
  rememberMe?: boolean;
}

export class ImpersonateDto {
  @ApiProperty({ description: 'Email of the user to impersonate' })
  email: string;
}

export class AuthResponseDto {
  @ApiProperty({ description: 'User display name' })
  name: string;

  @ApiProperty({ description: 'User email address' })
  email: string;

  @ApiProperty({ description: 'Unique user identifier' })
  id: string;

  @ApiProperty({ description: 'User role ID' })
  role: number;
}

export class JwtPayloadDto {
  @ApiProperty({ description: 'User email address' })
  mail: string;

  @ApiProperty({ description: 'User display name' })
  name: string;

  @ApiProperty({ description: 'User role ID' })
  role: number;

  @ApiProperty({ description: 'Unique user identifier' })
  id: string;

  @ApiPropertyOptional({ description: 'Token issued-at timestamp' })
  iat?: number;

  @ApiPropertyOptional({ description: 'Token expiration timestamp' })
  exp?: number;
}

export class UserFromTokenDto {
  @ApiProperty({ description: 'Unique user identifier' })
  id: number;

  @ApiProperty({ description: 'Playdek username' })
  playdek_name: string;

  @ApiProperty({ description: 'User email address' })
  mail: string;

  @ApiProperty({ description: 'User role ID' })
  role: number;
}

export class ResetPasswordDto {
  @ApiPropertyOptional({ description: 'User email address' })
  mail?: string;

  @ApiPropertyOptional({ description: 'Password reset token' })
  token?: string;

  @ApiPropertyOptional({ description: 'Current password' })
  pwd?: string;

  @ApiPropertyOptional({ description: 'New password' })
  newPassword?: string;
}

export class CreateUserDto {
  @ApiProperty({ description: 'User email address' })
  email: string;

  @ApiProperty({ description: 'User password' })
  password: string;

  @ApiProperty({ description: 'Playdek username' })
  playdek_name: string;

  @ApiPropertyOptional({ description: 'User first name' })
  first_name?: string;

  @ApiPropertyOptional({ description: 'User last name' })
  last_name?: string;

  @ApiPropertyOptional({ description: 'User role ID' })
  role_id?: number;
}

export class RegisterUserDto {
  @ApiProperty({ description: 'User email address' })
  email: string;

  @ApiProperty({ description: 'User password' })
  password: string;

  @ApiProperty({ description: 'Password confirmation' })
  confirmPassword: string;

  @ApiProperty({ description: 'User first name' })
  firstName: string;

  @ApiProperty({ description: 'User last name' })
  lastName: string;

  @ApiProperty({ description: 'Playdek username' })
  playdek_name: string;

  @ApiPropertyOptional({ description: 'Country ID' })
  countryId?: string;

  @ApiPropertyOptional({ description: 'City ID' })
  cityId?: string;

  @ApiPropertyOptional({ description: 'Phone number' })
  phoneNumber?: string;

  @ApiPropertyOptional({ description: 'Preferred gaming platform' })
  preferredGamingPlatform?: string;

  @ApiPropertyOptional({ description: 'Preferred game duration' })
  preferredGameDuration?: string;
}

export class RegisterUserResponse {
  @ApiProperty({ description: 'Whether the registration was successful' })
  success: boolean;

  @ApiProperty({ description: 'Response message' })
  message: string;

  @ApiProperty({ description: 'Registered user details' })
  user: {
    name: string;
    email: string;
    id: string;
    role: number;
  };
}

export class EmailVerifyRequestDto {
  @ApiProperty({ description: 'Email address to verify' })
  email: string;
}

export class EmailVerifyConfirmDto {
  @ApiProperty({ description: 'Email verification token' })
  token: string;
}

export class EmailVerifyResponse {
  @ApiProperty({ description: 'Whether the verification was successful' })
  success: boolean;

  @ApiProperty({ description: 'Response message' })
  message: string;
}
