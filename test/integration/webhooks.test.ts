import { UnauthorizedException } from '@nestjs/common';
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
import { OUTBOX_QUEUE, WebhookService } from '@/modules/webhook/webhook.service';
import { WalletService } from '@/modules/wallet/wallet.service';
import { PrismaService } from '@/prisma/prisma.service';
import { buildChargeSuccessPayload, signPaystackPayload } from '@test/helpers/webhook';
import { startTestContainers, stopTestContainers, TestContainers } from '@test/helpers/containers';
import { applyMigrations } from '@test/helpers/migrate';

describe('webhook integration', () => {
  let containers: TestContainers;
  let prisma: PrismaService;
  let walletService: WalletService;
  let webhookService: WebhookService;
  let webhookProcessor: WebhookProcessorService;
  let redisClient: Redis;
  let queueAdd: ReturnType<typeof vi.fn>;

  beforeAll(async () => {
    containers = await startTestContainers();
    applyMigrations();

    prisma = new PrismaService();
    await prisma.onModuleInit();

    redisClient = new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });
    const redisService = { client: redisClient } as RedisService;
    const idempotency = new IdempotencyService(redisService);

    const ledgerService = new LedgerService(prisma, new AuditService(prisma));
    walletService = new WalletService(prisma, ledgerService);
    const auditService = new AuditService(prisma);
    const reconciliationService = new ReconciliationService(prisma, auditService);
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

    queueAdd = vi.fn(async () => undefined);
    const queue = { add: queueAdd } as unknown as Queue;
    webhookService = new WebhookService(
      prisma,
      configService,
      idempotency,
      riskService,
      auditService,
      queue,
    );
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
    await redisClient.quit();
    await stopTestContainers(containers);
  });

  it('rejects invalid webhook signatures with 401', async () => {
    const wallet = await walletService.createWallet('webhook-invalid-sig', 'NGN');
    const payload = buildChargeSuccessPayload(wallet.id, 111);

    await expect(
      webhookService.ingestPaystackMock(payload, 'invalid-signature'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('processes charge.success and credits wallet once', async () => {
    const wallet = await walletService.createWallet('webhook-credit', 'NGN');
    const payload = buildChargeSuccessPayload(wallet.id, 222, 250000);
    const signature = signPaystackPayload(payload, process.env.PAYSTACK_WEBHOOK_SECRET!);

    const first = await webhookService.ingestPaystackMock(payload, signature);
    expect(first.duplicate).toBe(false);
    expect(first.outboxId).toBeDefined();

    await webhookProcessor.processOutbox(first.outboxId!);

    const afterFirst = await walletService.getBalance(wallet.id);
    expect(afterFirst.ledgerBalance).toBe('2500.0000');

    const second = await webhookService.ingestPaystackMock(payload, signature);
    expect(second.duplicate).toBe(true);

    await webhookProcessor.processOutbox(first.outboxId!);

    const afterDuplicate = await walletService.getBalance(wallet.id);
    expect(afterDuplicate.ledgerBalance).toBe('2500.0000');
  });

  it('handles concurrent duplicate ingest safely', async () => {
    const wallet = await walletService.createWallet('webhook-concurrent', 'NGN');
    const payload = buildChargeSuccessPayload(wallet.id, 444, 50000);
    const signature = signPaystackPayload(payload, process.env.PAYSTACK_WEBHOOK_SECRET!);

    const [first, second] = await Promise.all([
      webhookService.ingestPaystackMock(payload, signature),
      webhookService.ingestPaystackMock(payload, signature),
    ]);

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(first.duplicate || second.duplicate).toBe(true);

    const events = await prisma.webhookEvent.findMany({
      where: { providerEventId: '444' },
    });
    expect(events).toHaveLength(1);
  });

  it('marks failed processing for retry and succeeds on reprocess', async () => {
    const wallet = await walletService.createWallet('webhook-retry', 'NGN');
    const payload = buildChargeSuccessPayload(wallet.id, 333, 100000);
    const signature = signPaystackPayload(payload, process.env.PAYSTACK_WEBHOOK_SECRET!);

    const ingest = await webhookService.ingestPaystackMock(payload, signature);
    expect(ingest.outboxId).toBeDefined();

    const creditSpy = vi
      .spyOn(walletService, 'creditWallet')
      .mockRejectedValueOnce(new Error('transient db error'));

    await expect(webhookProcessor.processOutbox(ingest.outboxId!)).rejects.toThrow(
      'transient db error',
    );

    const failedOutbox = await prisma.outboxMessage.findUnique({ where: { id: ingest.outboxId! } });
    expect(failedOutbox?.status).toBe('FAILED');

    creditSpy.mockRestore();

    await prisma.outboxMessage.update({
      where: { id: ingest.outboxId! },
      data: { status: 'PENDING', errorMessage: null },
    });
    await prisma.webhookEvent.update({
      where: { id: ingest.webhookEventId },
      data: { status: 'RECEIVED', errorMessage: null },
    });

    await webhookProcessor.processOutbox(ingest.outboxId!);

    const balance = await walletService.getBalance(wallet.id);
    expect(balance.ledgerBalance).toBe('1000.0000');
  });

  it('re-enqueues FAILED outbox on duplicate ingest', async () => {
    const wallet = await walletService.createWallet('webhook-reenqueue', 'NGN');
    const payload = buildChargeSuccessPayload(wallet.id, 555, 50000);
    const signature = signPaystackPayload(payload, process.env.PAYSTACK_WEBHOOK_SECRET!);

    const ingest = await webhookService.ingestPaystackMock(payload, signature);
    queueAdd.mockClear();

    vi.spyOn(walletService, 'creditWallet').mockRejectedValueOnce(new Error('processing failed'));
    await expect(webhookProcessor.processOutbox(ingest.outboxId!)).rejects.toThrow(
      'processing failed',
    );

    await webhookService.ingestPaystackMock(payload, signature);

    expect(queueAdd).toHaveBeenCalledWith(
      'process-outbox',
      { outboxId: ingest.outboxId },
      expect.objectContaining({ jobId: `outbox-${ingest.outboxId}` }),
    );
  });

  it('enqueues the outbox job on a real BullMQ queue', async () => {
    const queue = new Queue(OUTBOX_QUEUE, { connection: { url: process.env.REDIS_URL } });
    queueAdd.mockImplementationOnce(queue.add.bind(queue));

    try {
      const wallet = await walletService.createWallet('webhook-real-queue', 'NGN');
      const payload = buildChargeSuccessPayload(wallet.id, 666, 50000);
      const signature = signPaystackPayload(payload, process.env.PAYSTACK_WEBHOOK_SECRET!);

      const ingest = await webhookService.ingestPaystackMock(payload, signature);

      const jobs = await queue.getJobs(['waiting']);
      expect(jobs.map((job) => job.data)).toEqual([{ outboxId: ingest.outboxId }]);
    } finally {
      await queue.close();
    }
  });
});
