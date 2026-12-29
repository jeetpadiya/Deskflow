import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface TurnstileVerifyResponse {
  success: boolean;
  'error-codes'?: string[];
}

@Injectable()
export class TurnstileService {
  constructor(private readonly configService: ConfigService) {}

  async verifyToken(token: string, remoteIp?: string): Promise<void> {
    const secret = this.configService.get<string>('CLOUDFLARE_SECRET_KEY');
    if (!secret) {
      throw new ServiceUnavailableException(
        'Cloudflare Turnstile secret key is not configured',
      );
    }

    const body = new URLSearchParams({
      secret,
      response: token,
    });
    if (remoteIp) {
      body.set('remoteip', remoteIp);
    }

    const res = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      },
    ).catch(() => {
      throw new ServiceUnavailableException('Unable to verify captcha');
    });

    if (!res.ok) {
      throw new ServiceUnavailableException('Unable to verify captcha');
    }

    const data = (await res.json()) as TurnstileVerifyResponse;
    if (!data.success) {
      throw new BadRequestException('Captcha verification failed');
    }
  }
}
