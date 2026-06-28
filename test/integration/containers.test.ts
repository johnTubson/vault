import { describe, expect, it } from 'vitest';
import { startTestContainers, stopTestContainers } from '../helpers/containers';

describe('integration: testcontainers', () => {
  it('starts postgres and redis', async () => {
    const containers = await startTestContainers();

    try {
      expect(containers.databaseUrl).toMatch(/^postgresql:\/\//);
      expect(containers.redisUrl).toMatch(/^redis:\/\//);
      expect(process.env.DATABASE_URL).toBe(containers.databaseUrl);
      expect(process.env.REDIS_URL).toBe(containers.redisUrl);
    } finally {
      await stopTestContainers(containers);
    }
  });
});
