import { Controller, Get, HttpException, HttpStatus } from '@nestjs/common';
import { HomepageService } from './homepage.service';
import { Public } from '../auth/decorators/public.decorator';
import { logError } from '../common/utils/error-logger';

@Controller('homepage')
export class HomepageController {
  constructor(private readonly homepageService: HomepageService) {}

  @Get()
  @Public()
  async getHomepageData() {
    try {
      return await this.homepageService.getHomepageData();
    } catch (error) {
      logError('Homepage GET', error);
      throw new HttpException(
        'Internal Server Error',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
