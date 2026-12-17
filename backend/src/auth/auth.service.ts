import { createHash } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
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
import { UpdateProfileDto } from './dto/update-profile.dto.js';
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
  businessId?: string;
  staffId?: string;
  avatarUrl?: string | null;
  about?: string;
  location?: string;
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

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<{ user: PublicUser }> {
    const user = await this.userModel.findById(userId).exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (dto.name !== undefined) {
      user.name = dto.name.trim();
    }
    if (dto.avatarUrl !== undefined) {
      user.avatarUrl = dto.avatarUrl ? dto.avatarUrl : null;
    }
    if (dto.about !== undefined) {
      user.about = dto.about.trim();
    }
    if (dto.location !== undefined) {
      user.location = dto.location.trim();
    }

    await user.save();
    return { user: this.toPublicUser(user) };
  }

  getCloudinarySignature(): {
    cloudName: string;
    apiKey: string;
    timestamp: number;
    folder: string;
    signature: string;
  } {
    const cloudName = this.configService.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.configService.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.configService.get<string>('CLOUDINARY_API_SECRET');

    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Cloudinary is not fully configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env.',
      );
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'deskflow/avatars';
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash('sha1').update(paramsToSign).digest('hex');

    return {
      cloudName,
      apiKey,
      timestamp,
      folder,
      signature,
    };
  }

  async createOrActivateStaffUser(
    params: {
      name: string;
      businessName: string;
      businessId: string;
      staffId: string;
      email: string;
      password: string;
    },
    res: Response,
  ): Promise<{ user: PublicUser }> {
    const passwordHash = await bcrypt.hash(params.password, 12);
    const emailLower = params.email.toLowerCase();

    let user = await this.userModel.findOne({ email: emailLower }).exec();
    if (user) {
      if (user.role === 'owner') {
        throw new ConflictException(
          'This email is already registered as a business owner',
        );
      }
      user.name = params.name;
      user.businessName = params.businessName;
      user.passwordHash = passwordHash;
      user.role = 'staff';
      user.businessId = params.businessId as unknown as UserDocument['businessId'];
      user.staffId = params.staffId as unknown as UserDocument['staffId'];
      await user.save();
    } else {
      user = await this.userModel.create({
        name: params.name,
        businessName: params.businessName,
        email: emailLower,
        passwordHash,
        role: 'staff',
        businessId: params.businessId,
        staffId: params.staffId,
      });
    }

    await this.issueTokenCookies(user, res);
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
      businessId: user.businessId?.toString(),
      staffId: user.staffId?.toString(),
      avatarUrl: user.avatarUrl ?? null,
      about: user.about ?? '',
      location: user.location ?? '',
    };
  }
}
