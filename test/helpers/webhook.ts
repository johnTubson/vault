import { createHmac } from 'node:crypto';

export function toRawBody(payload: unknown): Buffer {
  return Buffer.from(JSON.stringify(payload), 'utf8');
}

export function signPaystackPayload(rawBody: Buffer | string, secret: string): string {
  return createHmac('sha512', secret).update(rawBody).digest('hex');
}

export function buildChargeSuccessPayload(
  walletId: string,
  eventId: number | string,
  amountMinor = 500000,
) {
  return {
    event: 'charge.success',
    data: {
      id: eventId,
      reference: `demo-webhook-${eventId}`,
      amount: amountMinor,
      currency: 'NGN',
      metadata: { walletId },
    },
  };
}
