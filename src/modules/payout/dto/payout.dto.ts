import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PayoutBatchStatus, PayoutItemStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsString,
  Matches,
  MinLength,
  ValidateNested,
} from 'class-validator';

const MONEY_PATTERN = /^\d+(\.\d{1,4})?$/;

export class PayoutItemDto {
  @ApiProperty({ example: 'acct_1234567890' })
  @IsString()
  @MinLength(1)
  beneficiary!: string;

  @ApiProperty({ example: '1000.0000' })
  @IsString()
  @Matches(MONEY_PATTERN, { message: 'amount must be a decimal with up to 4 places' })
  amount!: string;
}

export class CreatePayoutBatchDto {
  @ApiProperty({ example: '48551c2f-571b-43f8-b4d0-9eb9e3bdcc76' })
  @IsString()
  @MinLength(1)
  walletId!: string;

  @ApiProperty({ type: [PayoutItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PayoutItemDto)
  items!: PayoutItemDto[];
}

export class PayoutItemResponseDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  itemId!: string;

  @ApiProperty({ example: 'acct_1234567890' })
  beneficiary!: string;

  @ApiProperty({ example: '1000.0000' })
  amount!: string;

  @ApiProperty({ enum: PayoutItemStatus, example: PayoutItemStatus.PENDING })
  status!: PayoutItemStatus;

  @ApiPropertyOptional({ example: 'MOCK-PAY-A1B2C3D4' })
  providerRef?: string | null;
}

export class PayoutBatchResponseDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  batchId!: string;

  @ApiProperty({ example: '48551c2f-571b-43f8-b4d0-9eb9e3bdcc76' })
  walletId!: string;

  @ApiProperty({ enum: PayoutBatchStatus, example: PayoutBatchStatus.DRAFT })
  status!: PayoutBatchStatus;

  @ApiProperty({ example: '1000.0000' })
  totalAmount!: string;

  @ApiPropertyOptional({ example: 'b2c3d4e5-f6a7-8901-bcde-f12345678901' })
  holdId?: string | null;

  @ApiPropertyOptional({ example: 'MOCK-PAY-A1B2C3D4' })
  providerRef?: string | null;

  @ApiProperty({ example: '2026-06-29T12:00:00.000Z' })
  createdAt!: Date;

  @ApiPropertyOptional({ example: '2026-06-29T12:01:00.000Z' })
  submittedAt?: Date | null;

  @ApiPropertyOptional({ example: '2026-06-29T12:02:00.000Z' })
  settledAt?: Date | null;

  @ApiProperty({ type: [PayoutItemResponseDto] })
  items!: PayoutItemResponseDto[];
}
