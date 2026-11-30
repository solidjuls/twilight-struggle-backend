import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CountryDto {
  @ApiProperty({ description: 'Unique country identifier' })
  id: string;

  @ApiProperty({ description: 'Country name' })
  country_name: string;

  @ApiProperty({ description: 'Top-level domain code' })
  tld_code: string;
}

export class GetCountriesQueryDto {
  @ApiPropertyOptional({ description: 'Search query (minimum 3 characters)' })
  q?: string;
}
