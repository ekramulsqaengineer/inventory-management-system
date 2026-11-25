# Raw SQL-Managed Tables (Approved Architecture Decision)

## Status
- **Decision:** Approved by project owner (Option A)
- **Date recorded:** 2026-11-25
- **Scope:** `PurchaseReturn`, `PurchaseReturnItem`, `SalesReturn`, `SalesReturnItem`, `SystemSettings`
- **Implementation style:** Raw SQL-managed (no Prisma models)

## Decision

The following tables are intentionally managed through raw SQL services and forward-only SQL migrations, and **do not have Prisma schema models**:

| Table | Purpose | Creating migration | Primary service owner |
|---|---|---|---|
| `PurchaseReturn` | Purchase return header / lifecycle | `prisma/migrations/20261121_p0_purchase_sales_returns.sql` | `purchaseReturnService` in `services/database.service.ts` |
| `PurchaseReturnItem` | Purchase return line items | `prisma/migrations/20261121_p0_purchase_sales_returns.sql` | `purchaseReturnService` in `services/database.service.ts` |
| `SalesReturn` | Sales return header / lifecycle | `prisma/migrations/20261121_p0_purchase_sales_returns.sql` | `salesReturnService` in `services/database.service.ts` |
| `SalesReturnItem` | Sales return line items | `prisma/migrations/20261121_p0_purchase_sales_returns.sql` | `salesReturnService` in `services/database.service.ts` |
| `SystemSettings` | Key/value system settings | `prisma/migrations/20261121_p0_system_settings.sql` | `systemSettingsService` in `services/database.service.ts` |

## Why these tables have no Prisma models

- The project owner explicitly approved Option A: these tables remain Raw SQL-managed.
- Current application behavior already accesses them through raw SQL in `services/database.service.ts`, not through Prisma Client models.
- Adding Prisma models now would be a design change, not documentation of the current approved decision, and could create false expectations or require refactoring.

## Source of truth and ownership

### Database schema
- **Source of truth:** forward-only SQL migration files under `prisma/migrations/` and the actual deployed database state.
- **Environment state:** Neon/staging/production migration application state is unknown and cannot be established through source inspection.
- **Not the source of truth for these tables:** `prisma/schema.prisma` (no models for these five tables by design).

### Application database operations
- `purchaseReturnService` (`services/database.service.ts`) owns raw SQL reads/writes for `PurchaseReturn` and `PurchaseReturnItem`.
- `salesReturnService` (`services/database.service.ts`) owns raw SQL reads/writes for `SalesReturn` and `SalesReturnItem`.
- `systemSettingsService` (`services/database.service.ts`) owns raw SQL reads/writes for `SystemSettings`.

### API surface
- Purchase returns: `app/api/purchase-return/route.ts`, `app/api/purchase-return/[id]/route.ts`
- Sales returns: `app/api/sales-return/route.ts`, `app/api/sales-return/[id]/route.ts`
- System settings: `app/api/system-settings/route.ts`

### Validation/type contracts
- Purchase return validations: `lib/validations.ts` (`PurchaseReturnFormSchema`, `PurchaseReturnUpdateSchema`, `PurchaseReturnSearchSchema`, item schema).
- Sales return validations: `lib/validations.ts` (`SalesReturnFormSchema`, `SalesReturnUpdateSchema`, `SalesReturnSearchSchema`, item schema).
- System settings validations: `lib/validations.ts` (`SystemSettingsFormSchema`, `SystemSettingsSearchSchema`).
- Shared/domain types: `lib/types.ts` where applicable.

## Change management rules (forward-only)

1. **No Prisma model generation expectation.** Do not add or assume `prisma.model PurchaseReturn/SalesReturn/SystemSettings` unless a separate owner-approved architecture change is made.
2. **Schema changes require forward-only SQL migrations.** Add a new migration file under `prisma/migrations/`; do not edit historical applied migrations.
3. **Update service SQL with the migration.** Any column/table/constraint change must be reflected in `services/database.service.ts` raw SQL queries, inserts, updates, and mappers.
4. **Update API/validation/types.** Routes, Zod schemas, TS types/interfaces, and UI payloads must be reviewed for the same change.
5. **Keep migration idempotency/compatibility deliberate.** Use explicit, reviewable SQL; document PG version assumptions where relevant.
6. **Environment state is external.** Source cannot prove whether a migration has been applied in Neon/staging/production; verify before execution.

## Drift-prevention checklist

Before merging changes affecting these tables:

- [ ] Migration SQL reviewed for table/column/constraint/default/index/nullability changes.
- [ ] `services/database.service.ts` raw SQL updated (SELECT/INSERT/UPDATE/DELETE/JOIN/mapper).
- [ ] `lib/validations.ts` schemas updated.
- [ ] `lib/types.ts` and any UI types updated.
- [ ] `app/api/**` routes updated for request/response/filter/status behavior.
- [ ] No Prisma schema model added accidentally for these tables.
- [ ] No assumption that `prisma generate`/Prisma Client covers these tables.
- [ ] Forward-only migration path documented; no historical migration rewrite.

## Limitations / risks

- **No Prisma Client type safety for these tables.** Compile-time model typing, relation generation, and Prisma migrations are not provided by Prisma schema models for this scope.
- **Drift risk is higher.** SQL migration, raw SQL service, validation, types, and routes can diverge unless reviewed together.
- **Runtime DDL duplication risk (unresolved).** `systemSettingsService.ensureTable()` creates `SystemSettings` if missing; this overlaps with migration DDL and should be treated carefully during schema evolution. This runtime DDL duplication remains an unresolved risk and must not be removed or modified as part of this documentation decision.
- **Manual migration discipline required.** Forward-only SQL changes need careful review, ordering, and environment-state verification.
- **Testing coverage not assessed in this review.** Raw SQL paths may require targeted integration/contract tests in approved environments; source-only review cannot prove runtime behavior.

## Non-goals

- This decision does not convert existing Prisma-managed tables to raw SQL.
- This decision does not authorize DB migration execution, schema edits, or code refactors.
- This decision does not imply Neon/staging/production migration state. Neon/staging/production migration application state is unknown and cannot be established through source inspection.

## Source references

| Statement | Source reference |
|---|---|
| Owner-approved Option A: no Prisma models for these 5 tables | Owner-approved decision (2026-11-25) |
| `PurchaseReturn`, `PurchaseReturnItem`, `SalesReturn`, `SalesReturnItem` created by P0 migration | `prisma/migrations/20261121_p0_purchase_sales_returns.sql` (tables/indexes/checks/FKs) |
| `SystemSettings` created by system settings migration | `prisma/migrations/20261121_p0_system_settings.sql` (table/index) |
| No Prisma models for these tables in schema | `prisma/schema.prisma` (no `model PurchaseReturn`, `PurchaseReturnItem`, `SalesReturn`, `SalesReturnItem`, or `SystemSettings`) |
| Purchase return service owns raw SQL DB ops | `services/database.service.ts` (`export const purchaseReturnService`) |
| Sales return service owns raw SQL DB ops | `services/database.service.ts` (`export const salesReturnService`) |
| System settings service owns raw SQL DB ops | `services/database.service.ts` (`export const systemSettingsService`, including `ensureTable()`) |
| SystemSettings runtime DDL duplication risk | `services/database.service.ts` (`systemSettingsService.ensureTable()`); `prisma/migrations/20261121_p0_system_settings.sql` |
| API routes exist for these domains | `app/api/purchase-return/route.ts`, `app/api/purchase-return/[id]/route.ts`, `app/api/sales-return/route.ts`, `app/api/sales-return/[id]/route.ts`, `app/api/system-settings/route.ts` |
| Validation/type contracts exist | `lib/validations.ts` (PurchaseReturn/SalesReturn/SystemSettings form/update/search schemas); `lib/types.ts` (related domain types) |
| Forward-only migration caution | Established historical migration precedent: `prisma/migrations/20240101_initial.sql` exists in HEAD history; historical migration rewrites are risky for shared/applied environments |
