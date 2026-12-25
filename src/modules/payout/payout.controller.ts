import { Body, Controller, Headers, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ApiKeyGuard } from '../../common/auth/api-key.guard';
import { HttpIdempotencyService } from '../../common/idempotency/http-idempotency.service';
import { CreatePayoutBatchDto, PayoutBatchResponseDto } from './dto/payout.dto';
import { PayoutService } from './payout.service';

@ApiTags('payouts')
@ApiSecurity('api-key')
@ApiUnauthorizedResponse({ description: 'Missing or invalid API key' })
@UseGuards(ApiKeyGuard)
@Controller('payouts/batches')
export class PayoutController {
  constructor(
    private readonly payoutService: PayoutService,
    private readonly httpIdempotency: HttpIdempotencyService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a draft payout batch and hold funds' })
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiCreatedResponse({ type: PayoutBatchResponseDto })
  createBatch(
    @Body() dto: CreatePayoutBatchDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ) {
    const key = this.httpIdempotency.requireKey(idempotencyKey);
    return this.httpIdempotency.execute({
      key,
      scope: 'POST:/payouts/batches',
      body: dto,
      handler: () => this.payoutService.createBatch(dto.walletId, dto.items),
    });
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit a draft payout batch to the mock provider' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiOkResponse({ type: PayoutBatchResponseDto })
  submitBatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ) {
    if (!idempotencyKey?.trim()) {
      return this.payoutService.submitBatch(id);
    }

    return this.httpIdempotency.execute({
      key: idempotencyKey.trim(),
      scope: `POST:/payouts/batches/${id}/submit`,
      body: { id },
      statusCode: 200,
      handler: () => this.payoutService.submitBatch(id),
    });
  }
}
