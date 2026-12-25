import { Module } from '@nestjs/common';
import { ApiKeyGuard } from '../../common/auth/api-key.guard';
import { IdempotencyModule } from '../../common/idempotency/idempotency.module';
import { LedgerModule } from '../ledger/ledger.module';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';

@Module({
  imports: [LedgerModule, IdempotencyModule],
  controllers: [WalletController],
  providers: [WalletService, ApiKeyGuard],
  exports: [WalletService],
})
export class WalletModule {}
