import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CityDto {
  @ApiProperty({ description: 'Unique city identifier' })
  id: string;

  @ApiProperty({ description: 'City name' })
  name: string;
}

export class GetCitiesQueryDto {
  @ApiPropertyOptional({ description: 'Search query (minimum 3 characters)' })
  q?: string;
}
