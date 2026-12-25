import { BadRequestException, ConflictException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditService } from '@/modules/audit/audit.service';
import { LedgerService } from '@/modules/ledger/ledger.service';
import { PayoutService } from '@/modules/payout/payout.service';
import { ReconciliationService } from '@/modules/reconciliation/reconciliation.service';
import { WalletService } from '@/modules/wallet/wallet.service';
import { PrismaService } from '@/prisma/prisma.service';
import { startTestContainers, stopTestContainers, TestContainers } from '@test/helpers/containers';
import { applyMigrations } from '@test/helpers/migrate';

describe('payout batch integration', () => {
  let containers: TestContainers;
  let prisma: PrismaService;
  let walletService: WalletService;
  let payoutService: PayoutService;

  beforeAll(async () => {
    containers = await startTestContainers();
    applyMigrations();

    prisma = new PrismaService();
    await prisma.onModuleInit();

    const auditService = new AuditService(prisma);
    const ledgerService = new LedgerService(prisma, auditService);
    walletService = new WalletService(prisma, ledgerService);
    const reconciliationService = new ReconciliationService(prisma, auditService);
    payoutService = new PayoutService(prisma, walletService, ledgerService, reconciliationService);
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
    await stopTestContainers(containers);
  });

  it('creates draft batch, holds funds, submits, settles with ledger debit', async () => {
    const wallet = await walletService.createWallet('payout-flow', 'NGN');
    await walletService.creditWallet(wallet.id, '5000.0000', 'payout-seed-credit');

    const batch = await payoutService.createBatch(wallet.id, [
      { beneficiary: 'acct-ben-1', amount: '1500.0000' },
      { beneficiary: 'acct-ben-2', amount: '500.0000' },
    ]);

    expect(batch.status).toBe('DRAFT');
    expect(batch.totalAmount).toBe('2000.0000');
    expect(batch.holdId).toBeTruthy();

    const afterHold = await walletService.getBalance(wallet.id);
    expect(afterHold.available).toBe('3000.0000');
    expect(afterHold.pending).toBe('2000.0000');
    expect(afterHold.ledgerBalance).toBe('5000.0000');

    const submitted = await payoutService.submitBatch(batch.batchId);
    expect(submitted.status).toBe('SETTLED');
    expect(submitted.providerRef).toMatch(/^MOCK-PAY-/);
    expect(submitted.items.every((item) => item.status === 'PAID')).toBe(true);

    const afterSettle = await walletService.getBalance(wallet.id);
    expect(afterSettle.ledgerBalance).toBe('3000.0000');
    expect(afterSettle.available).toBe('3000.0000');
    expect(afterSettle.pending).toBe('0.0000');
  });

  it('rejects batch creation when available balance is insufficient', async () => {
    const wallet = await walletService.createWallet('payout-insufficient', 'NGN');
    await walletService.creditWallet(wallet.id, '100.0000', 'small-credit');

    await expect(
      payoutService.createBatch(wallet.id, [{ beneficiary: 'acct-x', amount: '200.0000' }]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not leave orphan batch when balance is insufficient', async () => {
    const wallet = await walletService.createWallet('payout-no-orphan', 'NGN');
    await walletService.creditWallet(wallet.id, '100.0000', 'tiny-credit');

    await expect(
      payoutService.createBatch(wallet.id, [{ beneficiary: 'acct-z', amount: '200.0000' }]),
    ).rejects.toBeInstanceOf(BadRequestException);

    const batches = await prisma.payoutBatch.findMany({ where: { walletId: wallet.id } });
    expect(batches).toHaveLength(0);
  });

  it('does not leave ledger debit when settlement fails', async () => {
    const wallet = await walletService.createWallet('payout-atomic-fail', 'NGN');
    await walletService.creditWallet(wallet.id, '1000.0000', 'atomic-credit');

    const batch = await payoutService.createBatch(wallet.id, [
      { beneficiary: 'acct-fail', amount: '100.0000' },
    ]);

    await walletService.releaseHold(batch.holdId!);

    await expect(payoutService.submitBatch(batch.batchId)).rejects.toThrow();

    const entry = await prisma.journalEntry.findFirst({
      where: { walletId: wallet.id, reference: `payout-batch:${batch.batchId}` },
    });
    expect(entry).toBeNull();

    const updated = await prisma.payoutBatch.findUnique({ where: { id: batch.batchId } });
    expect(updated?.status).toBe('FAILED');
  });

  it('rejects submit when batch is not in draft', async () => {
    const wallet = await walletService.createWallet('payout-resubmit', 'NGN');
    await walletService.creditWallet(wallet.id, '1000.0000', 'resubmit-credit');

    const batch = await payoutService.createBatch(wallet.id, [
      { beneficiary: 'acct-y', amount: '100.0000' },
    ]);

    await payoutService.submitBatch(batch.batchId);

    await expect(payoutService.submitBatch(batch.batchId)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('rejects concurrent submit of the same draft batch', async () => {
    const wallet = await walletService.createWallet('payout-double-submit', 'NGN');
    await walletService.creditWallet(wallet.id, '1000.0000', 'double-submit-credit');

    const batch = await payoutService.createBatch(wallet.id, [
      { beneficiary: 'acct-once', amount: '100.0000' },
    ]);

    const results = await Promise.allSettled([
      payoutService.submitBatch(batch.batchId),
      payoutService.submitBatch(batch.batchId),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');

    expect(fulfilled.length).toBeGreaterThanOrEqual(1);
    expect(rejected.length).toBeGreaterThanOrEqual(1);

    const entries = await prisma.journalEntry.count({
      where: { walletId: wallet.id, reference: `payout-batch:${batch.batchId}` },
    });
    expect(entries).toBe(1);
  });
});
