import { BadRequestException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditService } from '@/modules/audit/audit.service';
import { LedgerService } from '@/modules/ledger/ledger.service';
import { WalletService } from '@/modules/wallet/wallet.service';
import { PrismaService } from '@/prisma/prisma.service';
import { startTestContainers, stopTestContainers, TestContainers } from '@test/helpers/containers';
import { applyMigrations } from '@test/helpers/migrate';

describe('wallet and ledger integration', () => {
  let containers: TestContainers;
  let prisma: PrismaService;
  let ledgerService: LedgerService;
  let walletService: WalletService;

  beforeAll(async () => {
    containers = await startTestContainers();
    applyMigrations();

    prisma = new PrismaService();
    await prisma.onModuleInit();

    ledgerService = new LedgerService(prisma, new AuditService(prisma));
    walletService = new WalletService(prisma, ledgerService);
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
    await stopTestContainers(containers);
  });

  it('rejects unbalanced journal posts', async () => {
    const wallet = await walletService.createWallet('unbalanced-user', 'NGN');

    await expect(
      ledgerService.post({
        walletId: wallet.id,
        reference: 'bad-entry',
        lines: [
          { accountId: '00000000-0000-0000-0000-000000000001', debit: '10.0000' },
          { accountId: '00000000-0000-0000-0000-000000000002', credit: '9.0000' },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('credit creates balanced journal lines and updates balance', async () => {
    const wallet = await walletService.createWallet('credit-user', 'NGN');
    const credit = await walletService.creditWallet(wallet.id, '1250.5000', 'integration-credit');
    const balance = await walletService.getBalance(wallet.id);

    expect(credit.amount).toBe('1250.5000');
    expect(balance.ledgerBalance).toBe('1250.5000');
    expect(balance.available).toBe('1250.5000');
    expect(balance.pending).toBe('0.0000');
  });

  it('credit → hold → available reduced → release restores available', async () => {
    const wallet = await walletService.createWallet('hold-user', 'NGN');
    await walletService.creditWallet(wallet.id, '5000.0000', 'hold-flow-credit');

    const afterCredit = await walletService.getBalance(wallet.id);
    expect(afterCredit.available).toBe('5000.0000');
    expect(afterCredit.pending).toBe('0.0000');

    const hold = await walletService.createHold(wallet.id, '1500.0000', 'payout-reserve');
    const afterHold = await walletService.getBalance(wallet.id);

    expect(hold.amount).toBe('1500.0000');
    expect(afterHold.available).toBe('3500.0000');
    expect(afterHold.pending).toBe('1500.0000');
    expect(afterHold.ledgerBalance).toBe('5000.0000');

    await walletService.releaseHold(hold.holdId);
    const afterRelease = await walletService.getBalance(wallet.id);

    expect(afterRelease.available).toBe('5000.0000');
    expect(afterRelease.pending).toBe('0.0000');
  });

  it('cannot hold more than available balance', async () => {
    const wallet = await walletService.createWallet('hold-limit-user', 'NGN');
    await walletService.creditWallet(wallet.id, '100.0000', 'small-credit');

    await expect(walletService.createHold(wallet.id, '100.0001')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
