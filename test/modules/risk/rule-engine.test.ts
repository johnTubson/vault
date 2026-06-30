import { Prisma, RiskAction, RiskRuleType } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { toMoney } from '@/common/money';
import { evaluateRules, type RiskRuleDefinition } from '@/modules/risk/rule-engine';

const maxAmountRule: RiskRuleDefinition = {
  id: 'rule-max',
  name: 'max_single_credit',
  type: RiskRuleType.MAX_AMOUNT,
  config: { maxAmount: '50000.0000' },
  action: RiskAction.BLOCK,
  enabled: true,
};

const velocityRule: RiskRuleDefinition = {
  id: 'rule-velocity',
  name: 'velocity_per_hour',
  type: RiskRuleType.VELOCITY_PER_HOUR,
  config: { maxCount: 3, windowHours: 1 },
  action: RiskAction.FLAG,
  enabled: true,
};

describe('risk rule engine', () => {
  it('allows transactions under the max amount threshold', () => {
    const result = evaluateRules([maxAmountRule], {
      amount: toMoney('1000.0000'),
      recentEventCount: 0,
    });

    expect(result.decision).toBe(RiskAction.ALLOW);
    expect(result.triggered).toHaveLength(0);
  });

  it('blocks transactions over the max amount threshold', () => {
    const result = evaluateRules([maxAmountRule], {
      amount: toMoney('60000.0000'),
      recentEventCount: 0,
    });

    expect(result.decision).toBe(RiskAction.BLOCK);
    expect(result.triggered).toHaveLength(1);
    expect(result.triggered[0]?.ruleName).toBe('max_single_credit');
  });

  it('flags high-velocity wallets without blocking lower-priority rules', () => {
    const result = evaluateRules([velocityRule], {
      amount: toMoney('100.0000'),
      recentEventCount: 3,
    });

    expect(result.decision).toBe(RiskAction.FLAG);
    expect(result.triggered[0]?.type).toBe(RiskRuleType.VELOCITY_PER_HOUR);
  });

  it('prefers BLOCK over FLAG when both rules trigger', () => {
    const result = evaluateRules([maxAmountRule, velocityRule], {
      amount: toMoney('75000.0000'),
      recentEventCount: 5,
    });

    expect(result.decision).toBe(RiskAction.BLOCK);
    expect(result.triggered).toHaveLength(2);
  });

  it('ignores disabled rules', () => {
    const disabled: RiskRuleDefinition = {
      ...maxAmountRule,
      enabled: false,
    };

    const result = evaluateRules([disabled], {
      amount: toMoney('90000.0000'),
      recentEventCount: 0,
    });

    expect(result.decision).toBe(RiskAction.ALLOW);
  });
});

describe('journalEntryAmount', () => {
  it('returns the larger of debit or credit totals', async () => {
    const { journalEntryAmount } = await import('@/modules/risk/rule-engine');
    const amount = journalEntryAmount([
      { debit: new Prisma.Decimal('100.0000'), credit: new Prisma.Decimal('0.0000') },
      { debit: new Prisma.Decimal('0.0000'), credit: new Prisma.Decimal('100.0000') },
    ]);

    expect(amount.toFixed(4)).toBe('100.0000');
  });
});
