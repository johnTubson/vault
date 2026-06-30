import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { HoldStatus } from '@prisma/client';

export class WalletResponseDto {
  @ApiProperty({ example: '48551c2f-571b-43f8-b4d0-9eb9e3bdcc76' })
  id!: string;

  @ApiProperty({ example: 'demo-merchant' })
  ownerId!: string;

  @ApiProperty({ example: 'NGN' })
  currency!: string;

  @ApiProperty({ example: '2026-06-29T12:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-06-29T12:00:00.000Z' })
  updatedAt!: Date;
}

export class CreditResponseDto {
  @ApiProperty({ example: '48551c2f-571b-43f8-b4d0-9eb9e3bdcc76' })
  walletId!: string;

  @ApiProperty({ example: 'demo-credit' })
  reference!: string;

  @ApiProperty({ example: '5000.0000' })
  amount!: string;

  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  journalEntryId!: string;
}

export class WalletBalanceDto {
  @ApiProperty({ example: '48551c2f-571b-43f8-b4d0-9eb9e3bdcc76' })
  walletId!: string;

  @ApiProperty({ example: 'NGN' })
  currency!: string;

  @ApiProperty({ example: '7500.0000', description: 'Sum of all journal credits minus debits' })
  ledgerBalance!: string;

  @ApiProperty({ example: '6500.0000', description: 'Ledger balance minus active holds' })
  available!: string;

  @ApiProperty({ example: '1000.0000', description: 'Sum of active holds' })
  pending!: string;
}

export class HoldResponseDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  holdId!: string;

  @ApiProperty({ example: '48551c2f-571b-43f8-b4d0-9eb9e3bdcc76' })
  walletId!: string;

  @ApiProperty({ example: '1000.0000' })
  amount!: string;

  @ApiPropertyOptional({ example: 'payout-reserve' })
  reference?: string | null;

  @ApiProperty({ enum: HoldStatus, example: HoldStatus.ACTIVE })
  status!: HoldStatus;

  @ApiPropertyOptional({ example: '2026-06-29T12:00:00.000Z' })
  releasedAt?: Date | null;
}
