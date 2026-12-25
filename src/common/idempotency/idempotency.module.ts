import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { HttpIdempotencyService } from './http-idempotency.service';
import { IdempotencyService } from './idempotency.service';

@Module({
  imports: [PrismaModule],
  providers: [IdempotencyService, HttpIdempotencyService],
  exports: [IdempotencyService, HttpIdempotencyService],
})
export class IdempotencyModule {}
