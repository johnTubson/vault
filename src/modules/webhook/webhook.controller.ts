import { Body, Controller, Headers, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WebhookIngestResponseDto } from './dto/webhook-response.dto';
import { WebhookService } from './webhook.service';

@ApiTags('webhooks')
@Controller('webhooks/paystack')
export class WebhookController {
  constructor(private readonly webhookService: WebhookService) {}

  @Post('mock')
  @ApiOperation({ summary: 'Ingest a mock Paystack webhook (HMAC-SHA512 verified)' })
  @ApiHeader({ name: 'x-paystack-signature', required: true })
  @ApiCreatedResponse({ type: WebhookIngestResponseDto })
  ingestMock(
    @Body() payload: Record<string, unknown>,
    @Headers('x-paystack-signature') signature: string | undefined,
  ) {
    return this.webhookService.ingestPaystackMock(payload, signature);
  }
}
