import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HttpIdempotencyService } from '@/common/idempotency/http-idempotency.service';
import { AuditService } from '@/modules/audit/audit.service';
import { LedgerService } from '@/modules/ledger/ledger.service';
import { WalletService } from '@/modules/wallet/wallet.service';
import { PrismaService } from '@/prisma/prisma.service';
import { startTestContainers, stopTestContainers, TestContainers } from '@test/helpers/containers';
import { applyMigrations } from '@test/helpers/migrate';

describe('HTTP idempotency for credits', () => {
  let containers: TestContainers;
  let prisma: PrismaService;
  let walletService: WalletService;
  let httpIdempotency: HttpIdempotencyService;

  beforeAll(async () => {
    containers = await startTestContainers();
    applyMigrations();

    prisma = new PrismaService();
    await prisma.onModuleInit();

    const ledgerService = new LedgerService(prisma, new AuditService(prisma));
    walletService = new WalletService(prisma, ledgerService);
    httpIdempotency = new HttpIdempotencyService(prisma);
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
    await stopTestContainers(containers);
  });

  it('replays the same Idempotency-Key without double-posting', async () => {
    const wallet = await walletService.createWallet('idem-credit-user', 'NGN');
    const body = { amount: '50.0000', reference: 'idem-credit-ref' };

    const first = await httpIdempotency.execute({
      key: 'credit-key-1',
      scope: `POST:/wallets/${wallet.id}/credit`,
      body,
      handler: () => walletService.creditWallet(wallet.id, body.amount, body.reference),
    });

    const second = await httpIdempotency.execute({
      key: 'credit-key-1',
      scope: `POST:/wallets/${wallet.id}/credit`,
      body,
      handler: () => walletService.creditWallet(wallet.id, body.amount, 'should-not-run'),
    });

    expect(second).toEqual(first);

    const balance = await walletService.getBalance(wallet.id);
    expect(balance.ledgerBalance).toBe('50.0000');

    const entries = await prisma.journalEntry.count({
      where: { walletId: wallet.id },
    });
    expect(entries).toBe(1);
  });
});
