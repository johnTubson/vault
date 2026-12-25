import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const DEFAULT_TTL_MS = 1000 * 60 * 60 * 24;

@Injectable()
export class HttpIdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  hashBody(body: unknown): string {
    return createHash('sha256')
      .update(JSON.stringify(body ?? null))
      .digest('hex');
  }

  requireKey(key: string | undefined): string {
    if (!key?.trim()) {
      throw new BadRequestException('Idempotency-Key header is required');
    }
    return key.trim();
  }

  async execute<T>(params: {
    key: string;
    scope: string;
    body: unknown;
    statusCode?: number;
    handler: () => Promise<T>;
  }): Promise<T> {
    const requestHash = this.hashBody(params.body);
    const now = new Date();
    const existing = await this.prisma.idempotencyRecord.findUnique({
      where: {
        key_scope: { key: params.key, scope: params.scope },
      },
    });

    if (existing && existing.expiresAt > now) {
      if (existing.requestHash !== requestHash) {
        throw new ConflictException('Idempotency-Key reused with a different request body');
      }

      if (existing.responseBody !== null && existing.statusCode !== null) {
        return existing.responseBody as T;
      }

      throw new ConflictException('Idempotent request is already in progress');
    }

    if (existing) {
      await this.prisma.idempotencyRecord.delete({ where: { id: existing.id } });
    }

    try {
      await this.prisma.idempotencyRecord.create({
        data: {
          key: params.key,
          scope: params.scope,
          requestHash,
          expiresAt: new Date(Date.now() + DEFAULT_TTL_MS),
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Idempotent request is already in progress');
      }
      throw error;
    }

    try {
      const result = await params.handler();
      const statusCode = params.statusCode ?? 201;

      await this.prisma.idempotencyRecord.update({
        where: {
          key_scope: { key: params.key, scope: params.scope },
        },
        data: {
          statusCode,
          responseBody: result as Prisma.InputJsonValue,
        },
      });

      return result;
    } catch (error) {
      await this.prisma.idempotencyRecord
        .delete({
          where: {
            key_scope: { key: params.key, scope: params.scope },
          },
        })
        .catch(() => undefined);
      throw error;
    }
  }
}
