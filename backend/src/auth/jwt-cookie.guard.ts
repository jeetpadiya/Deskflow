import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { TenantAccess, type TenantUser } from './tenant-access.js';

export const ACCESS_TOKEN_COOKIE = 'deskflow_access_token';
export const REFRESH_TOKEN_COOKIE = 'deskflow_refresh_token';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  tokenType: 'access' | 'refresh';
}

export interface AuthenticatedRequest extends Request {
  user?: TenantUser;
}

@Injectable()
export class JwtCookieGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly access: TenantAccess,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = request.cookies?.[ACCESS_TOKEN_COOKIE] as string | undefined;

    if (!token) {
      throw new UnauthorizedException('Authentication cookie missing');
    }

    const secret = this.configService.get<string>('JWT_SECRET_KEY');
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret,
        algorithms: ['HS256'],
      });

      if (
        payload.tokenType !== 'access' ||
        typeof payload.sub !== 'string' ||
        !/^[a-f\d]{24}$/i.test(payload.sub)
      ) {
        throw new UnauthorizedException('Invalid token type');
      }
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
    request.user = await this.access.resolve(payload.sub);
    return true;
  }
}

// The booking catalog is public. Requesting the management view requires a session.
@Injectable()
export class CatalogGuard extends JwtCookieGuard {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.query.includeInactive === 'true')
      return super.canActivate(context);
    return true;
  }
}
