import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { journalEntryAmount } from '../risk/rule-engine';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizePostingLines, PostingLineInput, PostingValidationError } from './posting.rules';

export interface PostJournalInput {
  walletId: string;
  reference: string;
  description?: string;
  lines: PostingLineInput[];
}

@Injectable()
export class LedgerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async post(input: PostJournalInput, tx?: Prisma.TransactionClient) {
    const client = tx ?? this.prisma;

    let normalizedLines: {
      accountId: string;
      debit: Prisma.Decimal;
      credit: Prisma.Decimal;
    }[];

    try {
      normalizedLines = normalizePostingLines(input.lines);
    } catch (error) {
      if (error instanceof PostingValidationError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }

    try {
      const entry = await client.journalEntry.create({
        data: {
          walletId: input.walletId,
          reference: input.reference,
          description: input.description,
          lines: {
            create: normalizedLines,
          },
        },
        include: { lines: true },
      });

      await this.auditService.logJournalPosted({
        journalEntryId: entry.id,
        walletId: input.walletId,
        reference: input.reference,
        amount: journalEntryAmount(entry.lines),
      });

      return entry;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await client.journalEntry.findFirst({
          where: { walletId: input.walletId, reference: input.reference },
          include: { lines: true },
        });
        if (existing) {
          return existing;
        }
      }
      throw error;
    }
  }

  async getAccountBalance(
    accountId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Prisma.Decimal> {
    const client = tx ?? this.prisma;
    const totals = await client.journalLine.aggregate({
      where: { accountId },
      _sum: { debit: true, credit: true },
    });

    const debits = totals._sum.debit ?? new Prisma.Decimal(0);
    const credits = totals._sum.credit ?? new Prisma.Decimal(0);

    return credits.minus(debits);
  }
}
