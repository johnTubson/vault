import { createHmac, timingSafeEqual } from 'node:crypto';
import { UnauthorizedException } from '@nestjs/common';
import { formatMoney, toMoney } from '../../common/money';

export interface PaystackWebhookPayload {
  event: string;
  data: {
    id: number | string;
    reference?: string;
    amount: number;
    currency?: string;
    metadata?: {
      walletId?: string;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
}

export function verifyPaystackSignature(
  payload: unknown,
  signature: string | undefined,
  secret: string,
): void {
  if (!signature) {
    throw new UnauthorizedException('Missing x-paystack-signature header');
  }

  const expected = createHmac('sha512', secret).update(JSON.stringify(payload)).digest('hex');

  const expectedBuffer = Buffer.from(expected, 'utf8');
  const signatureBuffer = Buffer.from(signature, 'utf8');

  if (
    expectedBuffer.length !== signatureBuffer.length ||
    !timingSafeEqual(expectedBuffer, signatureBuffer)
  ) {
    throw new UnauthorizedException('Invalid webhook signature');
  }
}

export function parsePaystackPayload(payload: unknown): PaystackWebhookPayload {
  if (!payload || typeof payload !== 'object') {
    throw new UnauthorizedException('Invalid webhook payload');
  }

  const body = payload as PaystackWebhookPayload;
  if (!body.event || !body.data?.id) {
    throw new UnauthorizedException('Invalid Paystack webhook payload');
  }

  return body;
}

// Paystack amounts are in minor currency units (kobo for NGN).
const MINOR_UNITS_PER_MAJOR = 100;

export function paystackAmountToMoney(amountInMinorUnits: number, _currency = 'NGN'): string {
  if (!Number.isFinite(amountInMinorUnits) || amountInMinorUnits <= 0) {
    throw new UnauthorizedException('Invalid Paystack amount');
  }

  const majorUnits = amountInMinorUnits / MINOR_UNITS_PER_MAJOR;
  return formatMoney(toMoney(majorUnits.toFixed(4)));
}

export function providerEventId(payload: PaystackWebhookPayload): string {
  return String(payload.data.id);
}

export function extractWalletId(payload: PaystackWebhookPayload): string | undefined {
  return payload.data.metadata?.walletId;
}

export function webhookCreditReference(providerEventIdValue: string): string {
  return `webhook:paystack:${providerEventIdValue}`;
}
