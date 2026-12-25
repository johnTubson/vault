import {
  BadRequestException,
  Controller,
  Headers,
  Post,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import { ApiBody, ApiCreatedResponse, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { WebhookIngestResponseDto } from './dto/webhook-response.dto';
import { WebhookService } from './webhook.service';

@ApiTags('webhooks')
@Controller('webhooks/paystack')
export class WebhookController {
  constructor(private readonly webhookService: WebhookService) {}

  @Post('mock')
  @ApiOperation({ summary: 'Ingest a mock Paystack webhook (HMAC-SHA512 verified)' })
  @ApiHeader({ name: 'x-paystack-signature', required: true })
  @ApiBody({
    schema: { type: 'object' },
    description: 'Paystack event JSON; the signature covers these exact bytes',
  })
  @ApiCreatedResponse({ type: WebhookIngestResponseDto })
  ingestMock(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-paystack-signature') signature: string | undefined,
  ) {
    if (!req.rawBody) {
      throw new BadRequestException('Raw request body unavailable');
    }

    return this.webhookService.ingestPaystackMock(req.rawBody, signature);
  }
}
