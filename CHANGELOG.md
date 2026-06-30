# Changelog

All notable changes to Vault are documented here.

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
