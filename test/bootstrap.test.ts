import { describe, expect, it } from 'vitest';
import { envSchema } from '../src/config/env.validation';

describe('vault bootstrap', () => {
  it('validates required environment variables', () => {
    const env = envSchema.parse({
      DATABASE_URL: 'postgresql://vault:vault@localhost:5433/vault',
      REDIS_URL: 'redis://localhost:6380',
      PAYSTACK_WEBHOOK_SECRET: 'demo-secret-change-me',
      API_KEY: 'vault-demo-api-key-change-me',
    });

    expect(env.PORT).toBe(3000);
    expect(env.BULLMQ_PREFIX).toBe('vault');
    expect(env.RECONCILIATION_CRON).toBe('0 2 * * *');
  });
});
