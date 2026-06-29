import { createHmac } from 'node:crypto';

export function signPaystackPayload(payload: unknown, secret: string): string {
  return createHmac('sha512', secret).update(JSON.stringify(payload)).digest('hex');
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
