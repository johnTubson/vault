import { ApiProperty } from '@nestjs/swagger';

export class ModuleStatusDto {
  @ApiProperty({ example: 'ok' })
  ledger!: string;

  @ApiProperty({ example: 'ok' })
  wallet!: string;

  @ApiProperty({ example: 'ok' })
  webhook!: string;

  @ApiProperty({ example: 'ok' })
  payout!: string;

  @ApiProperty({ example: 'ok' })
  reconciliation!: string;

  @ApiProperty({ example: 'ok' })
  risk!: string;
}

export class HealthResponseDto {
  @ApiProperty({ example: 'ok' })
  status!: string;

  @ApiProperty({ example: '2026-06-29T12:00:00.000Z' })
  timestamp!: string;

  @ApiProperty({ type: ModuleStatusDto })
  modules!: ModuleStatusDto;
}

export class RootResponseDto {
  @ApiProperty({ example: 'vault-api' })
  service!: string;

  @ApiProperty({ example: '1.0.0' })
  version!: string;

  @ApiProperty({ example: '/docs' })
  docs!: string;

  @ApiProperty({ example: 'ok' })
  status!: string;
}
