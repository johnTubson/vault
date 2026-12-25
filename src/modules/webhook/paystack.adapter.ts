import { createHmac, timingSafeEqual } from 'node:crypto';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import Decimal from 'decimal.js';
import { z } from 'zod';
import { formatMoney, MONEY_SCALE, toMoney } from '../../common/money';

// amount and metadata vary by event type (metadata can be null, '' or an object), so they are
// checked where charge.success needs them. Other signed events must still be accepted.
const paystackWebhookSchema = z.object({
  event: z.string().min(1),
  data: z
    .object({
      id: z.union([z.number(), z.string().min(1)]).refine((id) => id !== 0),
      reference: z.string().nullish(),
      amount: z.unknown(),
      currency: z.string().nullish(),
      metadata: z.unknown(),
    })
    .passthrough(),
});

const walletMetadataSchema = z.object({ walletId: z.string().min(1) });

export type PaystackWebhookPayload = z.infer<typeof paystackWebhookSchema>;

export function verifyPaystackSignature(
  rawBody: Buffer,
  signature: string | undefined,
  secret: string,
): void {
  if (!signature) {
    throw new UnauthorizedException('Missing x-paystack-signature header');
  }

  const expected = createHmac('sha512', secret).update(rawBody).digest('hex');

  const expectedBuffer = Buffer.from(expected, 'utf8');
  const signatureBuffer = Buffer.from(signature, 'utf8');

  if (
    expectedBuffer.length !== signatureBuffer.length ||
    !timingSafeEqual(expectedBuffer, signatureBuffer)
  ) {
    throw new UnauthorizedException('Invalid webhook signature');
  }
}

export function parseJsonBody(rawBody: Buffer): unknown {
  try {
    return JSON.parse(rawBody.toString('utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new BadRequestException('Webhook body is not valid JSON');
    }
    throw error;
  }
}

export function parsePaystackPayload(payload: unknown): PaystackWebhookPayload {
  const result = paystackWebhookSchema.safeParse(payload);
  if (!result.success) {
    throw new UnauthorizedException('Invalid Paystack webhook payload');
  }

  return result.data;
}

// Paystack amounts are in minor currency units (kobo for NGN).
const MINOR_UNITS_PER_MAJOR = 100;

export function paystackAmountToMoney(amountInMinorUnits: unknown, _currency = 'NGN'): string {
  if (
    typeof amountInMinorUnits !== 'number' ||
    !Number.isInteger(amountInMinorUnits) ||
    amountInMinorUnits <= 0
  ) {
    throw new UnauthorizedException('Invalid Paystack amount');
  }

  const majorUnits = new Decimal(amountInMinorUnits).div(MINOR_UNITS_PER_MAJOR);
  return formatMoney(toMoney(majorUnits.toFixed(MONEY_SCALE)));
}

export function providerEventId(payload: PaystackWebhookPayload): string {
  return String(payload.data.id);
}

export function extractWalletId(payload: PaystackWebhookPayload): string | undefined {
  const metadata = walletMetadataSchema.safeParse(payload.data.metadata);
  return metadata.success ? metadata.data.walletId : undefined;
}

export function webhookCreditReference(providerEventIdValue: string): string {
  return `webhook:paystack:${providerEventIdValue}`;
}
