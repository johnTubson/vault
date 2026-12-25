import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { OutboxStatus, Prisma, WebhookEventStatus } from '@prisma/client';
import { Queue } from 'bullmq';
import { toMoney } from '../../common/money';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RiskService } from '../risk/risk.service';
import {
  extractWalletId,
  parseJsonBody,
  parsePaystackPayload,
  paystackAmountToMoney,
  providerEventId,
  verifyPaystackSignature,
} from './paystack.adapter';

export const OUTBOX_QUEUE = 'outbox';

export interface WebhookIngestResult {
  ok: true;
  duplicate: boolean;
  webhookEventId: string;
  outboxId?: string;
  riskFlagged?: boolean;
}

@Injectable()
export class WebhookService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly idempotency: IdempotencyService,
    private readonly riskService: RiskService,
    private readonly auditService: AuditService,
    @InjectQueue(OUTBOX_QUEUE) private readonly outboxQueue: Queue,
  ) {}

  async ingestPaystackMock(
    rawBody: Buffer,
    signature: string | undefined,
  ): Promise<WebhookIngestResult> {
    const secret = this.configService.getOrThrow<string>('PAYSTACK_WEBHOOK_SECRET');
    verifyPaystackSignature(rawBody, signature, secret);

    const parsed = parsePaystackPayload(parseJsonBody(rawBody));
    const eventId = providerEventId(parsed);
    const walletId = extractWalletId(parsed);
    let riskFlagged = false;

    if (parsed.event === 'charge.success') {
      const amount = toMoney(
        paystackAmountToMoney(parsed.data.amount, parsed.data.currency ?? 'NGN'),
      );
      const riskResult = await this.riskService.evaluateWebhook({
        providerEventId: eventId,
        walletId,
        amount,
      });
      riskFlagged = riskResult.decision === 'FLAG';
    }

    const existing = await this.prisma.webhookEvent.findUnique({
      where: { providerEventId: eventId },
      include: { outbox: true },
    });

    if (await this.idempotency.isProcessed('webhook', eventId)) {
      return this.duplicateResult(existing, eventId);
    }

    if (existing) {
      if (existing.status === WebhookEventStatus.PROCESSED) {
        await this.idempotency.markProcessed('webhook', eventId);
      }

      return this.handleExistingEvent(existing);
    }

    try {
      const webhookEvent = await this.prisma.webhookEvent.create({
        data: {
          providerEventId: eventId,
          eventType: parsed.event,
          payload: parsed as object,
          status: WebhookEventStatus.RECEIVED,
        },
      });

      const outbox = await this.prisma.outboxMessage.create({
        data: {
          webhookEventId: webhookEvent.id,
          eventType: 'WEBHOOK_PROCESS',
          payload: parsed as object,
        },
      });

      await this.enqueueOutbox(outbox.id);

      await this.auditService.logWebhookReceived({
        webhookEventId: webhookEvent.id,
        providerEventId: eventId,
        walletId,
        eventType: parsed.event,
      });

      return {
        ok: true,
        duplicate: false,
        webhookEventId: webhookEvent.id,
        outboxId: outbox.id,
        riskFlagged,
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const raced = await this.prisma.webhookEvent.findUnique({
          where: { providerEventId: eventId },
          include: { outbox: true },
        });
        if (!raced) {
          return { ok: true, duplicate: true, webhookEventId: eventId };
        }
        return this.handleExistingEvent(raced);
      }
      throw error;
    }
  }

  private duplicateResult(
    existing: { id: string; outbox: { id: string } | null } | null,
    eventId: string,
  ): WebhookIngestResult {
    return {
      ok: true,
      duplicate: true,
      webhookEventId: existing?.id ?? eventId,
      outboxId: existing?.outbox?.id,
    };
  }

  private async handleExistingEvent(
    existing: {
      id: string;
      status: WebhookEventStatus;
      outbox: { id: string; status: OutboxStatus } | null;
    } | null,
  ): Promise<WebhookIngestResult> {
    if (!existing) {
      return { ok: true, duplicate: true, webhookEventId: 'unknown' };
    }

    const outbox = existing.outbox;
    if (
      outbox &&
      (outbox.status === OutboxStatus.PENDING || outbox.status === OutboxStatus.FAILED)
    ) {
      await this.enqueueOutbox(outbox.id);
    }

    return {
      ok: true,
      duplicate: true,
      webhookEventId: existing.id,
      outboxId: outbox?.id,
    };
  }

  private async enqueueOutbox(outboxId: string): Promise<void> {
    await this.outboxQueue.add(
      'process-outbox',
      { outboxId },
      {
        jobId: `outbox-${outboxId}`,
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );
  }
}
