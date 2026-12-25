# Vault

Fintech wallet and payout ledger API — double-entry accounting, idempotent webhooks, reconciliation, and risk rules.

What this shows:

- **One balanced write path.** Every journal post is double-entry and goes through a single function that rejects unbalanced entries.
- **Safe retries and races.** Idempotency-Key store, wallet row locks, atomic payout submit, and webhook dedupe.
- **Reconciliation.** A report compares provider settlements with the ledger and names three discrepancy types: `MISSING_JOURNAL`, `MISSING_PROVIDER`, and `AMOUNT_MISMATCH`.

## Stack

NestJS 11 · TypeScript · Prisma · PostgreSQL · Redis · BullMQ · Docker Compose

## Quick start

```bash
cp .env.example .env
docker compose up -d
pnpm install
pnpm db:migrate && pnpm db:seed
pnpm dev
```

Swagger UI: http://localhost:3000/docs

## Demo seed

After `pnpm db:seed`, three wallets are ready for exploration:

| Owner ID        | Balance (ledger) | Notes                             |
| --------------- | ---------------- | --------------------------------- |
| `demo-merchant` | 36,700 NGN       | 3 credits + 5,000 NGN active hold |
| `demo-vendor`   | 16,500 NGN       | 2 credits                         |
| `demo-escrow`   | 9,500 NGN        | 2 credits (escrow deposits)       |

Find wallet IDs:

```bash
pnpm db:studio
# or query: SELECT id, "ownerId" FROM "Wallet";
```

Risk rules and a reconciliation orphan settlement are also seeded.

## Demo flow

All wallet, payout, reconciliation, and audit routes require `x-api-key` (see `.env` `API_KEY`). Credit, hold and payout batch create require `Idempotency-Key`; payout submit accepts one. Webhooks stay HMAC-only.

```bash
API_KEY="vault-demo-api-key-change-me"
WALLET_ID="<wallet-id>"

# Check balance
curl http://localhost:3000/wallets/$WALLET_ID/balance \
  -H "x-api-key: $API_KEY"

# Credit wallet
curl -X POST http://localhost:3000/wallets/$WALLET_ID/credit \
  -H "Content-Type: application/json" \
  -H "x-api-key: $API_KEY" \
  -H "Idempotency-Key: demo-credit-1" \
  -d '{"amount":"5000.0000","reference":"demo-credit"}'

# Mock webhook (compute signature) — no API key
PAYLOAD='{"event":"charge.success","data":{"id":9876543210,"reference":"demo-webhook","amount":500000,"currency":"NGN","metadata":{"walletId":"'"$WALLET_ID"'"}}}'
SIG=$(node -e "const c=require('crypto');const p=process.argv[1];const s=process.argv[2];console.log(c.createHmac('sha512',s).update(p).digest('hex'))" "$PAYLOAD" "demo-secret-change-me")
curl -X POST http://localhost:3000/webhooks/paystack/mock \
  -H "Content-Type: application/json" \
  -H "x-paystack-signature: $SIG" \
  -d "$PAYLOAD"

# Create payout batch (holds funds)
curl -X POST http://localhost:3000/payouts/batches \
  -H "Content-Type: application/json" \
  -H "x-api-key: $API_KEY" \
  -H "Idempotency-Key: demo-payout-1" \
  -d '{"walletId":"'"$WALLET_ID"'","items":[{"beneficiary":"acct_123","amount":"1000.0000"}]}'

# Submit batch to mock provider (settles + debits ledger)
curl -X POST http://localhost:3000/payouts/batches/<batch-id>/submit \
  -H "x-api-key: $API_KEY"

# Run reconciliation and view report
curl -X POST http://localhost:3000/reconciliation/run \
  -H "x-api-key: $API_KEY"
curl http://localhost:3000/reconciliation/reports/latest \
  -H "x-api-key: $API_KEY"

# Audit log
curl "http://localhost:3000/audit?limit=10" \
  -H "x-api-key: $API_KEY"
```

## Webhook verification

The signature is HMAC-SHA512 over the raw request bytes, compared with `timingSafeEqual`. Sign the exact body you send: the same JSON with different whitespace is rejected with a 401.

Duplicates are stopped by a unique index on `providerEventId`. After an event is processed, Redis also keeps a marker for its ID.

## Tests

```bash
pnpm test              # unit tests
pnpm test:integration  # Testcontainers (requires Docker)
```

Last local run (2026-12-25, macOS, Docker): 33 unit and 25 integration tests passed.

## Known limits

- **Balance is enforced in code, not in the database.** A deferred constraint trigger on journal lines would close that gap.
- **No pending or posted states on journal entries.** Holds live in their own table, and journal rows are final when written.
- **One currency in practice.** Wallets have a currency field, but there is one clearing account, created with the first currency the code sees.
- **Reconciliation reads everything.** It loads all settlements and matching entries with no date window, which suits a demo dataset only.
- **No triage after detection.** Nothing classifies or routes a discrepancy.
- **Idempotency records are saved after the operation commits.** If a hold or payout batch succeeds but saving its response fails, a retry can create a second one. Credits are also protected by the unique journal reference.

## License

MIT — portfolio demonstration project.
