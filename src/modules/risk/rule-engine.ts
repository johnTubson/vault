import { Prisma, RiskAction, RiskRuleType } from '@prisma/client';
import { toDecimal, toMoney } from '../../common/money';

export interface RiskRuleConfig {
  maxAmount?: string;
  maxCount?: number;
  windowHours?: number;
}

export interface RiskRuleDefinition {
  id: string;
  name: string;
  type: RiskRuleType;
  config: RiskRuleConfig;
  action: RiskAction;
  enabled: boolean;
}

export interface RiskEvaluationInput {
  amount: Prisma.Decimal;
  recentEventCount: number;
}

export interface TriggeredRule {
  ruleId: string;
  ruleName: string;
  type: RiskRuleType;
  action: RiskAction;
}

export interface RiskEvaluationResult {
  decision: RiskAction;
  triggered: TriggeredRule[];
}

function evaluateRule(rule: RiskRuleDefinition, input: RiskEvaluationInput): boolean {
  if (!rule.enabled) {
    return false;
  }

  switch (rule.type) {
    case RiskRuleType.MAX_AMOUNT: {
      const maxAmount = rule.config.maxAmount;
      if (!maxAmount) {
        return false;
      }
      return input.amount.gt(toMoney(maxAmount));
    }
    case RiskRuleType.VELOCITY_PER_HOUR: {
      const maxCount = rule.config.maxCount ?? 0;
      return input.recentEventCount >= maxCount;
    }
    default:
      return false;
  }
}

export function evaluateRules(
  rules: RiskRuleDefinition[],
  input: RiskEvaluationInput,
): RiskEvaluationResult {
  const triggered: TriggeredRule[] = [];

  for (const rule of rules) {
    if (evaluateRule(rule, input)) {
      triggered.push({
        ruleId: rule.id,
        ruleName: rule.name,
        type: rule.type,
        action: rule.action,
      });
    }
  }

  if (triggered.some((rule) => rule.action === RiskAction.BLOCK)) {
    return { decision: RiskAction.BLOCK, triggered };
  }

  if (triggered.some((rule) => rule.action === RiskAction.FLAG)) {
    return { decision: RiskAction.FLAG, triggered };
  }

  return { decision: RiskAction.ALLOW, triggered };
}

export function journalEntryAmount(
  lines: Array<{ debit: Prisma.Decimal; credit: Prisma.Decimal }>,
): Prisma.Decimal {
  const credits = lines.reduce((sum, line) => sum.add(toDecimal(line.credit)), toDecimal(0));
  const debits = lines.reduce((sum, line) => sum.add(toDecimal(line.debit)), toDecimal(0));
  return credits.gte(debits) ? credits : debits;
}
