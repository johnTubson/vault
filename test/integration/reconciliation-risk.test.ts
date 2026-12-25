import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { IdempotencyService } from '@/common/idempotency/idempotency.service';
import { RedisService } from '@/common/redis/redis.module';
import { AuditService } from '@/modules/audit/audit.service';
import { LedgerService } from '@/modules/ledger/ledger.service';
import { ReconciliationService } from '@/modules/reconciliation/reconciliation.service';
import { RiskService } from '@/modules/risk/risk.service';
import { WebhookProcessorService } from '@/modules/webhook/webhook.processor.service';
import { WebhookService } from '@/modules/webhook/webhook.service';
import { WalletService } from '@/modules/wallet/wallet.service';
import { PrismaService } from '@/prisma/prisma.service';
import { buildChargeSuccessPayload, signPaystackPayload, toRawBody } from '@test/helpers/webhook';
import { startTestContainers, stopTestContainers, TestContainers } from '@test/helpers/containers';
import { applyMigrations } from '@test/helpers/migrate';
import { RiskAction, RiskRuleType } from '@prisma/client';

describe('reconciliation and risk integration', () => {
  let containers: TestContainers;
  let prisma: PrismaService;
  let walletService: WalletService;
  let webhookService: WebhookService;
  let webhookProcessor: WebhookProcessorService;
  let reconciliationService: ReconciliationService;
  let auditService: AuditService;
  let redisClient: Redis;

  beforeAll(async () => {
    containers = await startTestContainers();
    applyMigrations();

    prisma = new PrismaService();
    await prisma.onModuleInit();

    redisClient = new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });
    const redisService = { client: redisClient } as RedisService;
    const idempotency = new IdempotencyService(redisService);

    auditService = new AuditService(prisma);
    const ledgerService = new LedgerService(prisma, auditService);
    walletService = new WalletService(prisma, ledgerService);
    reconciliationService = new ReconciliationService(prisma, auditService);
    const riskService = new RiskService(prisma, auditService);
    webhookProcessor = new WebhookProcessorService(
      prisma,
      walletService,
      idempotency,
      auditService,
      reconciliationService,
    );

    const configService = {
      getOrThrow: (key: string) => {
        const value = process.env[key];
        if (!value) {
          throw new Error(`Missing env ${key}`);
        }
        return value;
      },
    } as ConfigService;

    const queue = { add: vi.fn(async () => undefined) } as unknown as Queue;
    webhookService = new WebhookService(
      prisma,
      configService,
      idempotency,
      riskService,
      auditService,
      queue,
    );

    await prisma.riskRule.create({
      data: {
        name: 'max_single_credit_test',
        type: RiskRuleType.MAX_AMOUNT,
        config: { maxAmount: '50000.0000' },
        action: RiskAction.BLOCK,
        enabled: true,
      },
    });
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
    await redisClient.quit();
    await stopTestContainers(containers);
  });

  it('blocks over-limit webhook ingest', async () => {
    const wallet = await walletService.createWallet('risk-block', 'NGN');
    const raw = toRawBody(buildChargeSuccessPayload(wallet.id, 9001, 6_000_000));
    const signature = signPaystackPayload(raw, process.env.PAYSTACK_WEBHOOK_SECRET!);

    await expect(webhookService.ingestPaystackMock(raw, signature)).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    const events = await prisma.webhookEvent.findMany({
      where: { providerEventId: '9001' },
    });
    expect(events).toHaveLength(0);

    const blockedAudit = await prisma.auditEvent.findFirst({
      where: { eventType: 'WEBHOOK_BLOCKED', entityId: '9001' },
    });
    expect(blockedAudit).not.toBeNull();
  });

  it('reports seeded provider mismatch as missing journal', async () => {
    await prisma.providerSettlement.create({
      data: {
        provider: 'paystack',
        providerRef: 'integration-orphan-ref',
        journalRef: 'webhook:paystack:integration-orphan',
        amount: '999.0000',
        currency: 'NGN',
        source: 'integration_test',
      },
    });

    const report = await reconciliationService.run();

    expect(report.discrepancies.some((item) => item.type === 'MISSING_JOURNAL')).toBe(true);
    expect(
      report.discrepancies.some(
        (item) => item.type === 'MISSING_JOURNAL' && item.providerRef === 'integration-orphan-ref',
      ),
    ).toBe(true);
  });

  it('records webhook and ledger events in the audit log', async () => {
    const wallet = await walletService.createWallet('audit-trail', 'NGN');
    const raw = toRawBody(buildChargeSuccessPayload(wallet.id, 9002, 150000));
    const signature = signPaystackPayload(raw, process.env.PAYSTACK_WEBHOOK_SECRET!);

    const ingest = await webhookService.ingestPaystackMock(raw, signature);
    await webhookProcessor.processOutbox(ingest.outboxId!);

    const audit = await auditService.listEvents({ walletId: wallet.id, limit: 50 });

    expect(audit.items.some((event) => event.eventType === 'WEBHOOK_RECEIVED')).toBe(true);
    expect(audit.items.some((event) => event.eventType === 'WEBHOOK_PROCESSED')).toBe(true);
    expect(audit.items.some((event) => event.eventType === 'JOURNAL_POSTED')).toBe(true);
  });
});
