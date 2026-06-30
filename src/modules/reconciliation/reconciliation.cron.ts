import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { ReconciliationService } from './reconciliation.service';

@Injectable()
export class ReconciliationCronService implements OnModuleInit {
  private readonly logger = new Logger(ReconciliationCronService.name);

  constructor(
    private readonly reconciliationService: ReconciliationService,
    private readonly configService: ConfigService,
    private readonly schedulerRegistry: SchedulerRegistry,
  ) {}

  onModuleInit(): void {
    const expression = this.configService.getOrThrow<string>('RECONCILIATION_CRON');
    const job = new CronJob(expression, () => {
      void this.handleDailyReconciliation();
    });
    this.schedulerRegistry.addCronJob('reconciliation-daily', job);
    job.start();
    this.logger.log(`Scheduled reconciliation cron registered (${expression})`);
  }

  async handleDailyReconciliation(): Promise<void> {
    const result = await this.reconciliationService.run();
    this.logger.log(
      `Reconciliation complete: matched=${result.matchedCount} discrepancies=${result.discrepancyCount}`,
    );
  }
}
