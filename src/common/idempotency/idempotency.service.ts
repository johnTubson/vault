import { Injectable } from '@nestjs/common';
import { RedisService } from '../redis/redis.module';

const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 7;

@Injectable()
export class IdempotencyService {
  constructor(private readonly redis: RedisService) {}

  private key(namespace: string, id: string): string {
    return `vault:idempotency:${namespace}:${id}`;
  }

  async isProcessed(namespace: string, id: string): Promise<boolean> {
    const value = await this.redis.client.get(this.key(namespace, id));
    return value === '1';
  }

  async markProcessed(
    namespace: string,
    id: string,
    ttlSeconds = DEFAULT_TTL_SECONDS,
  ): Promise<void> {
    await this.redis.client.set(this.key(namespace, id), '1', 'EX', ttlSeconds);
  }
}
