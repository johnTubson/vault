import { Module } from '@nestjs/common';
import { ApiKeyGuard } from '../../common/auth/api-key.guard';
import { IdempotencyModule } from '../../common/idempotency/idempotency.module';
import { LedgerModule } from '../ledger/ledger.module';
import { ReconciliationModule } from '../reconciliation/reconciliation.module';
import { WalletModule } from '../wallet/wallet.module';
import { PayoutController } from './payout.controller';
import { PayoutService } from './payout.service';

@Module({
  imports: [WalletModule, LedgerModule, ReconciliationModule, IdempotencyModule],
  controllers: [PayoutController],
  providers: [PayoutService, ApiKeyGuard],
  exports: [PayoutService],
})
export class PayoutModule {}
