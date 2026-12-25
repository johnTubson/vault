import { createHash, timingSafeEqual } from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

// Hashing first gives timingSafeEqual the equal-length buffers it requires.
function keysMatch(provided: string, expected: string): boolean {
  const providedHash = createHash('sha256').update(provided).digest();
  const expectedHash = createHash('sha256').update(expected).digest();
  return timingSafeEqual(providedHash, expectedHash);
}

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

    if (!provided || !keysMatch(provided, expected)) {
      throw new UnauthorizedException('Valid API key required');
    }

    return true;
  }
}
