import { execSync } from 'node:child_process';

export function applyMigrations(): void {
  execSync('pnpm exec prisma migrate deploy', {
    stdio: 'inherit',
    env: process.env,
  });
}
