import { afterAll, beforeAll } from 'vitest';

beforeAll(() => {
  process.env.NODE_ENV ??= 'test';
});

afterAll(() => {
  // Global teardown hook for future shared resources.
});
