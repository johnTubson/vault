import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiKeyGuard } from '@/common/auth/api-key.guard';

function mockContext(headers: Record<string, string | undefined>) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        header: (name: string) => headers[name.toLowerCase()],
      }),
    }),
  } as never;
}

describe('ApiKeyGuard', () => {
  const config = {
    getOrThrow: vi.fn().mockReturnValue('vault-demo-api-key'),
  } as unknown as ConfigService;

  const guard = new ApiKeyGuard(config);

  it('allows a matching x-api-key header', () => {
    expect(guard.canActivate(mockContext({ 'x-api-key': 'vault-demo-api-key' }))).toBe(true);
  });

  it('allows a matching Bearer token', () => {
    expect(guard.canActivate(mockContext({ authorization: 'Bearer vault-demo-api-key' }))).toBe(
      true,
    );
  });

  it('rejects missing keys', () => {
    expect(() => guard.canActivate(mockContext({}))).toThrow(UnauthorizedException);
  });

  it('rejects invalid keys', () => {
    expect(() => guard.canActivate(mockContext({ 'x-api-key': 'wrong' }))).toThrow(
      UnauthorizedException,
    );
  });
});
