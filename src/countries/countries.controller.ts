import { Controller, Get, Query } from '@nestjs/common';
import { CountriesService } from './countries.service';
import { Public } from '../auth/decorators/public.decorator';
import { CountryDto, GetCountriesQueryDto } from './dto/countries.dto';

@Controller('countries')
export class CountriesController {
  constructor(private readonly countriesService: CountriesService) {}

  @Get()
  @Public()
  async getCountries(@Query() query: GetCountriesQueryDto): Promise<CountryDto[]> {
    const { q: searchQuery } = query;
    return await this.countriesService.getCountries(searchQuery);
  }

  @Get('health')
  @Public()
  getHealth() {
    return {
      status: 'Countries API is healthy',
      timestamp: new Date().toISOString()
    };
  }
}
