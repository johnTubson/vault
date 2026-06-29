import { ApiProperty } from '@nestjs/swagger';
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
