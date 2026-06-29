import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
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
  constructor(private readonly prisma: PrismaService) {}

  async post(input: PostJournalInput) {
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

    return this.prisma.journalEntry.create({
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
  }

  async getAccountBalance(accountId: string): Promise<Prisma.Decimal> {
    const totals = await this.prisma.journalLine.aggregate({
      where: { accountId },
      _sum: { debit: true, credit: true },
    });

    const debits = totals._sum.debit ?? new Prisma.Decimal(0);
    const credits = totals._sum.credit ?? new Prisma.Decimal(0);

    return credits.minus(debits);
  }
}
