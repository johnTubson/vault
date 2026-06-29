import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MinLength } from 'class-validator';

const MONEY_PATTERN = /^\d+(\.\d{1,4})?$/;

export class CreateWalletDto {
  @ApiProperty({ example: 'demo-user' })
  @IsString()
  @MinLength(1)
  ownerId!: string;

  @ApiPropertyOptional({ example: 'NGN', default: 'NGN' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  currency?: string;
}

export class CreditWalletDto {
  @ApiProperty({ example: '5000.0000' })
  @IsString()
  @Matches(MONEY_PATTERN, { message: 'amount must be a decimal with up to 4 places' })
  amount!: string;

  @ApiProperty({ example: 'demo-credit' })
  @IsString()
  @MinLength(1)
  reference!: string;
}

export class HoldFundsDto {
  @ApiProperty({ example: '1000.0000' })
  @IsString()
  @Matches(MONEY_PATTERN, { message: 'amount must be a decimal with up to 4 places' })
  amount!: string;

  @ApiPropertyOptional({ example: 'payout-reserve' })
  @IsOptional()
  @IsString()
  reference?: string;
}
