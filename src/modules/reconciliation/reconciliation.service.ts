import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { formatMoney, toDecimal } from '../../common/money';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { journalEntryAmount } from '../risk/rule-engine';

export interface ReconciliationDiscrepancy {
  type: 'MISSING_JOURNAL' | 'MISSING_PROVIDER' | 'AMOUNT_MISMATCH';
  providerRef?: string;
  journalRef?: string;
  providerAmount?: string;
  journalAmount?: string;
  source?: string;
}

export interface ReconciliationRunResult {
  reportId: string;
  runAt: Date;
  matchedCount: number;
  discrepancyCount: number;
  matched: Array<{
    providerRef: string;
    journalRef: string;
    amount: string;
  }>;
  discrepancies: ReconciliationDiscrepancy[];
}

const RECONCILABLE_REFERENCE_PREFIXES = ['webhook:paystack:', 'payout-batch:'];

@Injectable()
export class ReconciliationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async run(): Promise<ReconciliationRunResult> {
    const settlements = await this.prisma.providerSettlement.findMany({
      orderBy: { settledAt: 'asc' },
    });

    const journalEntries = await this.prisma.journalEntry.findMany({
      where: {
        OR: RECONCILABLE_REFERENCE_PREFIXES.map((prefix) => ({
          reference: { startsWith: prefix },
        })),
      },
      include: { lines: true },
    });

    const journalByRef = new Map(journalEntries.map((entry) => [entry.reference, entry]));
    const settlementByJournalRef = new Map(
      settlements.map((settlement) => [settlement.journalRef, settlement]),
    );

    const matched: ReconciliationRunResult['matched'] = [];
    const discrepancies: ReconciliationDiscrepancy[] = [];

    for (const settlement of settlements) {
      const journal = journalByRef.get(settlement.journalRef);

      if (!journal) {
        discrepancies.push({
          type: 'MISSING_JOURNAL',
          providerRef: settlement.providerRef,
          journalRef: settlement.journalRef,
          providerAmount: formatMoney(settlement.amount),
          source: settlement.source,
        });
        continue;
      }

      const journalAmount = journalEntryAmount(journal.lines);
      const providerAmount = toDecimal(settlement.amount);

      if (!journalAmount.eq(providerAmount)) {
        discrepancies.push({
          type: 'AMOUNT_MISMATCH',
          providerRef: settlement.providerRef,
          journalRef: settlement.journalRef,
          providerAmount: formatMoney(providerAmount),
          journalAmount: formatMoney(journalAmount),
          source: settlement.source,
        });
        continue;
      }

      matched.push({
        providerRef: settlement.providerRef,
        journalRef: settlement.journalRef,
        amount: formatMoney(providerAmount),
      });
    }

    for (const journal of journalEntries) {
      if (!settlementByJournalRef.has(journal.reference)) {
        discrepancies.push({
          type: 'MISSING_PROVIDER',
          journalRef: journal.reference,
          journalAmount: formatMoney(journalEntryAmount(journal.lines)),
        });
      }
    }

    const reportBody = {
      matched,
      discrepancies,
    };

    const saved = await this.prisma.reconciliationReport.create({
      data: {
        matchedCount: matched.length,
        discrepancyCount: discrepancies.length,
        report: reportBody as object,
      },
    });

    await this.auditService.logReconciliationRun({
      reportId: saved.id,
      matchedCount: matched.length,
      discrepancyCount: discrepancies.length,
    });

    return {
      reportId: saved.id,
      runAt: saved.runAt,
      matchedCount: matched.length,
      discrepancyCount: discrepancies.length,
      matched,
      discrepancies,
    };
  }

  async getLatestReport() {
    const report = await this.prisma.reconciliationReport.findFirst({
      orderBy: { runAt: 'desc' },
    });

    if (!report) {
      throw new NotFoundException('No reconciliation report found. Run reconciliation first.');
    }

    return {
      reportId: report.id,
      runAt: report.runAt,
      matchedCount: report.matchedCount,
      discrepancyCount: report.discrepancyCount,
      ...(report.report as object),
    };
  }

  async recordWebhookSettlement(input: {
    providerRef: string;
    journalRef: string;
    amount: Prisma.Decimal;
    currency?: string;
  }): Promise<void> {
    await this.prisma.providerSettlement.upsert({
      where: { providerRef: input.providerRef },
      update: {
        journalRef: input.journalRef,
        amount: input.amount,
        currency: input.currency ?? 'NGN',
        source: 'webhook',
      },
      create: {
        providerRef: input.providerRef,
        journalRef: input.journalRef,
        amount: input.amount,
        currency: input.currency ?? 'NGN',
        source: 'webhook',
      },
    });
  }

  async recordPayoutSettlement(input: {
    providerRef: string;
    journalRef: string;
    amount: Prisma.Decimal;
    currency?: string;
  }): Promise<void> {
    await this.prisma.providerSettlement.upsert({
      where: { providerRef: input.providerRef },
      update: {
        journalRef: input.journalRef,
        amount: input.amount,
        currency: input.currency ?? 'NGN',
        source: 'payout',
      },
      create: {
        providerRef: input.providerRef,
        journalRef: input.journalRef,
        amount: input.amount,
        currency: input.currency ?? 'NGN',
        source: 'payout',
      },
    });
  }
}
