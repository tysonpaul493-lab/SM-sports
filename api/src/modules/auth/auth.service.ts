import crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  and,
  cartItems,
  carts,
  eq,
  gt,
  isNull,
  loginAudits,
  refreshTokens,
  roles,
  sql,
  users,
} from '@sm-sports/database';
import { ADMIN_ROLE_SLUGS, ROLE_SLUGS, type AuthUserSummary, type RoleSlug } from '@sm-sports/shared';
import bcrypt from 'bcryptjs';
import { decryptSensitiveValue, encryptSensitiveValue } from '../../common/crypto.util';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { EmailDispatcherService } from '../../infra/notifications/notification-infra.module';
import type {
  Enable2FaDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.dto';
import { generateTotpSecret, verifyTotpToken } from './totp.util';

@Injectable()
export class AuthService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly jwtService: JwtService,
    private readonly emailDispatcher: EmailDispatcherService,
  ) {}

  private getJwtAccessSecret(): string {
    const val = process.env.JWT_ACCESS_SECRET?.trim();
    if (val) return val;
    if (process.env.NODE_ENV !== 'production') {
      return 'sm_sports_local_dev_access_secret_key_64chars_9876543210abcdef';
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

  private async loadUserWithRoleAndPermissionsById(userId: string) {
    return this.drizzle.db.query.users.findFirst({
      where: eq(users.id, userId),
      with: {
        role: {
          with: {
            rolePermissions: {
              with: { permission: true },
            },
          },
        },
      },
    });
  }

  private async loadUserWithRoleAndPermissionsByEmail(email: string) {
    return this.drizzle.db.query.users.findFirst({
      where: eq(users.email, email),
      with: {
        role: {
          with: {
            rolePermissions: {
              with: { permission: true },
            },
          },
        },
      },
    });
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

    const [refreshRecord] = await this.drizzle.db
      .insert(refreshTokens)
      .values({
        userId,
        tokenHash,
        familyId: familyId ?? crypto.randomUUID(),
        expiresAt,
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
      })
      .returning({ id: refreshTokens.id });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      refreshTokenId: refreshRecord!.id,
    };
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
    role: { slug: string; rolePermissions: Array<{ permission: { slug: string } }> };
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
      permissions: user.role.rolePermissions.map((rp) => rp.permission.slug),
    };
  }

  private async mergeGuestCart(userId: string, guestSessionId?: string) {
    if (!guestSessionId) return;
    const guestCart = await this.drizzle.db.query.carts.findFirst({
      where: eq(carts.sessionId, guestSessionId),
      with: { items: true },
    });
    if (!guestCart || guestCart.items.length === 0) return;

    await this.drizzle.db.transaction(async (tx) => {
      let userCart = await tx.query.carts.findFirst({
        where: eq(carts.userId, userId),
      });
      if (!userCart) {
        const [created] = await tx.insert(carts).values({ userId }).returning();
        userCart = created;
      }
      if (!userCart) return;

      for (const item of guestCart.items) {
        await tx
          .insert(cartItems)
          .values({
            cartId: userCart.id,
            variantId: item.variantId,
            quantity: item.quantity,
          })
          .onConflictDoUpdate({
            target: [cartItems.cartId, cartItems.variantId],
            set: {
              quantity: sql`${cartItems.quantity} + ${item.quantity}`,
              updatedAt: new Date(),
            },
          });
      }

      if (!userCart.couponId && guestCart.couponId) {
        await tx
          .update(carts)
          .set({ couponId: guestCart.couponId })
          .where(eq(carts.id, userCart.id));
      }

      await tx.delete(carts).where(eq(carts.id, guestCart.id));
    });
  }

  async register(dto: RegisterDto, meta?: { ipAddress?: string; userAgent?: string }) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.drizzle.db.query.users.findFirst({
      where: eq(users.email, email),
      columns: { id: true },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const customerRole = await this.drizzle.db.query.roles.findFirst({
      where: eq(roles.slug, ROLE_SLUGS.CUSTOMER),
    });
    if (!customerRole) {
      throw new BadRequestException('Customer role is not initialized');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const verifyRawToken = crypto.randomBytes(32).toString('hex');
    const verifyExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const [createdUser] = await this.drizzle.db
      .insert(users)
      .values({
        email,
        phone: dto.phone?.trim() || null,
        passwordHash,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        roleId: customerRole.id,
        emailVerifyTokenHash: this.hashToken(verifyRawToken),
        emailVerifyExpiresAt: verifyExpiresAt,
      })
      .returning({ id: users.id });

    const user = await this.loadUserWithRoleAndPermissionsById(createdUser!.id);
    if (!user || !user.role) {
      throw new BadRequestException('Failed to initialize registered user');
    }

    if (dto.guestSessionId) {
      await this.mergeGuestCart(user.id, dto.guestSessionId);
    }

    const tokens = await this.issueTokens(user.id, user.email, user.role.slug, undefined, meta);
    const verifyUrl = `${this.getStorefrontBaseUrl()}/account/verify-email?token=${verifyRawToken}`;

    await this.emailDispatcher.sendEmail({
      userId: user.id,
      to: user.email,
      type: 'EMAIL_VERIFICATION',
      subject: 'Verify your SM Sports account',
      text: `Welcome to SM Sports, ${user.firstName}! Verify your email within 24 hours: ${verifyUrl}`,
      html: `<p>Welcome ${user.firstName},</p><p>Verify your SM Sports email within 24 hours by clicking <a href="${verifyUrl}">Verify Account</a>.</p>`,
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
    const user = await this.loadUserWithRoleAndPermissionsByEmail(email);

    const recordAttempt = async (success: boolean, reason?: string) => {
      await this.drizzle.db.insert(loginAudits).values({
        userId: user?.id ?? null,
        email,
        portal,
        success,
        reason: reason ?? null,
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
      });
    };

    if (!user || !user.isActive || !user.role) {
      await recordAttempt(false, 'USER_NOT_FOUND_OR_INACTIVE');
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      await recordAttempt(false, 'INVALID_PASSWORD');
      throw new UnauthorizedException('Invalid email or password');
    }

    if (portal === 'ADMIN' && !ADMIN_ROLE_SLUGS.includes(user.role.slug as RoleSlug)) {
      await recordAttempt(false, 'NON_ADMIN_FORBIDDEN');
      throw new ForbiddenException('Customer accounts cannot access the admin portal');
    }

    if (user.twoFactorEnabled) {
      if (!dto.totpCode) {
        return { requiresTwoFactor: true as const };
      }
      const decryptedSecret = user.twoFactorSecret
        ? decryptSensitiveValue(user.twoFactorSecret)
        : '';
      if (!decryptedSecret || !verifyTotpToken(decryptedSecret, dto.totpCode)) {
        await recordAttempt(false, 'INVALID_2FA_CODE');
        throw new UnauthorizedException('Invalid two-factor authentication code');
      }
    }

    await this.drizzle.db
      .update(users)
      .set({ lastLoginAt: new Date() })
      .where(eq(users.id, user.id));

    if (portal === 'STOREFRONT' && dto.guestSessionId) {
      await this.mergeGuestCart(user.id, dto.guestSessionId);
    }

    await recordAttempt(true);

    const tokens = await this.issueTokens(user.id, user.email, user.role.slug, undefined, meta);

    return {
      requiresTwoFactor: false as const,
      user: this.toUserSummary(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refreshTokens(rawRefreshToken: string | undefined, meta?: { ipAddress?: string; userAgent?: string }) {
    if (!rawRefreshToken || rawRefreshToken.trim().length < 10) {
      throw new UnauthorizedException('Refresh token is missing');
    }
    const tokenHash = this.hashToken(rawRefreshToken.trim());

    const existing = await this.drizzle.db.query.refreshTokens.findFirst({
      where: eq(refreshTokens.tokenHash, tokenHash),
    });

    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (existing.revokedAt) {
      await this.drizzle.db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.familyId, existing.familyId), isNull(refreshTokens.revokedAt)));
      throw new UnauthorizedException('Refresh token reuse detected; session revoked');
    }

    const user = await this.loadUserWithRoleAndPermissionsById(existing.userId);
    if (existing.expiresAt < new Date() || !user || !user.isActive || !user.role) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const rotated = await this.issueTokens(
      user.id,
      user.email,
      user.role.slug,
      existing.familyId,
      meta,
    );

    await this.drizzle.db
      .update(refreshTokens)
      .set({ revokedAt: new Date(), replacedById: rotated.refreshTokenId })
      .where(eq(refreshTokens.id, existing.id));

    return {
      user: this.toUserSummary(user),
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
    };
  }

  async logout(rawRefreshToken?: string) {
    if (!rawRefreshToken) return { ok: true };
    const tokenHash = this.hashToken(rawRefreshToken);
    await this.drizzle.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revokedAt)));
    return { ok: true };
  }

  async resendVerification(userId: string) {
    const user = await this.drizzle.db.query.users.findFirst({
      where: eq(users.id, userId),
    });
    if (!user) throw new BadRequestException('User not found');
    if (user.isEmailVerified) return { alreadyVerified: true };

    const rawToken = crypto.randomBytes(32).toString('hex');
    await this.drizzle.db
      .update(users)
      .set({
        emailVerifyTokenHash: this.hashToken(rawToken),
        emailVerifyExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      })
      .where(eq(users.id, user.id));

    const verifyUrl = `${this.getStorefrontBaseUrl()}/account/verify-email?token=${rawToken}`;
    await this.emailDispatcher.sendEmail({
      userId: user.id,
      to: user.email,
      type: 'EMAIL_VERIFICATION',
      subject: 'Verify your SM Sports account',
      text: `Verify your SM Sports email within 24 hours: ${verifyUrl}`,
      html: `<p>Hello ${user.firstName},</p><p>Verify your email within 24 hours: <a href="${verifyUrl}">Verify Account</a>.</p>`,
    });

    return {
      sent: true,
      verificationTokenPreview: process.env.NODE_ENV !== 'production' ? rawToken : undefined,
    };
  }

  async verifyEmail(rawToken: string) {
    const tokenHash = this.hashToken(rawToken);
    const user = await this.drizzle.db.query.users.findFirst({
      where: and(
        eq(users.emailVerifyTokenHash, tokenHash),
        gt(users.emailVerifyExpiresAt, new Date()),
      ),
    });
    if (!user) {
      throw new BadRequestException('Invalid or expired verification token');
    }
    await this.drizzle.db
      .update(users)
      .set({
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        emailVerifyTokenHash: null,
        emailVerifyExpiresAt: null,
      })
      .where(eq(users.id, user.id));
    return { verified: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.drizzle.db.query.users.findFirst({
      where: eq(users.email, email),
    });
    if (!user) {
      return { sent: true };
    }
    const rawToken = crypto.randomBytes(32).toString('hex');
    await this.drizzle.db
      .update(users)
      .set({
        resetPasswordTokenHash: this.hashToken(rawToken),
        resetPasswordExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
      })
      .where(eq(users.id, user.id));

    const resetUrl = `${this.getStorefrontBaseUrl()}/account/reset-password?token=${rawToken}`;
    await this.emailDispatcher.sendEmail({
      userId: user.id,
      to: user.email,
      type: 'PASSWORD_RESET',
      subject: 'Reset your SM Sports password',
      text: `Reset your password within 60 minutes: ${resetUrl}`,
      html: `<p>Click <a href="${resetUrl}">Reset Password</a> within 60 minutes.</p>`,
    });

    return {
      sent: true,
      resetTokenPreview: process.env.NODE_ENV !== 'production' ? rawToken : undefined,
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashToken(dto.token);
    const user = await this.drizzle.db.query.users.findFirst({
      where: and(
        eq(users.resetPasswordTokenHash, tokenHash),
        gt(users.resetPasswordExpiresAt, new Date()),
      ),
    });
    if (!user) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    await this.drizzle.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          passwordHash,
          resetPasswordTokenHash: null,
          resetPasswordExpiresAt: null,
        })
        .where(eq(users.id, user.id));
      await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.userId, user.id), isNull(refreshTokens.revokedAt)));
    });

    return { reset: true };
  }

  async setup2Fa(userId: string) {
    const user = await this.drizzle.db.query.users.findFirst({
      where: eq(users.id, userId),
    });
    if (!user) throw new BadRequestException('User not found');

    const secret = generateTotpSecret();
    const encrypted = encryptSensitiveValue(secret);
    await this.drizzle.db
      .update(users)
      .set({ twoFactorSecret: encrypted })
      .where(eq(users.id, userId));

    const otpauthUrl = `otpauth://totp/SM%20Sports:${encodeURIComponent(user.email)}?secret=${secret}&issuer=SM%20Sports`;
    return { secret, otpauthUrl };
  }

  async enable2Fa(userId: string, dto: Enable2FaDto) {
    const user = await this.drizzle.db.query.users.findFirst({
      where: eq(users.id, userId),
    });
    if (!user || !user.twoFactorSecret) {
      throw new BadRequestException('Initialize 2FA setup before verifying');
    }
    const decrypted = decryptSensitiveValue(user.twoFactorSecret);
    if (!verifyTotpToken(decrypted, dto.code)) {
      throw new BadRequestException('Invalid 2FA verification code');
    }
    await this.drizzle.db
      .update(users)
      .set({ twoFactorEnabled: true })
      .where(eq(users.id, userId));
    return { twoFactorEnabled: true };
  }

  async disable2Fa(userId: string) {
    await this.drizzle.db
      .update(users)
      .set({ twoFactorEnabled: false, twoFactorSecret: null })
      .where(eq(users.id, userId));
    return { twoFactorEnabled: false };
  }
}
