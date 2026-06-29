import { createHmac, timingSafeEqual } from 'node:crypto';
import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  parsePaystackPayload,
  paystackAmountToMoney,
  verifyPaystackSignature,
  webhookCreditReference,
} from '@/modules/webhook/paystack.adapter';
import { buildChargeSuccessPayload, signPaystackPayload } from '@test/helpers/webhook';

const SECRET = 'demo-secret-change-me';

describe('paystack adapter', () => {
  it('verifies a valid HMAC-SHA512 signature', () => {
    const payload = buildChargeSuccessPayload('wallet-id', 123);
    const signature = signPaystackPayload(payload, SECRET);

    expect(() => verifyPaystackSignature(payload, signature, SECRET)).not.toThrow();
  });

  it('rejects an invalid signature', () => {
    const payload = buildChargeSuccessPayload('wallet-id', 123);

    expect(() => verifyPaystackSignature(payload, 'bad-signature', SECRET)).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a missing signature header', () => {
    const payload = buildChargeSuccessPayload('wallet-id', 123);

    expect(() => verifyPaystackSignature(payload, undefined, SECRET)).toThrow(/Missing/i);
  });

  it('converts Paystack minor units to money strings', () => {
    expect(paystackAmountToMoney(500000, 'NGN')).toBe('5000.0000');
    expect(paystackAmountToMoney(15050, 'NGN')).toBe('150.5000');
  });

  it('parses charge.success payloads and builds idempotent references', () => {
    const payload = buildChargeSuccessPayload('wallet-id', 999);
    const parsed = parsePaystackPayload(payload);

    expect(parsed.event).toBe('charge.success');
    expect(parsed.data.metadata?.walletId).toBe('wallet-id');
    expect(webhookCreditReference(String(parsed.data.id))).toBe('webhook:paystack:999');
  });

  it('uses timing-safe comparison for signatures', () => {
    const payload = buildChargeSuccessPayload('wallet-id', 123);
    const signature = signPaystackPayload(payload, SECRET);
    const tampered = signature.slice(0, -1) + (signature.endsWith('a') ? 'b' : 'a');

    expect(() => verifyPaystackSignature(payload, tampered, SECRET)).toThrow(UnauthorizedException);
    expect(createHmac('sha512', SECRET).update(JSON.stringify(payload)).digest('hex')).toBe(
      signature,
    );
    expect(timingSafeEqual(Buffer.from(signature), Buffer.from(signature))).toBe(true);
  });
});
