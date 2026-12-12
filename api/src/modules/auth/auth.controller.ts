import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import type { AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import {
  Enable2FaDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './auth.dto';
import { AuthService } from './auth.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private extractMeta(req: FastifyRequest) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };
  }

  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto, @Req() req: FastifyRequest) {
    return this.authService.register(dto, this.extractMeta(req));
  }

  @Public()
  @Post('login')
  login(@Body() dto: LoginDto, @Req() req: FastifyRequest) {
    return this.authService.login(dto, 'STOREFRONT', this.extractMeta(req));
  }

  @Public()
  @Post('admin/login')
  adminLogin(@Body() dto: LoginDto, @Req() req: FastifyRequest) {
    return this.authService.login(dto, 'ADMIN', this.extractMeta(req));
  }

  @Public()
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto, @Req() req: FastifyRequest) {
    return this.authService.refreshTokens(dto, this.extractMeta(req));
  }

  @Public()
  @Post('logout')
  logout(@Body() body: { refreshToken?: string }) {
    return this.authService.logout(body?.refreshToken);
  }

  @Public()
  @Post('verify-email')
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.token);
  }

  @Public()
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUserSummary) {
    return user;
  }

  @ApiBearerAuth()
  @Post('2fa/setup')
  setup2Fa(@CurrentUser('id') userId: string) {
    return this.authService.setup2Fa(userId);
  }

  @ApiBearerAuth()
  @Post('2fa/enable')
  enable2Fa(@CurrentUser('id') userId: string, @Body() dto: Enable2FaDto) {
    return this.authService.enable2Fa(userId, dto);
  }

  @ApiBearerAuth()
  @Post('2fa/disable')
  disable2Fa(@CurrentUser('id') userId: string) {
    return this.authService.disable2Fa(userId);
  }
}
