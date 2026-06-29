import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';

export const MONEY_SCALE = 4;

export const ZERO = new Prisma.Decimal('0.0000');

export function toMoney(value: string): Prisma.Decimal {
  const parsed = new Decimal(value);
  if (!parsed.isFinite() || parsed.isNegative()) {
    throw new Error(`Invalid money amount: ${value}`);
  }
  return new Prisma.Decimal(parsed.toFixed(MONEY_SCALE));
}

export function toDecimal(
  value: Prisma.Decimal | Decimal | string | number | null | undefined,
): Prisma.Decimal {
  if (value === null || value === undefined) {
    return ZERO;
  }
  if (value instanceof Prisma.Decimal) {
    return value;
  }
  return new Prisma.Decimal(value.toString());
}

export function formatMoney(value: Prisma.Decimal): string {
  return toDecimal(value).toFixed(MONEY_SCALE);
}

export function assertPositive(value: Prisma.Decimal, field = 'amount'): void {
  if (toDecimal(value).lte(ZERO)) {
    throw new Error(`${field} must be greater than zero`);
  }
}
