import { Prisma } from '@prisma/client';
import { toDecimal, ZERO } from '../../common/money';

export class PostingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PostingValidationError';
  }
}

export interface PostingLineInput {
  accountId: string;
  debit?: Prisma.Decimal | string;
  credit?: Prisma.Decimal | string;
}

export function validatePostingLines(lines: PostingLineInput[]): void {
  if (lines.length < 2) {
    throw new PostingValidationError('A journal entry must contain at least two lines');
  }

  let totalDebits = ZERO;
  let totalCredits = ZERO;

  for (const [index, line] of lines.entries()) {
    const debit = toDecimal(line.debit);
    const credit = toDecimal(line.credit);

    if (debit.isNegative() || credit.isNegative()) {
      throw new PostingValidationError(`Line ${index + 1} amounts must be non-negative`);
    }

    const hasDebit = debit.gt(ZERO);
    const hasCredit = credit.gt(ZERO);

    if (hasDebit && hasCredit) {
      throw new PostingValidationError(`Line ${index + 1} cannot have both debit and credit`);
    }

    if (!hasDebit && !hasCredit) {
      throw new PostingValidationError(`Line ${index + 1} must have a debit or credit amount`);
    }

    totalDebits = totalDebits.add(debit);
    totalCredits = totalCredits.add(credit);
  }

  if (totalDebits.equals(ZERO) && totalCredits.equals(ZERO)) {
    throw new PostingValidationError('entry total must be greater than zero');
  }

  if (!totalDebits.equals(totalCredits)) {
    throw new PostingValidationError(
      `Journal entry is unbalanced: debits=${totalDebits.toFixed()} credits=${totalCredits.toFixed()}`,
    );
  }
}

export function normalizePostingLines(
  lines: PostingLineInput[],
): Array<{ accountId: string; debit: Prisma.Decimal; credit: Prisma.Decimal }> {
  validatePostingLines(lines);

  return lines.map((line) => ({
    accountId: line.accountId,
    debit: toDecimal(line.debit),
    credit: toDecimal(line.credit),
  }));
}
