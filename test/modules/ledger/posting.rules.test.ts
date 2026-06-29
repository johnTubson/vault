import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { ZERO } from '@/common/money';
import {
  normalizePostingLines,
  PostingLineInput,
  PostingValidationError,
  validatePostingLines,
} from '@/modules/ledger/posting.rules';

const accountA = '11111111-1111-1111-1111-111111111111';
const accountB = '22222222-2222-2222-2222-222222222222';
const accountC = '33333333-3333-3333-3333-333333333333';

function balancedPair(amount = '100.0000'): PostingLineInput[] {
  return [
    { accountId: accountA, debit: amount },
    { accountId: accountB, credit: amount },
  ];
}

describe('posting rules', () => {
  it('rejects fewer than two lines', () => {
    expect(() => validatePostingLines([{ accountId: accountA, debit: '10.0000' }])).toThrow(
      PostingValidationError,
    );
  });

  it('rejects unbalanced debits and credits', () => {
    expect(() =>
      validatePostingLines([
        { accountId: accountA, debit: '100.0000' },
        { accountId: accountB, credit: '99.0000' },
      ]),
    ).toThrow(/unbalanced/i);
  });

  it('rejects a line with both debit and credit', () => {
    expect(() =>
      validatePostingLines([
        { accountId: accountA, debit: '50.0000', credit: '50.0000' },
        { accountId: accountB, credit: '50.0000' },
      ]),
    ).toThrow(/both debit and credit/i);
  });

  it('rejects zero-value lines', () => {
    expect(() =>
      validatePostingLines([
        { accountId: accountA, debit: '0.0000' },
        { accountId: accountB, credit: '0.0000' },
      ]),
    ).toThrow(/debit or credit/i);
  });

  it('rejects negative amounts', () => {
    expect(() =>
      validatePostingLines([
        { accountId: accountA, debit: '-1.0000' },
        { accountId: accountB, credit: '1.0000' },
      ]),
    ).toThrow(/non-negative/i);
  });

  it('accepts a balanced two-line entry', () => {
    expect(() => validatePostingLines(balancedPair())).not.toThrow();
  });

  it('accepts a balanced multi-line entry', () => {
    const lines = normalizePostingLines([
      { accountId: accountA, debit: '150.0000' },
      { accountId: accountB, credit: '100.0000' },
      { accountId: accountC, credit: '50.0000' },
    ]);

    expect(lines).toHaveLength(3);

    const totalDebits = lines.reduce((sum, line) => sum.add(line.debit), ZERO);
    const totalCredits = lines.reduce((sum, line) => sum.add(line.credit), ZERO);

    expect(totalDebits.equals(totalCredits)).toBe(true);
    expect(totalDebits).toEqual(new Prisma.Decimal('150.0000'));
  });
});
