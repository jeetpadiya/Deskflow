import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class N8nApiKeyGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
    }>();
    const expectedKey = this.configService.get<string>('N8N_CALLBACK_API_KEY');
    const providedKey = request.headers['x-api-key'];

    if (!expectedKey || providedKey !== expectedKey) {
      throw new UnauthorizedException('Invalid n8n callback API key');
    }

    return true;
  }
}
