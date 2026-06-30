import Redis from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditService } from '@/modules/audit/audit.service';
import { LedgerService } from '@/modules/ledger/ledger.service';
import {
  ReconciliationRunResult,
  ReconciliationService,
} from '@/modules/reconciliation/reconciliation.service';
import { WalletService } from '@/modules/wallet/wallet.service';
import { PrismaService } from '@/prisma/prisma.service';
import { startTestContainers, stopTestContainers, TestContainers } from '@test/helpers/containers';
import { applyMigrations } from '@test/helpers/migrate';
import { AuditEventType } from '@prisma/client';

describe('health and audit integration', () => {
  let containers: TestContainers;
  let prisma: PrismaService;
  let walletService: WalletService;
  let auditService: AuditService;
  let reconciliationService: ReconciliationService;
  let redisClient: Redis;

  beforeAll(async () => {
    containers = await startTestContainers();
    applyMigrations();

    prisma = new PrismaService();
    await prisma.onModuleInit();

    redisClient = new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });
    auditService = new AuditService(prisma);
    const ledgerService = new LedgerService(prisma, auditService);
    walletService = new WalletService(prisma, ledgerService);
    reconciliationService = new ReconciliationService(prisma, auditService);
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
    await redisClient.quit();
    await stopTestContainers(containers);
  });

  it('lists audit events with pagination', async () => {
    const wallet = await walletService.createWallet('audit-pagination', 'NGN');
    await walletService.creditWallet(wallet.id, '1000.0000', 'audit-test-credit');

    const page1 = await auditService.listEvents({ page: 1, limit: 1 });
    expect(page1.page).toBe(1);
    expect(page1.limit).toBe(1);
    expect(page1.total).toBeGreaterThanOrEqual(1);
    expect(page1.items).toHaveLength(1);

    const filtered = await auditService.listEvents({
      walletId: wallet.id,
      eventType: AuditEventType.JOURNAL_POSTED,
    });
    expect(filtered.items.every((event) => event.walletId === wallet.id)).toBe(true);
    expect(filtered.items.some((event) => event.eventType === AuditEventType.JOURNAL_POSTED)).toBe(
      true,
    );
  });

  it('returns latest reconciliation report after manual run', async () => {
    await reconciliationService.run();
    const latest = (await reconciliationService.getLatestReport()) as ReconciliationRunResult;

    expect(latest.reportId).toBeTruthy();
    expect(latest.runAt).toBeInstanceOf(Date);
    expect(typeof latest.matchedCount).toBe('number');
    expect(typeof latest.discrepancyCount).toBe('number');
    expect(Array.isArray(latest.matched)).toBe(true);
    expect(Array.isArray(latest.discrepancies)).toBe(true);
  });

  it('logs reconciliation run in audit trail', async () => {
    const report = await reconciliationService.run();
    const audit = await auditService.listEvents({
      eventType: AuditEventType.RECONCILIATION_RUN,
      limit: 10,
    });

    expect(
      audit.items.some(
        (event) =>
          event.eventType === AuditEventType.RECONCILIATION_RUN &&
          event.entityId === report.reportId,
      ),
    ).toBe(true);
  });
});
