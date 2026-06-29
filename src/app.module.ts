import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { validateEnv } from './config/env.validation';
import { RedisModule } from './common/redis/redis.module';
import { HealthController } from './health.controller';
import { LedgerModule } from './modules/ledger/ledger.module';
import { PayoutModule } from './modules/payout/payout.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { bullRootConfig, WebhookModule } from './modules/webhook/webhook.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    RedisModule,
    bullRootConfig(),
    PrismaModule,
    LedgerModule,
    WalletModule,
    WebhookModule,
    PayoutModule,
  ],
  controllers: [AppController, HealthController],
})
export class AppModule {}
