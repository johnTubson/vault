import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ReconciliationDiscrepancyDto {
  @ApiProperty({ enum: ['MISSING_JOURNAL', 'MISSING_PROVIDER', 'AMOUNT_MISMATCH'] })
  type!: 'MISSING_JOURNAL' | 'MISSING_PROVIDER' | 'AMOUNT_MISMATCH';

  @ApiPropertyOptional({ example: 'seed-orphan-paystack-ref' })
  providerRef?: string;

  @ApiPropertyOptional({ example: 'webhook:paystack:seed-orphan' })
  journalRef?: string;

  @ApiPropertyOptional({ example: '1500.0000' })
  providerAmount?: string;

  @ApiPropertyOptional({ example: '1500.0000' })
  journalAmount?: string;

  @ApiPropertyOptional({ example: 'seed_mismatch' })
  source?: string;
}

export class ReconciliationMatchDto {
  @ApiProperty({ example: 'TXN-12345' })
  providerRef!: string;

  @ApiProperty({ example: 'webhook:paystack:9876543210' })
  journalRef!: string;

  @ApiProperty({ example: '5000.0000' })
  amount!: string;
}

export class ReconciliationRunResponseDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  reportId!: string;

  @ApiProperty({ example: '2026-06-29T12:00:00.000Z' })
  runAt!: Date;

  @ApiProperty({ example: 5 })
  matchedCount!: number;

  @ApiProperty({ example: 1 })
  discrepancyCount!: number;

  @ApiProperty({ type: [ReconciliationMatchDto] })
  matched!: ReconciliationMatchDto[];

  @ApiProperty({ type: [ReconciliationDiscrepancyDto] })
  discrepancies!: ReconciliationDiscrepancyDto[];
}
