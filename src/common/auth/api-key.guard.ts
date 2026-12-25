import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const headerKey = request.header('x-api-key');
    const bearer = request.header('authorization');
    const bearerKey = bearer?.toLowerCase().startsWith('bearer ')
      ? bearer.slice(7).trim()
      : undefined;

    const provided = headerKey ?? bearerKey;
    const expected = this.config.getOrThrow<string>('API_KEY');

    if (!provided || provided !== expected) {
      throw new UnauthorizedException('Valid API key required');
    }

    return true;
  }
}
