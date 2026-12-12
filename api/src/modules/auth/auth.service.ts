import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { ADMIN_ROLE_SLUGS, ROLE_SLUGS, type AuthUserSummary, type RoleSlug } from '@sm-sports/shared';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { QueueService } from '../../infra/queue/queue.module';
import {
  Enable2FaDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.dto';
import { generateTotpSecret, verifyTotpToken } from './totp.util';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly queueService: QueueService,
  ) {}

  private getJwtAccessSecret(): string {
    const val = process.env.JWT_ACCESS_SECRET?.trim();
    if (val) return val;
    if (process.env.NODE_ENV !== 'production') {
      return 'dev_super_secret_access_key_change_in_prod_32chars_min';
    }
    throw new Error('Missing JWT_ACCESS_SECRET in production');
  }

  private getStorefrontBaseUrl(): string {
    const val = (process.env.STOREFRONT_URL ?? process.env.NEXT_PUBLIC_STOREFRONT_URL)?.trim();
    if (val) return val.replace(/\/$/, '');
    if (process.env.NODE_ENV !== 'production') {
      return 'http://localhost:3000';
    }
    throw new BadRequestException('STOREFRONT_URL must be configured in production');
  }

  private hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  private async issueTokens(
    userId: string,
    email: string,
    roleSlug: string,
    familyId?: string,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const accessToken = await this.jwtService.signAsync(
      { sub: userId, email, role: roleSlug },
      {
        secret: this.getJwtAccessSecret(),
        expiresIn: '15m',
      },
    );

    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const tokenHash = this.hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const refreshRecord = await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        familyId: familyId ?? crypto.randomUUID(),
        expiresAt,
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
      },
    });

    return { accessToken, refreshToken: rawRefreshToken, refreshTokenId: refreshRecord.id };
  }

  private toUserSummary(user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    avatarUrl: string | null;
    isEmailVerified: boolean;
    twoFactorEnabled: boolean;
    role: { slug: string; permissions: Array<{ permission: { slug: string } }> };
  }): AuthUserSummary {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      isEmailVerified: user.isEmailVerified,
      twoFactorEnabled: user.twoFactorEnabled,
      role: user.role.slug as RoleSlug,
      permissions: user.role.permissions.map((rp) => rp.permission.slug),
    };
  }

  private async mergeGuestCart(userId: string, guestSessionId?: string) {
    if (!guestSessionId) return;
    const guestCart = await this.prisma.cart.findUnique({
      where: { sessionId: guestSessionId },
      include: { items: true },
    });
    if (!guestCart || guestCart.items.length === 0) return;

    const userCart = await this.prisma.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });

    for (const item of guestCart.items) {
      await this.prisma.cartItem.upsert({
        where: { cartId_variantId: { cartId: userCart.id, variantId: item.variantId } },
        update: { quantity: { increment: item.quantity } },
        create: {
          cartId: userCart.id,
          variantId: item.variantId,
          quantity: item.quantity,
        },
      });
    }

    await this.prisma.cart.delete({ where: { id: guestCart.id } }).catch(() => {});
  }

  async register(
    dto: RegisterDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const customerRole = await this.prisma.role.findUnique({
      where: { slug: ROLE_SLUGS.CUSTOMER },
    });
    if (!customerRole) {
      throw new BadRequestException('Customer role is not initialized');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const verifyRawToken = crypto.randomBytes(32).toString('hex');

    const user = await this.prisma.user.create({
      data: {
        email,
        phone: dto.phone || null,
        passwordHash,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        roleId: customerRole.id,
        emailVerifyTokenHash: this.hashToken(verifyRawToken),
      },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
      },
    });

    if (dto.guestSessionId) {
      await this.mergeGuestCart(user.id, dto.guestSessionId);
    }

    const tokens = await this.issueTokens(user.id, user.email, user.role.slug, undefined, meta);
    const verifyUrl = `${this.getStorefrontBaseUrl()}/account/verify-email?token=${verifyRawToken}`;

    await this.queueService.enqueueNotification({
      kind: 'EMAIL',
      to: user.email,
      subject: 'Verify your SM Sports account',
      text: `Welcome to SM Sports! Verify your email: ${verifyUrl}`,
      html: `<p>Welcome ${user.firstName},</p><p>Verify your SM Sports email by clicking <a href="${verifyUrl}">Verify Account</a>.</p>`,
    });

    return {
      user: this.toUserSummary(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      verificationTokenPreview:
        process.env.NODE_ENV !== 'production' ? verifyRawToken : undefined,
    };
  }

  async login(
    dto: LoginDto,
    portal: 'STOREFRONT' | 'ADMIN',
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
      },
    });

    const recordAttempt = async (success: boolean, reason?: string) => {
      await this.prisma.loginAudit.create({
        data: {
          userId: user?.id ?? null,
          email,
          portal,
          success,
          reason: reason ?? null,
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
      });
    };

    if (!user || !user.isActive) {
      await recordAttempt(false, 'USER_NOT_FOUND_OR_INACTIVE');
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      await recordAttempt(false, 'INVALID_PASSWORD');
      throw new UnauthorizedException('Invalid email or password');
    }

    if (
      portal === 'ADMIN' &&
      !ADMIN_ROLE_SLUGS.includes(user.role.slug as RoleSlug)
    ) {
      await recordAttempt(false, 'NON_ADMIN_FORBIDDEN');
      throw new ForbiddenException('Customer accounts cannot access the admin portal');
    }

    if (user.twoFactorEnabled) {
      if (!dto.totpCode) {
        return { requiresTwoFactor: true };
      }
      if (!user.twoFactorSecret || !verifyTotpToken(user.twoFactorSecret, dto.totpCode)) {
        await recordAttempt(false, 'INVALID_2FA_CODE');
        throw new UnauthorizedException('Invalid two-factor authentication code');
      }
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    if (portal === 'STOREFRONT' && dto.guestSessionId) {
      await this.mergeGuestCart(user.id, dto.guestSessionId);
    }

    await recordAttempt(true);

    const tokens = await this.issueTokens(user.id, user.email, user.role.slug, undefined, meta);

    return {
      requiresTwoFactor: false,
      user: this.toUserSummary(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refreshTokens(
    dto: RefreshTokenDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const tokenHash = this.hashToken(dto.refreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            role: { include: { permissions: { include: { permission: true } } } },
          },
        },
      },
    });

    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Reuse detection: if a rotated/revoked token is replayed, revoke the entire token family
    if (existing.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected; session revoked');
    }

    if (existing.expiresAt < new Date() || !existing.user.isActive) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const rotated = await this.issueTokens(
      existing.user.id,
      existing.user.email,
      existing.user.role.slug,
      existing.familyId,
      meta,
    );

    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date(), replacedById: rotated.refreshTokenId },
    });

    return {
      user: this.toUserSummary(existing.user),
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
    };
  }

  async logout(refreshToken?: string) {
    if (!refreshToken) return { ok: true };
    const tokenHash = this.hashToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  async verifyEmail(rawToken: string) {
    const tokenHash = this.hashToken(rawToken);
    const user = await this.prisma.user.findFirst({
      where: { emailVerifyTokenHash: tokenHash },
    });
    if (!user) {
      throw new BadRequestException('Invalid or expired verification token');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        emailVerifyTokenHash: null,
      },
    });
    return { verified: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      return { sent: true };
    }
    const rawToken = crypto.randomBytes(32).toString('hex');
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        resetPasswordTokenHash: this.hashToken(rawToken),
        resetPasswordExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const resetUrl = `${this.getStorefrontBaseUrl()}/account/reset-password?token=${rawToken}`;
    await this.queueService.enqueueNotification({
      kind: 'EMAIL',
      to: user.email,
      subject: 'Reset your SM Sports password',
      text: `Reset your password: ${resetUrl}`,
      html: `<p>Click <a href="${resetUrl}">Reset Password</a> within 60 minutes.</p>`,
    });

    return {
      sent: true,
      resetTokenPreview: process.env.NODE_ENV !== 'production' ? rawToken : undefined,
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashToken(dto.token);
    const user = await this.prisma.user.findFirst({
      where: {
        resetPasswordTokenHash: tokenHash,
        resetPasswordExpiresAt: { gt: new Date() },
      },
    });
    if (!user) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          resetPasswordTokenHash: null,
          resetPasswordExpiresAt: null,
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return { reset: true };
  }

  async setup2Fa(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const secret = generateTotpSecret();
    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorSecret: secret },
    });
    const otpauthUrl = `otpauth://totp/SM%20Sports:${encodeURIComponent(user.email)}?secret=${secret}&issuer=SM%20Sports`;
    return { secret, otpauthUrl };
  }

  async enable2Fa(userId: string, dto: Enable2FaDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.twoFactorSecret || !verifyTotpToken(user.twoFactorSecret, dto.code)) {
      throw new BadRequestException('Invalid 2FA verification code');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: true },
    });
    return { twoFactorEnabled: true };
  }

  async disable2Fa(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: false, twoFactorSecret: null },
    });
    return { twoFactorEnabled: false };
  }
}
