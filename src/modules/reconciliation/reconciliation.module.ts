import { Module } from '@nestjs/common';
import { ApiKeyGuard } from '../../common/auth/api-key.guard';
import { AuditModule } from '../audit/audit.module';
import { ReconciliationController } from './reconciliation.controller';
import { ReconciliationCronService } from './reconciliation.cron';
import { ReconciliationService } from './reconciliation.service';

@Module({
  imports: [AuditModule],
  controllers: [ReconciliationController],
  providers: [ReconciliationService, ReconciliationCronService, ApiKeyGuard],
  exports: [ReconciliationService],
})
export class ReconciliationModule {}
