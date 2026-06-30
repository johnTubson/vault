import { Injectable } from '@nestjs/common';
import { AuditEventType, Prisma } from '@prisma/client';
import { formatMoney } from '../../common/money';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditQuery {
  page?: number;
  limit?: number;
  eventType?: AuditEventType;
  walletId?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async logWebhookReceived(input: {
    webhookEventId: string;
    providerEventId: string;
    walletId?: string;
    eventType: string;
  }): Promise<void> {
    await this.create({
      eventType: AuditEventType.WEBHOOK_RECEIVED,
      entityType: 'webhook_event',
      entityId: input.webhookEventId,
      walletId: input.walletId,
      payload: {
        providerEventId: input.providerEventId,
        eventType: input.eventType,
      },
    });
  }

  async logWebhookProcessed(input: {
    webhookEventId: string;
    providerEventId: string;
    walletId?: string;
    journalEntryId?: string;
  }): Promise<void> {
    await this.create({
      eventType: AuditEventType.WEBHOOK_PROCESSED,
      entityType: 'webhook_event',
      entityId: input.webhookEventId,
      walletId: input.walletId,
      payload: {
        providerEventId: input.providerEventId,
        journalEntryId: input.journalEntryId,
      },
    });
  }

  async logWebhookBlocked(input: {
    providerEventId: string;
    walletId?: string;
    amount: Prisma.Decimal;
    rulesTriggered: unknown;
  }): Promise<void> {
    await this.create({
      eventType: AuditEventType.WEBHOOK_BLOCKED,
      entityType: 'webhook_event',
      entityId: input.providerEventId,
      walletId: input.walletId,
      payload: {
        amount: formatMoney(input.amount),
        rulesTriggered: input.rulesTriggered,
      },
    });
  }

  async logWebhookFlagged(input: {
    providerEventId: string;
    walletId?: string;
    amount: Prisma.Decimal;
    rulesTriggered: unknown;
  }): Promise<void> {
    await this.create({
      eventType: AuditEventType.WEBHOOK_FLAGGED,
      entityType: 'webhook_event',
      entityId: input.providerEventId,
      walletId: input.walletId,
      payload: {
        amount: formatMoney(input.amount),
        rulesTriggered: input.rulesTriggered,
      },
    });
  }

  async logJournalPosted(input: {
    journalEntryId: string;
    walletId: string;
    reference: string;
    amount: Prisma.Decimal;
  }): Promise<void> {
    await this.create({
      eventType: AuditEventType.JOURNAL_POSTED,
      entityType: 'journal_entry',
      entityId: input.journalEntryId,
      walletId: input.walletId,
      payload: {
        reference: input.reference,
        amount: formatMoney(input.amount),
      },
    });
  }

  async logReconciliationRun(input: {
    reportId: string;
    matchedCount: number;
    discrepancyCount: number;
  }): Promise<void> {
    await this.create({
      eventType: AuditEventType.RECONCILIATION_RUN,
      entityType: 'reconciliation_report',
      entityId: input.reportId,
      payload: {
        matchedCount: input.matchedCount,
        discrepancyCount: input.discrepancyCount,
      },
    });
  }

  async listEvents(query: AuditQuery = {}) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const skip = (page - 1) * limit;

    const where = {
      ...(query.eventType ? { eventType: query.eventType } : {}),
      ...(query.walletId ? { walletId: query.walletId } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.auditEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.auditEvent.count({ where }),
    ]);

    return {
      page,
      limit,
      total,
      items: items.map((event) => ({
        id: event.id,
        eventType: event.eventType,
        entityType: event.entityType,
        entityId: event.entityId,
        walletId: event.walletId,
        payload: event.payload,
        createdAt: event.createdAt,
      })),
    };
  }

  private async create(input: {
    eventType: AuditEventType;
    entityType?: string;
    entityId?: string;
    walletId?: string;
    payload?: unknown;
  }): Promise<void> {
    await this.prisma.auditEvent.create({
      data: {
        eventType: input.eventType,
        entityType: input.entityType,
        entityId: input.entityId,
        walletId: input.walletId,
        payload: input.payload as object | undefined,
      },
    });
  }
}
