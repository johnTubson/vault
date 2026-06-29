import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { WebhookProcessorService } from '../modules/webhook/webhook.processor.service';
import { OUTBOX_QUEUE } from '../modules/webhook/webhook.service';

@Processor(OUTBOX_QUEUE)
export class OutboxProcessor extends WorkerHost {
  private readonly logger = new Logger(OutboxProcessor.name);

  constructor(private readonly webhookProcessor: WebhookProcessorService) {
    super();
  }

  async process(job: Job<{ outboxId: string }>): Promise<void> {
    this.logger.log(`Processing outbox job ${job.id} for ${job.data.outboxId}`);
    await this.webhookProcessor.processOutbox(job.data.outboxId);
  }
}
