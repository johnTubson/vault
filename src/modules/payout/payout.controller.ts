import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CreatePayoutBatchDto } from './dto/payout.dto';
import { PayoutService } from './payout.service';

@ApiTags('payouts')
@Controller('payouts/batches')
export class PayoutController {
  constructor(private readonly payoutService: PayoutService) {}

  @Post()
  @ApiOperation({ summary: 'Create a draft payout batch and hold funds' })
  createBatch(@Body() dto: CreatePayoutBatchDto) {
    return this.payoutService.createBatch(dto.walletId, dto.items);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit a draft payout batch to the mock provider' })
  submitBatch(@Param('id', ParseUUIDPipe) id: string) {
    return this.payoutService.submitBatch(id);
  }
}
