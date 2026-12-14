import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { eq, users } from '@sm-sports/database';
import type { AuthUserSummary, RoleSlug } from '@sm-sports/shared';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly drizzle: DrizzleService) {
    const secret =
      process.env.JWT_ACCESS_SECRET?.trim() ||
      (process.env.NODE_ENV !== 'production'
        ? 'sm_sports_local_dev_access_secret_key_64chars_9876543210abcdef'
        : '');
    if (!secret) {
      throw new Error('Missing JWT_ACCESS_SECRET in production');
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: JwtPayload): Promise<AuthUserSummary> {
    const user = await this.drizzle.db.query.users.findFirst({
      where: eq(users.id, payload.sub),
      with: {
        role: {
          with: {
            rolePermissions: {
              with: {
                permission: true,
              },
            },
          },
        },
      },
    });

    if (!user || !user.isActive || !user.role) {
      throw new UnauthorizedException('User account is inactive or missing');
    }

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
}
