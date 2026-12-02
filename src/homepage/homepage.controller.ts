import { Controller, Get } from '@nestjs/common';
import { HomepageService } from './homepage.service';
import { Public } from '../auth/decorators/public.decorator';

@Controller('homepage')
export class HomepageController {
  constructor(private readonly homepageService: HomepageService) {}

  @Get()
  @Public()
  async getHomepageData() {
    return await this.homepageService.getHomepageData();
  }
}
