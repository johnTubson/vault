import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { AuditService } from '@/modules/audit/audit.service';
import { LedgerService } from '@/modules/ledger/ledger.service';
import { WalletService } from '@/modules/wallet/wallet.service';
import { PrismaService } from '@/prisma/prisma.service';
import { startTestContainers, stopTestContainers, TestContainers } from '@test/helpers/containers';
import { applyMigrations } from '@test/helpers/migrate';

describe('concurrent holds', () => {
  let containers: TestContainers;
  let prisma: PrismaService;
  let walletService: WalletService;

  beforeAll(async () => {
    containers = await startTestContainers();
    applyMigrations();

    prisma = new PrismaService();
    await prisma.onModuleInit();

    const ledgerService = new LedgerService(prisma, new AuditService(prisma));
    walletService = new WalletService(prisma, ledgerService);
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
    await stopTestContainers(containers);
  });

  it('cannot over-allocate available balance with parallel holds', async () => {
    const wallet = await walletService.createWallet('concurrent-hold-user', 'NGN');
    await walletService.creditWallet(wallet.id, '100.0000', 'concurrent-credit');

    const results = await Promise.allSettled([
      walletService.createHold(wallet.id, '80.0000', 'hold-a'),
      walletService.createHold(wallet.id, '80.0000', 'hold-b'),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.status).toBe('rejected');
    if (rejected[0]?.status === 'rejected') {
      expect(rejected[0].reason).toBeInstanceOf(BadRequestException);
    }

    const balance = await walletService.getBalance(wallet.id);
    expect(balance.available).toBe('20.0000');
    expect(balance.pending).toBe('80.0000');
  });
});
