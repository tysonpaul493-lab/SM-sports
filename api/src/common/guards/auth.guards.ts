import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { ADMIN_ROLE_SLUGS, ROLE_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import {
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
  ROLES_KEY,
} from '../decorators/auth.decorators';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      const req = context.switchToHttp().getRequest<{ headers?: { authorization?: string } }>();
      if (req.headers?.authorization?.startsWith('Bearer ')) {
        try {
          await super.canActivate(context);
        } catch {
          // Public routes still allow guests even if an expired/invalid Bearer token was sent
        }
      }
      return true;
    }
    return (await super.canActivate(context)) as boolean;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles?.length && !requiredPermissions?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthUserSummary }>();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    // Super Admin bypasses fine-grained checks while still requiring valid admin session
    if (user.role === ROLE_SLUGS.SUPER_ADMIN) {
      return true;
    }

    if (requiredRoles?.length) {
      if (requiredRoles.includes('ADMIN_PORTAL')) {
        if (!ADMIN_ROLE_SLUGS.includes(user.role)) {
          throw new ForbiddenException('Administrator access required');
        }
      } else if (!requiredRoles.includes(user.role)) {
        throw new ForbiddenException('Insufficient role privileges');
      }
    }

    if (requiredPermissions?.length) {
      const hasAll = requiredPermissions.every((perm) =>
        user.permissions.includes(perm),
      );
      if (!hasAll) {
        throw new ForbiddenException('Missing required permission');
      }
    }

    return true;
  }
}
