import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { OutboxStatus, WebhookEventStatus } from '@prisma/client';
import { toMoney } from '../../common/money';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ReconciliationService } from '../reconciliation/reconciliation.service';
import { WalletService } from '../wallet/wallet.service';
import {
  extractWalletId,
  parsePaystackPayload,
  paystackAmountToMoney,
  providerEventId,
  webhookCreditReference,
  type PaystackWebhookPayload,
} from './paystack.adapter';

@Injectable()
export class WebhookProcessorService {
  private readonly logger = new Logger(WebhookProcessorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly walletService: WalletService,
    private readonly idempotency: IdempotencyService,
    private readonly auditService: AuditService,
    private readonly reconciliationService: ReconciliationService,
  ) {}

  async processOutbox(outboxId: string): Promise<void> {
    const outbox = await this.prisma.outboxMessage.findUnique({
      where: { id: outboxId },
      include: { webhookEvent: true },
    });

    if (!outbox) {
      throw new BadRequestException(`Outbox message ${outboxId} not found`);
    }

    if (outbox.status === OutboxStatus.PROCESSED) {
      return;
    }

    await this.prisma.outboxMessage.update({
      where: { id: outboxId },
      data: {
        attempts: { increment: 1 },
        status: OutboxStatus.PENDING,
      },
    });

    await this.prisma.webhookEvent.update({
      where: { id: outbox.webhookEventId },
      data: { status: WebhookEventStatus.PROCESSING },
    });

    try {
      const payload = parsePaystackPayload(outbox.payload);
      const walletId = extractWalletId(payload);
      await this.processPaystackEvent(payload, outbox.webhookEventId, walletId);

      await this.prisma.$transaction([
        this.prisma.outboxMessage.update({
          where: { id: outboxId },
          data: {
            status: OutboxStatus.PROCESSED,
            processedAt: new Date(),
            errorMessage: null,
          },
        }),
        this.prisma.webhookEvent.update({
          where: { id: outbox.webhookEventId },
          data: {
            status: WebhookEventStatus.PROCESSED,
            processedAt: new Date(),
            errorMessage: null,
            walletId: walletId ?? null,
          },
        }),
      ]);

      await this.idempotency.markProcessed('webhook', providerEventId(payload));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown webhook processing error';
      this.logger.error(`Failed to process outbox ${outboxId}: ${message}`);

      await this.prisma.$transaction([
        this.prisma.outboxMessage.update({
          where: { id: outboxId },
          data: {
            status: OutboxStatus.FAILED,
            errorMessage: message,
          },
        }),
        this.prisma.webhookEvent.update({
          where: { id: outbox.webhookEventId },
          data: {
            status: WebhookEventStatus.FAILED,
            errorMessage: message,
          },
        }),
      ]);

      throw error;
    }
  }

  private async processPaystackEvent(
    payload: PaystackWebhookPayload,
    webhookEventId: string,
    walletId?: string,
  ): Promise<void> {
    if (payload.event !== 'charge.success') {
      return;
    }

    const resolvedWalletId = walletId ?? extractWalletId(payload);
    if (!resolvedWalletId) {
      throw new BadRequestException('charge.success webhook missing metadata.walletId');
    }

    const wallet = await this.prisma.wallet.findUnique({ where: { id: resolvedWalletId } });
    if (!wallet) {
      throw new BadRequestException(`Wallet ${resolvedWalletId} not found for webhook processing`);
    }

    const eventId = providerEventId(payload);
    const reference = webhookCreditReference(eventId);
    const amount = paystackAmountToMoney(payload.data.amount, payload.data.currency ?? 'NGN');
    const providerRef = payload.data.reference ?? `paystack:${eventId}`;

    const credit = await this.walletService.creditWallet(resolvedWalletId, amount, reference);

    await this.reconciliationService.recordWebhookSettlement({
      providerRef,
      journalRef: reference,
      amount: toMoney(amount),
      currency: payload.data.currency ?? 'NGN',
    });

    await this.auditService.logWebhookProcessed({
      webhookEventId,
      providerEventId: eventId,
      walletId: resolvedWalletId,
      journalEntryId: credit.journalEntryId,
    });
  }
}
