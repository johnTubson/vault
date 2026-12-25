import { createHmac, timingSafeEqual } from 'node:crypto';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  extractWalletId,
  parseJsonBody,
  parsePaystackPayload,
  paystackAmountToMoney,
  verifyPaystackSignature,
  webhookCreditReference,
} from '@/modules/webhook/paystack.adapter';
import { buildChargeSuccessPayload, signPaystackPayload, toRawBody } from '@test/helpers/webhook';

const SECRET = 'demo-secret-change-me';

describe('paystack adapter', () => {
  it('verifies a valid HMAC-SHA512 signature', () => {
    const raw = toRawBody(buildChargeSuccessPayload('wallet-id', 123));
    const signature = signPaystackPayload(raw, SECRET);

    expect(() => verifyPaystackSignature(raw, signature, SECRET)).not.toThrow();
  });

  it('rejects an invalid signature', () => {
    const raw = toRawBody(buildChargeSuccessPayload('wallet-id', 123));

    expect(() => verifyPaystackSignature(raw, 'bad-signature', SECRET)).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a missing signature header', () => {
    const raw = toRawBody(buildChargeSuccessPayload('wallet-id', 123));

    expect(() => verifyPaystackSignature(raw, undefined, SECRET)).toThrow(/Missing/i);
  });

  it('converts Paystack minor units to money strings', () => {
    expect(paystackAmountToMoney(500000, 'NGN')).toBe('5000.0000');
    expect(paystackAmountToMoney(15050, 'NGN')).toBe('150.5000');
  });

  it('converts minor units without floating point division', () => {
    expect(paystackAmountToMoney(1)).toBe('0.0100');
    expect(paystackAmountToMoney(999999999999)).toBe('9999999999.9900');
    expect(() => paystackAmountToMoney(10.5)).toThrow(UnauthorizedException);
  });

  it('parses charge.success payloads and builds idempotent references', () => {
    const payload = buildChargeSuccessPayload('wallet-id', 999);
    const parsed = parsePaystackPayload(payload);

    expect(parsed.event).toBe('charge.success');
    expect(extractWalletId(parsed)).toBe('wallet-id');
    expect(webhookCreditReference(String(parsed.data.id))).toBe('webhook:paystack:999');
  });

  it('uses timing-safe comparison for signatures', () => {
    const raw = toRawBody(buildChargeSuccessPayload('wallet-id', 123));
    const signature = signPaystackPayload(raw, SECRET);
    const tampered = signature.slice(0, -1) + (signature.endsWith('a') ? 'b' : 'a');

    expect(() => verifyPaystackSignature(raw, tampered, SECRET)).toThrow(UnauthorizedException);
    expect(createHmac('sha512', SECRET).update(raw).digest('hex')).toBe(signature);
    expect(timingSafeEqual(Buffer.from(signature), Buffer.from(signature))).toBe(true);
  });

  it('verifies the signature over the exact raw bytes, not re-serialized JSON', () => {
    const payload = buildChargeSuccessPayload('wallet-id', 123);
    const raw = Buffer.from(JSON.stringify(payload, null, 2));
    const signature = signPaystackPayload(raw, SECRET);

    expect(() => verifyPaystackSignature(raw, signature, SECRET)).not.toThrow();
    expect(signPaystackPayload(toRawBody(JSON.parse(raw.toString('utf8'))), SECRET)).not.toBe(
      signature,
    );
  });

  it('rejects a body whose bytes differ from the signed bytes', () => {
    const payload = buildChargeSuccessPayload('wallet-id', 123);
    const signature = signPaystackPayload(toRawBody(payload), SECRET);
    const reformatted = Buffer.from(JSON.stringify(payload, null, 2));

    expect(() => verifyPaystackSignature(reformatted, signature, SECRET)).toThrow(
      UnauthorizedException,
    );
  });

  it('parseJsonBody rejects bytes that are not JSON', () => {
    expect(() => parseJsonBody(Buffer.from('not json'))).toThrow(BadRequestException);
  });

  it('parsePaystackPayload rejects a payload without data.id', () => {
    expect(() => parsePaystackPayload({ event: 'charge.success', data: { amount: 100 } })).toThrow(
      UnauthorizedException,
    );
  });

  it.each([null, '', 0, []])('accepts events with non-object metadata: %j', (metadata) => {
    const parsed = parsePaystackPayload({ event: 'transfer.success', data: { id: 1, metadata } });

    expect(extractWalletId(parsed)).toBeUndefined();
  });
});
