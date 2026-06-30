import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma, RiskAction, WebhookEventStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  evaluateRules,
  RiskEvaluationResult,
  RiskRuleConfig,
  RiskRuleDefinition,
} from './rule-engine';

export interface WebhookRiskContext {
  providerEventId: string;
  walletId?: string;
  amount: Prisma.Decimal;
}

@Injectable()
export class RiskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async evaluateWebhook(context: WebhookRiskContext): Promise<RiskEvaluationResult> {
    const rules = await this.loadRules();
    const recentEventCount = context.walletId
      ? await this.countRecentWebhookEvents(context.walletId)
      : 0;

    const result = evaluateRules(rules, {
      amount: context.amount,
      recentEventCount,
    });

    await this.prisma.riskEvaluation.create({
      data: {
        providerEventId: context.providerEventId,
        walletId: context.walletId,
        amount: context.amount,
        decision: result.decision,
        rulesTriggered: result.triggered as object,
      },
    });

    if (result.decision === RiskAction.BLOCK) {
      await this.auditService.logWebhookBlocked({
        providerEventId: context.providerEventId,
        walletId: context.walletId,
        amount: context.amount,
        rulesTriggered: result.triggered,
      });
      throw new ForbiddenException({
        message: 'Transaction blocked by risk rules',
        rulesTriggered: result.triggered,
      });
    }

    if (result.decision === RiskAction.FLAG) {
      await this.auditService.logWebhookFlagged({
        providerEventId: context.providerEventId,
        walletId: context.walletId,
        amount: context.amount,
        rulesTriggered: result.triggered,
      });
    }

    return result;
  }

  private async loadRules(): Promise<RiskRuleDefinition[]> {
    const rules = await this.prisma.riskRule.findMany({
      where: { enabled: true },
      orderBy: { createdAt: 'asc' },
    });

    return rules.map((rule) => ({
      id: rule.id,
      name: rule.name,
      type: rule.type,
      config: rule.config as RiskRuleConfig,
      action: rule.action,
      enabled: rule.enabled,
    }));
  }

  private async countRecentWebhookEvents(walletId: string): Promise<number> {
    const since = new Date(Date.now() - 60 * 60 * 1000);

    return this.prisma.webhookEvent.count({
      where: {
        walletId,
        createdAt: { gte: since },
        status: {
          in: [
            WebhookEventStatus.RECEIVED,
            WebhookEventStatus.PROCESSING,
            WebhookEventStatus.PROCESSED,
          ],
        },
      },
    });
  }
}
