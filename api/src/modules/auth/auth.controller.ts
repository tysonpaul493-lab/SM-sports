import { Body, Controller, ForbiddenException, Get, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUserSummary } from '@sm-sports/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  appendReplyCookie,
  clearReplyCookie,
  getRequestCookie,
  type CookieOptions,
} from '../../common/cookie-helper';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { getAllowedCorsOrigins } from '../../common/env.config';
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

export const REFRESH_COOKIE_NAME = 'sm_refresh_token';
export const STORE_REFRESH_COOKIE = 'sm_store_refresh';
export const ADMIN_REFRESH_COOKIE = 'sm_admin_refresh';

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

  private getCookieOptions(): CookieOptions {
    const isProd = process.env.NODE_ENV === 'production';
    const secure = process.env.COOKIE_SECURE === 'true' || isProd;
    const sameSiteRaw = process.env.COOKIE_SAMESITE?.trim().toLowerCase();
    const domain = process.env.COOKIE_DOMAIN?.trim() || undefined;
    const sameSite: 'lax' | 'strict' | 'none' =
      sameSiteRaw === 'none' && secure
        ? 'none'
        : sameSiteRaw === 'strict'
          ? 'strict'
          : sameSiteRaw === 'lax'
            ? 'lax'
            : isProd && secure && !domain
              ? 'none'
              : 'lax';
    return {
      httpOnly: true,
      secure,
      sameSite,
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
      ...(domain ? { domain } : {}),
    };
  }

  private resolveCookieName(portal?: string): string {
    if (portal === 'admin') return ADMIN_REFRESH_COOKIE;
    if (portal === 'store') return STORE_REFRESH_COOKIE;
    return REFRESH_COOKIE_NAME;
  }

  private setRefreshCookie(reply: FastifyReply, token: string, cookieName = REFRESH_COOKIE_NAME) {
    appendReplyCookie(reply, cookieName, token, this.getCookieOptions());
  }

  private clearRefreshCookie(reply: FastifyReply, cookieName = REFRESH_COOKIE_NAME) {
    const opts = this.getCookieOptions();
    clearReplyCookie(reply, cookieName, opts);
  }

  private assertOriginForCookieCsrf(req: FastifyRequest) {
    const origin = req.headers.origin?.replace(/\/$/, '');
    if (!origin) return;
    const allowed = getAllowedCorsOrigins();
    if (allowed.includes(origin)) return;
    if (process.env.NODE_ENV !== 'production' && origin.startsWith('http://localhost:')) return;
    throw new ForbiddenException('Origin validation failed for cookie session request');
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const res = await this.authService.register(dto, this.extractMeta(req));
    this.setRefreshCookie(reply, res.refreshToken, STORE_REFRESH_COOKIE);
    return res;
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const res = await this.authService.login(dto, 'STOREFRONT', this.extractMeta(req));
    if (!res.requiresTwoFactor && 'refreshToken' in res) {
      this.setRefreshCookie(reply, res.refreshToken, STORE_REFRESH_COOKIE);
    }
    return res;
  }

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('admin/login')
  async adminLogin(
    @Body() dto: LoginDto,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const res = await this.authService.login(dto, 'ADMIN', this.extractMeta(req));
    if (!res.requiresTwoFactor && 'refreshToken' in res) {
      this.setRefreshCookie(reply, res.refreshToken, ADMIN_REFRESH_COOKIE);
    }
    return res;
  }

  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Post('refresh')
  async refresh(
    @Query('portal') portal: string | undefined,
    @Body() dto: RefreshTokenDto,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const preferredCookie = this.resolveCookieName(portal);
    const cookieToken =
      getRequestCookie(req, preferredCookie) ||
      (!portal
        ? getRequestCookie(req, STORE_REFRESH_COOKIE) ||
          getRequestCookie(req, ADMIN_REFRESH_COOKIE)
        : undefined);
    if (cookieToken) {
      this.assertOriginForCookieCsrf(req);
    }
    const tokenToUse = cookieToken || dto.refreshToken;
    const res = await this.authService.refreshTokens(tokenToUse, this.extractMeta(req));
    const targetCookie = portal
      ? preferredCookie
      : getRequestCookie(req, ADMIN_REFRESH_COOKIE) && !getRequestCookie(req, STORE_REFRESH_COOKIE)
        ? ADMIN_REFRESH_COOKIE
        : getRequestCookie(req, STORE_REFRESH_COOKIE)
          ? STORE_REFRESH_COOKIE
          : REFRESH_COOKIE_NAME;
    this.setRefreshCookie(reply, res.refreshToken, targetCookie);
    return res;
  }

  @Public()
  @Post('logout')
  async logout(
    @Query('portal') portal: string | undefined,
    @Body() body: { refreshToken?: string },
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const preferredCookie = this.resolveCookieName(portal);
    const cookieToken =
      getRequestCookie(req, preferredCookie) ||
      (!portal
        ? getRequestCookie(req, STORE_REFRESH_COOKIE) ||
          getRequestCookie(req, ADMIN_REFRESH_COOKIE)
        : undefined);
    if (cookieToken) {
      this.assertOriginForCookieCsrf(req);
    }
    const res = await this.authService.logout(cookieToken || body?.refreshToken);
    this.clearRefreshCookie(reply, preferredCookie);
    if (!portal) {
      this.clearRefreshCookie(reply, STORE_REFRESH_COOKIE);
      this.clearRefreshCookie(reply, ADMIN_REFRESH_COOKIE);
    }
    return res;
  }

  @Public()
  @Post('verify-email')
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.token);
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('resend-verification')
  resendVerification(@CurrentUser('id') userId: string) {
    return this.authService.resendVerification(userId);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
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
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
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
