import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import {
  Business,
  BusinessSchema,
} from '../businesses/schemas/business.schema.js';
import { Staff, StaffSchema } from '../staff/schemas/staff.schema.js';
import { TenantAccess } from './tenant-access.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtCookieGuard } from './jwt-cookie.guard.js';
import { User, UserSchema } from './schemas/user.schema.js';
import { TurnstileService } from './turnstile.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Business.name, schema: BusinessSchema },
      { name: Staff.name, schema: StaffSchema },
    ]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET_KEY'),
        signOptions: { algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, TurnstileService, TenantAccess, JwtCookieGuard],
  exports: [AuthService, TenantAccess, JwtCookieGuard, JwtModule],
})
export class AuthModule {}
