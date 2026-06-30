import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { validateEnv } from './config/env.validation';
import { RedisModule } from './common/redis/redis.module';
import { HealthController } from './health.controller';
import { AuditModule } from './modules/audit/audit.module';
import { LedgerModule } from './modules/ledger/ledger.module';
import { PayoutModule } from './modules/payout/payout.module';
import { ReconciliationModule } from './modules/reconciliation/reconciliation.module';
import { RiskModule } from './modules/risk/risk.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { bullRootConfig, WebhookModule } from './modules/webhook/webhook.module';
import { PrismaModule } from './prisma/prisma.module';
import { ScheduleModule } from '@nestjs/schedule';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    ScheduleModule.forRoot(),
    RedisModule,
    bullRootConfig(),
    PrismaModule,
    AuditModule,
    LedgerModule,
    WalletModule,
    RiskModule,
    WebhookModule,
    PayoutModule,
    ReconciliationModule,
  ],
  controllers: [AppController, HealthController],
})
export class AppModule {}
