import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { AuditEventType } from '@prisma/client';

export class AuditQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20, default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ enum: AuditEventType, example: AuditEventType.JOURNAL_POSTED })
  @IsOptional()
  @IsEnum(AuditEventType)
  eventType?: AuditEventType;

  @ApiPropertyOptional({ example: '48551c2f-571b-43f8-b4d0-9eb9e3bdcc76' })
  @IsOptional()
  @IsUUID()
  walletId?: string;

  @ApiPropertyOptional({ example: 'createdAt:desc' })
  @IsOptional()
  @IsString()
  sort?: string;
}

export class AuditEventDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  id!: string;

  @ApiProperty({ enum: AuditEventType, example: AuditEventType.JOURNAL_POSTED })
  eventType!: AuditEventType;

  @ApiPropertyOptional({ example: 'journal_entry' })
  entityType?: string | null;

  @ApiPropertyOptional({ example: 'b2c3d4e5-f6a7-8901-bcde-f12345678901' })
  entityId?: string | null;

  @ApiPropertyOptional({ example: '48551c2f-571b-43f8-b4d0-9eb9e3bdcc76' })
  walletId?: string | null;

  @ApiPropertyOptional({ example: { reference: 'demo-credit', amount: '5000.0000' } })
  payload?: unknown;

  @ApiProperty({ example: '2026-06-29T12:00:00.000Z' })
  createdAt!: Date;
}

export class AuditListResponseDto {
  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  limit!: number;

  @ApiProperty({ example: 42 })
  total!: number;

  @ApiProperty({ type: [AuditEventDto] })
  items!: AuditEventDto[];
}
