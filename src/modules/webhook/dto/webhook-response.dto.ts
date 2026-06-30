import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class WebhookIngestResponseDto {
  @ApiProperty({ example: true })
  ok!: true;

  @ApiProperty({ example: false, description: 'True when event was already processed' })
  duplicate!: boolean;

  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  webhookEventId!: string;

  @ApiPropertyOptional({ example: 'b2c3d4e5-f6a7-8901-bcde-f12345678901' })
  outboxId?: string;

  @ApiPropertyOptional({ example: false, description: 'True when risk rules flagged but allowed' })
  riskFlagged?: boolean;
}
