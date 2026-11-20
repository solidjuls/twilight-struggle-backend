import { Controller, Post, Body, HttpCode, HttpStatus, Get, UseGuards, Res } from '@nestjs/common';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto, ImpersonateDto, ResetPasswordDto, EmailVerifyRequestDto, EmailVerifyConfirmDto } from './dto/auth.dto';
import { Public, CurrentUser } from './decorators/auth.decorators';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() loginDto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { user, token } = await this.authService.login(loginDto);

    const cookieName = process.env.NEXT_PUBLIC_TOKEN_COOKIE_NAME || '__access_token__';
    const maxAge = loginDto.rememberMe ? 2592000 : undefined;

    res.cookie(cookieName, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      ...(maxAge ? { maxAge } : {}),
    });

    return { user, token };
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout() {
    // Token invalidation would be handled client-side by removing the token
    // For server-side invalidation, you would need a token blacklist
    return { success: true };
  }

  @UseGuards(JwtAuthGuard)
  @Post('impersonate')
  @HttpCode(HttpStatus.OK)
  async impersonate(@Body() impersonateDto: ImpersonateDto, @CurrentUser() user: any) {
    const { user: impersonatedUser, token } = await this.authService.impersonate(impersonateDto.email, user);

    return { user: impersonatedUser, token };
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  async getProfile(@CurrentUser() user: any) {
    return {
      id: user.id,
      email: user.mail,
      name: user.name,
      role: user.role,
    };
  }

  @Public()
  @Post('reset-password-request')
  @HttpCode(HttpStatus.OK)
  async resetPasswordRequest(@Body() body: { mail: string }) {
    return this.authService.resetPasswordRequest(body.mail);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
    const { token, pwd, mail, newPassword } = resetPasswordDto;

    const password = newPassword || pwd;
    if (token && password) {
      return this.authService.resetPassword(token, password);
    } else if (mail) {
      return this.authService.resetPasswordRequest(mail);
    }

    return { success: false };
  }

  @Public()
  @Post('email-verify')
  @HttpCode(HttpStatus.OK)
  async requestEmailVerification(@Body() body: { email: string }) {
    return this.authService.requestEmailVerification(body.email);
  }

  @Public()
  @Post('email-verify/confirm')
  @HttpCode(HttpStatus.OK)
  async confirmEmailVerification(@Body() body: { token: string }) {
    return this.authService.confirmEmailVerification(body.token);
  }

  @Public()
  @Get('health')
  async healthCheck() {
    return {
      status: 'ok',
      service: 'auth',
      timestamp: new Date().toISOString(),
    };
  }
}
