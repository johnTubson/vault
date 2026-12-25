import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, StartedRedisContainer } from '@testcontainers/redis';

export type TestContainers = {
  postgres: StartedPostgreSqlContainer;
  redis: StartedRedisContainer;
  databaseUrl: string;
  redisUrl: string;
};

export async function startTestContainers(): Promise<TestContainers> {
  const [postgres, redis] = await Promise.all([
    new PostgreSqlContainer('postgres:16-alpine')
      .withDatabase('vault_test')
      .withUsername('vault')
      .withPassword('vault')
      .start(),
    new RedisContainer('redis:7-alpine').start(),
  ]);

  const databaseUrl = postgres.getConnectionUri().replace(/^postgres:\/\//, 'postgresql://');
  const redisUrl = redis.getConnectionUrl();

  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = databaseUrl;
  process.env.REDIS_URL = redisUrl;
  process.env.PAYSTACK_WEBHOOK_SECRET = 'demo-secret-change-me';
  process.env.API_KEY = 'vault-test-api-key';

  return { postgres, redis, databaseUrl, redisUrl };
}

export async function stopTestContainers(containers: TestContainers): Promise<void> {
  await Promise.all([containers.postgres.stop(), containers.redis.stop()]);
}
