import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { IdempotencyModule } from '../../common/idempotency/idempotency.module';
import { AuditModule } from '../audit/audit.module';
import { ReconciliationModule } from '../reconciliation/reconciliation.module';
import { RiskModule } from '../risk/risk.module';
import { WalletModule } from '../wallet/wallet.module';
import { OutboxProcessor } from '../../workers/outbox.processor';
import { WebhookController } from './webhook.controller';
import { WebhookProcessorService } from './webhook.processor.service';
import { OUTBOX_QUEUE, WebhookService } from './webhook.service';

@Module({
  imports: [
    IdempotencyModule,
    AuditModule,
    RiskModule,
    ReconciliationModule,
    WalletModule,
    BullModule.registerQueue({ name: OUTBOX_QUEUE }),
  ],
  controllers: [WebhookController],
  providers: [WebhookService, WebhookProcessorService, OutboxProcessor],
  exports: [WebhookService, WebhookProcessorService],
})
export class WebhookModule {}

export function bullRootConfig() {
  return BullModule.forRootAsync({
    inject: [ConfigService],
    useFactory: (configService: ConfigService) => ({
      connection: { url: configService.getOrThrow<string>('REDIS_URL') },
      prefix: configService.getOrThrow<string>('BULLMQ_PREFIX'),
    }),
  });
}
