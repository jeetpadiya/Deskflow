import { createHash } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import type { CookieOptions, Response } from 'express';
import { Model } from 'mongoose';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import {
  ACCESS_TOKEN_COOKIE,
  JwtPayload,
  REFRESH_TOKEN_COOKIE,
} from './jwt-cookie.guard.js';
import { User, UserDocument } from './schemas/user.schema.js';
import { TurnstileService } from './turnstile.service.js';

export interface PublicUser {
  id: string;
  name: string;
  businessName: string;
  email: string;
  role: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly turnstileService: TurnstileService,
  ) {}

  async register(
    dto: RegisterDto,
    res: Response,
    remoteIp?: string,
  ): Promise<{ user: PublicUser }> {
    await this.turnstileService.verifyToken(dto.captchaToken, remoteIp);

    const existing = await this.userModel
      .findOne({ email: dto.email.toLowerCase() })
      .exec();
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.userModel.create({
      name: dto.name,
      businessName: dto.businessName,
      email: dto.email.toLowerCase(),
      passwordHash,
      role: 'owner',
    });

    await this.issueTokenCookies(user, res);
    return { user: this.toPublicUser(user) };
  }

  async login(
    dto: LoginDto,
    res: Response,
    remoteIp?: string,
  ): Promise<{ user: PublicUser }> {
    await this.turnstileService.verifyToken(dto.captchaToken, remoteIp);

    const user = await this.userModel
      .findOne({ email: dto.email.toLowerCase() })
      .exec();
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.issueTokenCookies(user, res);
    return { user: this.toPublicUser(user) };
  }

  async refresh(
    refreshToken: string | undefined,
    res: Response,
  ): Promise<{ user: PublicUser }> {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token cookie missing');
    }

    const secret = this.getJwtSecret();
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret,
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.tokenType !== 'refresh') {
      throw new UnauthorizedException('Invalid token type');
    }

    const user = await this.userModel.findById(payload.sub).exec();
    if (!user || !user.refreshTokenHash) {
      throw new UnauthorizedException('Refresh session revoked');
    }

    const matches = await bcrypt.compare(
      this.digestToken(refreshToken),
      user.refreshTokenHash,
    );
    if (!matches) {
      throw new UnauthorizedException('Refresh token does not match');
    }

    await this.issueTokenCookies(user, res);
    return { user: this.toPublicUser(user) };
  }

  async logout(
    refreshToken: string | undefined,
    res: Response,
  ): Promise<{ ok: true }> {
    if (refreshToken) {
      try {
        const payload = await this.jwtService.verifyAsync<JwtPayload>(
          refreshToken,
          {
            secret: this.getJwtSecret(),
            algorithms: ['HS256'],
          },
        );
        await this.userModel
          .findByIdAndUpdate(payload.sub, { $set: { refreshTokenHash: null } })
          .exec();
      } catch {
        // Clear cookies even if the refresh token is already expired
      }
    }

    const baseCookie = this.baseCookieOptions();
    res.clearCookie(ACCESS_TOKEN_COOKIE, baseCookie);
    res.clearCookie(REFRESH_TOKEN_COOKIE, baseCookie);
    return { ok: true };
  }

  async getProfile(userId: string): Promise<{ user: PublicUser }> {
    const user = await this.userModel.findById(userId).exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return { user: this.toPublicUser(user) };
  }

  private async issueTokenCookies(
    user: UserDocument,
    res: Response,
  ): Promise<void> {
    const secret = this.getJwtSecret();
    const basePayload = {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { ...basePayload, tokenType: 'access' },
        { secret, algorithm: 'HS256', expiresIn: '15m' },
      ),
      this.jwtService.signAsync(
        { ...basePayload, tokenType: 'refresh' },
        { secret, algorithm: 'HS256', expiresIn: '7d' },
      ),
    ]);

    const refreshTokenHash = await bcrypt.hash(
      this.digestToken(refreshToken),
      10,
    );
    user.refreshTokenHash = refreshTokenHash;
    await user.save();

    const baseCookie = this.baseCookieOptions();
    res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
      ...baseCookie,
      maxAge: 15 * 60 * 1000,
    });
    res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
      ...baseCookie,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  private baseCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      path: '/',
    };
  }

  private getJwtSecret(): string {
    const secret = this.configService.get<string>('JWT_SECRET_KEY');
    if (!secret) {
      throw new Error('JWT_SECRET_KEY is not configured');
    }
    return secret;
  }

  private digestToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private toPublicUser(user: UserDocument): PublicUser {
    return {
      id: user._id.toString(),
      name: user.name,
      businessName: user.businessName,
      email: user.email,
      role: user.role,
    };
  }
}
