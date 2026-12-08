import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Body,
  Query,
  Param,
  UseGuards,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayloadDto } from '../auth/dto/auth.dto';
import { Public } from '../auth/decorators/public.decorator';
import { USER_ROLES } from '../auth/decorators/auth.decorators';
import { RecaptchaService } from '../recaptcha/recaptcha.service';
import {
  GetUsersQueryDto,
  UsersListResponse,
  UserDetailDto,
  UserDto,
  CreateUserDto,
  UpdateUserDto,
  UpdatePasswordDto,
  BanUserDto,
} from './dto/users.dto';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly recaptchaService: RecaptchaService,
  ) {}

  @Get()
  @Public()
  async getUsers(
    @Query() query: GetUsersQueryDto,
    @CurrentUser() user?: JwtPayloadDto,
  ): Promise<UsersListResponse | UserDto[]> {
    const {
      tournamentId,
      page = '1',
      pageSize = '50',
      search,
      includeEmail,
      t: tournament,
      p,
      pso,
    } = query;

    const finalTournamentId = tournamentId || tournament;
    const finalPage = page || p || '1';
    const finalPageSize = pageSize || pso || '50';

    if (finalTournamentId) {
      const users = await this.usersService.getUsersByTournament(finalTournamentId);
      return users;
    }

    const parsedPage = Number(finalPage);
    const parsedPageSize = Number(finalPageSize);

    const shouldIncludeEmail = includeEmail === 'true' && user && (user.role === USER_ROLES.SUPERADMIN || user.role === USER_ROLES.TOURNAMENT_ADMIN);

    return await this.usersService.getAllUsers({
      page: parsedPage,
      pageSize: parsedPageSize,
      search,
      includeEmail: shouldIncludeEmail,
    });
  }

  @Get('forfeited-players')
  async getForfeitedPlayers(
    @Query('tournamentId') tournamentId: string | undefined,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    const tournamentIdNum = tournamentId ? Number(tournamentId) : undefined;
    const players = await this.usersService.getForfeitedPlayers(user.role, String(user.id), tournamentIdNum);

    return {
      success: true,
      total: players.length,
      players,
    };
  }

  @Get(':id')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async getUserById(
    @Param('id') id: string,
  ): Promise<UserDetailDto> {
    const userData = await this.usersService.getUserById(id);

    if (!userData) {
      throw new HttpException(
        'User not found',
        HttpStatus.NOT_FOUND,
      );
    }

    return userData;
  }

  @Post()
  async updateUser(
    @Body() userData: UpdateUserDto,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    const result = await this.usersService.updateUser(String(user.id), userData);

    if (!result.success) {
      throw new HttpException(
        result.error || 'Failed to update user',
        HttpStatus.BAD_REQUEST,
      );
    }

    return { message: 'User updated successfully' };
  }

  @Put()
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async createUser(
    @Body() userData: CreateUserDto,
  ) {
    await this.recaptchaService.verify(userData.recaptchaToken);
    const result = await this.usersService.createUser(userData);

    if (!result.success) {
      throw new HttpException(
        result.error || 'Failed to create user',
        HttpStatus.BAD_REQUEST,
      );
    }

    return { message: 'User created successfully' };
  }

  @Post('update-password')
  async updatePassword(
    @Body() passwordData: UpdatePasswordDto,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    const result = await this.usersService.updatePassword(String(user.id), passwordData);

    if (!result.success) {
      throw new HttpException(
        result.error || 'Failed to update password',
        HttpStatus.BAD_REQUEST,
      );
    }

    return { message: 'Password updated successfully' };
  }

  @Patch(':id/ban')
  async banUser(
    @Param('id') id: string,
    @Body() banData: BanUserDto,
    @CurrentUser() user: JwtPayloadDto,
  ) {
    if (user.role !== USER_ROLES.SUPERADMIN && user.role !== USER_ROLES.TOURNAMENT_ADMIN) {
      throw new HttpException(
        'Insufficient privileges to ban/unban users',
        HttpStatus.FORBIDDEN,
      );
    }

    const result = await this.usersService.banUser(id, banData.banned);

    if (!result.success) {
      throw new HttpException(
        result.error || 'Failed to update user ban status',
        HttpStatus.BAD_REQUEST,
      );
    }

    return {
      message: banData.banned ? 'User banned successfully' : 'User unbanned successfully'
    };
  }

  @Get('health')
  @Public()
  getHealth() {
    return { status: 'Users API is healthy', timestamp: new Date().toISOString() };
  }
}
