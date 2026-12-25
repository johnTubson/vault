# Changelog

All notable changes to Vault are documented here.

## [1.1.0] — 2026-12-25

### Added

- API key auth (`x-api-key` / Bearer) on wallet, payout, reconciliation, and audit routes
- Durable HTTP `Idempotency-Key` store for credit, hold, and payout batch create
- Pessimistic wallet row locks (`SELECT … FOR UPDATE`) on hold and payout batch create
- Atomic draft→submitted transition on payout submit
- Redis marker for processed webhooks is written with `SET NX`
- Tests for the API key guard, concurrent holds, concurrent payout submit, idempotent credits, raw-body webhook signatures, and enqueuing on a real BullMQ queue

### Changed

- Webhooks remain HMAC-only (no API key)
- Swagger documents API key security scheme

### Fixed

- Webhook HMAC is verified over the raw request bytes instead of re-serialized JSON
- Webhook ingest no longer fails at enqueue: the outbox job id contained a colon, which BullMQ rejects
- Paystack minor-unit conversion uses decimal.js and rejects fractional minor units
- API keys are compared in constant time

## [1.0.0] — 2026-07-01

First portfolio-ready release.

### Added

- Double-entry ledger with `LedgerService.post()` balance invariant
- Wallet CRUD, credits, holds, and available/pending balance queries
- Paystack mock webhooks with HMAC-SHA512 verification and Redis idempotency
- BullMQ outbox worker for async webhook processing
- Payout batch lifecycle: draft → submitted → settled | failed
- Daily reconciliation cron and manual `POST /reconciliation/run`
- Configurable risk rules (max amount, velocity per hour) on webhook ingest
- Paginated audit log at `GET /audit`
- Demo seed: 3 wallets (`demo-merchant`, `demo-vendor`, `demo-escrow`) with journal entries
- Complete OpenAPI response schemas at `/docs`
- 20+ integration tests with Testcontainers
