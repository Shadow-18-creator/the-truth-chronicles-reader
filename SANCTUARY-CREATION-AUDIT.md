# Sanctuary Creation Workflow — Deep End-to-End Audit

**Repository:** `truth-chronicles-reader-multiverse`  
**Audit Date:** 2027-01-01  
**Baseline Commit:** `d42337e` (with prior uncommitted working-tree fixes in `src/lib/room-setup.functions.ts` and `src/routes/create-sanctuary.tsx`, clearly separated from `HEAD` below)  
**Scope:** Read-only end-to-end audit of Sanctuary Creation, Slug Handling, Database Infrastructure, Ownership/Security, Provisioning, Publication, and Automated Tests.

---

## A. Architecture Map

```mermaid
flowchart TD
    A["/create-sanctuary (Author Form)<br/>src/routes/create-sanctuary.tsx"] -->|createRoomForAuthor POST| B["requireSupabaseAuth<br/>src/integrations/supabase/auth-middleware.ts"]
    SA["/super-admin (Admin Modal)<br/>src/routes/super-admin.tsx"] -->|superAdminCreateSanctuary POST| B
    B -->|Bearer token → supabase.auth.getUser| C["Zod Validation<br/>createRoomSchema / superAdminCreateSchema<br/>src/lib/room-setup.functions.ts"]
    C -->|slug regex: /^[a-z0-9]+(?:-[a-z0-9]+)*$/| D["Main Platform DB INSERT<br/>public.rooms (status='draft' or 'published')"]
    D -->|Navigate to settings| E["/sanctuary/$roomSlug/settings<br/>src/routes/sanctuary.$roomSlug.settings.tsx"]
    E -->|saveRoomIntegration POST| F["Probe Author Supabase<br/>chapters.select('id').limit(1)"]
    F -->|AES-256-GCM encrypt| G["public.room_integrations UPSERT<br/>(service_role only)"]
    G -->|UPDATE rooms SET status='published'| H["Published Sanctuary<br/>/sanctuary/$roomSlug"]
    SA -->|Navigate to Vault| V["/admin/vault → provisionSanctuaryVault"]
    V -->|4-stage agent| P["provisionSanctuaryFromVault<br/>src/lib/room-provisioning.server.ts"]
    P -->|Stage 1: probe chapters| P1["Stage 2: upsert room_integrations"]
    P1 --> P2["Stage 3: watcher_config + chat_rooms"]
    P2 --> P3["Stage 4: migratePlatformDataToAuthorDb + status='published'"]
```

### Actual State-Transition Comparison

| Proposed Lifecycle Stage | Implemented? | Actual State / Mechanism |
| --- | --- | --- |
| `FORM_SUBMITTED` | Yes | React form submit in `src/routes/create-sanctuary.tsx` and `src/routes/super-admin.tsx` |
| `VALIDATED` | Partial | Zod v4 validation in server fn (`createRoomSchema`); **no** matching frontend regex validation in `HEAD` |
| `DRAFT_CREATED` | Yes (Author path) / **Skipped** (Super Admin path) | Author inserts `status = 'draft'`; Super Admin directly inserts `status = 'published'` (`src/routes/super-admin.tsx:110`) |
| `ROOM_DATABASE_CONNECTED` | No explicit DB state | Represented implicitly by row existence in `public.room_integrations` (not a `rooms.status` value) |
| `READY_FOR_PUBLICATION` | No | Missing intermediate state |
| `PUBLISHED` | Yes | `rooms.status = 'published'` (only enum values in DB are `'published'`, `'draft'`, `'archived'`) |

---

## B. Implementation Inventory

### Frontend Routes & Components
- `src/routes/create-sanctuary.tsx` — Author draft creation form (`ProtectedRoute` wrapped).
- `src/routes/super-admin.tsx` — Super Admin sanctuary creation dialog (`superAdminCreateSanctuary`) and owner assignment (`assignSanctuaryOwner`).
- `src/routes/sanctuary.$roomSlug.tsx` — Sanctuary layout wrapper; fetches room via `fetchRoomBySlug` and theme via `getSanctuaryTheme`.
- `src/routes/sanctuary.$roomSlug.settings.tsx` — Host Keys / Author Supabase connection form and Sanctuary Theme picker.

### Server Functions & Core Modules
- `src/integrations/supabase/auth-middleware.ts` — `requireSupabaseAuth` verifies `Authorization: Bearer <token>` via `supabase.auth.getUser(token)` and attaches a user-scoped RLS client (`context.supabase`).
- `src/lib/room-setup.functions.ts`:
  - `createRoomForAuthor` (lines 47–81) — Inserts private draft into `public.rooms` using user-scoped `context.supabase`.
  - `superAdminCreateSanctuary` (lines 104–148) — Admin-only insert into `public.rooms` + best-effort `chat_rooms` upsert.
  - `assignSanctuaryOwner` (lines 150–174) — Admin-only `author_id` reassignment.
  - `claimPrimarySanctuary` (lines 176–216) — Upserts `the-boy-who-saw-the-truth` under the calling admin.
  - `getSanctuaryTheme` / `updateSanctuaryTheme` (lines 334–551) — Theme read/write with `watcher_sources` fallback when `rooms` or `theme_id` is absent.
- `src/lib/room-access.server.ts` — `hasAdminRole`, `assertAdminOrSuperAdmin`, `canManageSanctuary`, `getAdminOrUserClient`.
- `src/lib/room-integration.functions.ts` — `getRoomIntegrationStatus`, `saveRoomIntegration`, `clearRoomIntegration`.
- `src/lib/room-integrations.server.ts` — AES-256-GCM encryption/decryption (`ROOM_CREDENTIALS_MASTER_KEY`), 60s in-memory caches, `getRoomDatabase`, `createRoomSupabaseClient`.
- `src/lib/room-vault.functions.ts` — `getVaultOverview`, `provisionSanctuaryVault`, `triggerSanctuarySync`, `rotateVaultMasterKeys`.
- `src/lib/room-provisioning.server.ts` — 4-stage `provisionSanctuaryFromVault` agent.
- `src/lib/rooms.ts` — Client-side `fetchRooms` and `fetchRoomBySlug` with fallback for missing `rooms` / `theme_id` on `the-boy-who-saw-the-truth`.
- `src/lib/room-database.types.ts` — Hand-maintained TypeScript overlay adding `rooms`, `room_integrations`, `sanctuary_provisioning_runs`, and `chapters.room_id` onto generated Supabase types.

### Database Tables, Migrations & Policies
- `supabase/migrations/20261118000000_multi_room_super_platform.sql` — Creates `public.rooms`, adds `room_id` to `chapters` / `watcher_config` / `watcher_chunks`, adds `is_super_admin()` & `has_room_role()`, enables RLS (`SELECT`, `ALL` for super admin, `UPDATE` for authors). **Does NOT grant `INSERT` on `rooms` to authors.**
- `supabase/migrations/20261206000000_room_integration_vault.sql` — Creates `public.room_integrations` (`service_role` only) and adds `"Authors create draft rooms"` `INSERT` policy + `GRANT INSERT ON public.rooms TO authenticated`.
- `supabase/migrations/20261219000000_vault_provisioning_and_sync.sql` — Adds `chapters.source_chapter_id`, `character_personas.room_id`, and `public.sanctuary_provisioning_runs` audit log.
- `supabase/upgrade-sanctuary-platform.sql` — Idempotent consolidated migration including `sanctuary_themes`, `rooms.theme_id`, `rooms` RLS policies, and default seed rooms.
- `supabase/room-template.sql` — Minimal `public.chapters` template for Author-owned Supabase databases (`service_role` only).

---

## C. Root-Cause Analysis

### 1. The Exact `invalid_format` / `regex` Error on `The-Pendant-by-Lost-Child`
- **Where it happens:** `createRoomSchema` in `src/lib/room-setup.functions.ts:22-27`:
  ```ts
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  ```
- **Why it happens (code evidence from `git show HEAD:src/routes/create-sanctuary.tsx:35-41`):**
  ```ts
  const roomSlug =
    slug.trim() ||
    title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  ```
  When the user typed `The-Pendant-by-Lost-Child` into the slug input, `slug.trim()` was truthy — so the `.toLowerCase().replace(...)` chain was **completely skipped**. The uppercase string `"The-Pendant-by-Lost-Child"` was sent verbatim to the server.
- **When it fails:** **Before any database insert.** Zod v4 rejects uppercase letters against `/^[a-z0-9]+(?:-[a-z0-9]+)*$/` and throws `code: "invalid_format", format: "regex", path: ["slug"], message: "Invalid input"`.
- **Same bug still present in Super Admin:** `src/routes/super-admin.tsx:92-97` has the **exact same bug** — `slug.trim() || title.toLowerCase()...` skips normalization for manually entered slugs.
- **Current working tree status:** A prior edit (uncommitted) in `src/routes/create-sanctuary.tsx:21-49` now applies `normalizeSlug(slug || title)` unconditionally and displays a live preview. It has **not** yet been committed/pushed to the live Lovable deployment.

### 2. Separate Database Error Masking Problem
- In `HEAD:src/lib/room-setup.functions.ts:66-69`, `createRoomForAuthor` **hardcodes** `"Could not create sanctuary. That slug may already be in use."` for **every** Supabase error (missing `rooms` table, missing `INSERT` RLS policy, permission error, etc.), masking real DB failures as slug collisions.
- In the working tree (uncommitted), `src/lib/room-setup.functions.ts:66-78` now distinguishes `error.code === "23505"` (unique violation) from missing `public.rooms` errors and surfaces the raw Supabase message otherwise.
- When the user subsequently submitted a valid lowercase slug (`the-pendant-by-lost-child`) on the **live Lovable Cloud site** (`the-truth-chronicles-reader.lovable.app`), it still failed with `"Could not create sanctuary. That slug may already be in use."` — proving a **separate database/RLS problem exists on the live Lovable Cloud backend** (consistent with prior screenshots reporting `public.rooms` missing on that instance).

### 3. Infrastructure Distinction (A–D)
| Layer | Status | Evidence |
| --- | --- | --- |
| **A. Main platform database** | Present (2 separate projects exist) | Local `.env` / `supabase/config.toml` points to `spkcqhmnaiylzcarffms` (`rooms` & `sanctuary_themes` verified live); Lovable Cloud live site runs on an older schema (`ucqlyleprcdctnlggihc`, reflected in `src/integrations/supabase/types.ts` which lacks `rooms`, `room_integrations`, `sanctuary_provisioning_runs`). |
| **B. Sanctuary metadata storage** | Implemented in migrations, **unverified/missing on Lovable Cloud** | `public.rooms` created by `20261118000000`; `INSERT` policy + grant only added later in `20261206000000`. |
| **C. Sanctuary-specific room/content storage** | Partially implemented | BYO Author Supabase database probed via `chapters.select("id").limit(1)`. Only `chapters` is defined in `supabase/room-template.sql` — `watcher_config` (used in `provisionSanctuaryFromVault` Stage 3) is **not** in `room-template.sql`. |
| **D. Runtime database connections** | Implemented with 60s caching | `getRoomDatabase` in `src/lib/room-integrations.server.ts:156-185` decrypts per-room credentials from `room_integrations` using `ROOM_CREDENTIALS_MASTER_KEY` and caches clients for 60s. |

---

## D. Findings Classification

### Critical
1. **Self-Publish & Feature Escalation via RLS (`20261118000000_multi_room_super_platform.sql:132-137`)** — `"Authors can update own rooms"` allows any author to `UPDATE` any column on their own row where `author_id = auth.uid()`. An authenticated author can directly call `supabase.from('rooms').update({ status: 'published', is_featured: true })` from the browser, bypassing database connection, AI key validation, and publication checks.
2. **Hardcoded Error Masking Hiding Live DB Failures (`HEAD:src/lib/room-setup.functions.ts:66-69`)** — Masks missing `rooms` table, missing `INSERT` RLS policy, and network/permission errors as `"That slug may already be in use."` (fixed in working tree, not yet deployed).
3. **Unprovisioned Live Schema on Lovable Cloud** — `src/integrations/supabase/types.ts` and live error behavior confirm the live Lovable Cloud DB lacks the upgraded multi-room schema / `INSERT` grant required for `createRoomForAuthor`.

### High
4. **Slug Normalization Skipped on Manual Input** — Confirmed in `HEAD:src/routes/create-sanctuary.tsx:35-41` (fixed in working tree) and **still broken** in `src/routes/super-admin.tsx:92-97`. Directly causes the reported `invalid_format` regex error on `The-Pendant-by-Lost-Child`.
5. **Super Admin Create Bypasses Provisioning (`src/routes/super-admin.tsx:110`, `src/lib/room-setup.functions.ts:115`)** — Inserts `status: "published"` immediately before any room database or vault integration exists. Visitors see an unprovisioned sanctuary that throws `"This sanctuary has not connected its database yet."`
6. **Non-Atomic 4-Stage Provisioning with No Rollback (`src/lib/room-provisioning.server.ts:50-200`)** — If Stage 3 (`chat_rooms`/`watcher_config`) or Stage 4 (`migratePlatformDataToAuthorDb` / `rooms.update({ status: 'published' })`) fails, Stage 2's `room_integrations` write remains committed, leaving partially provisioned state with no automatic compensation/rollback.
7. **`saveRoomIntegration` & `clearRoomIntegration` Ownership Filter Bug (`src/lib/room-integration.functions.ts:194-199, 224-228`)** — Authorization checks `canManageSanctuary(...)` (which permits Super Admin on `the-boy-who-saw-the-truth`), but the subsequent `UPDATE public.rooms` filters `.eq("author_id", context.userId)`. If a Super Admin is not `author_id`, 0 rows update silently and the function still returns `{ connected: true }` / `{ connected: false }`.

### Medium
8. **`provisionSanctuaryFromVault` Missing URL/Key Safety Checks (`src/lib/room-vault.functions.ts:194-204`)** — Unlike `saveRoomIntegration` (which rejects `sb_secret_` in publishable key, rejects `sb_publishable_` in service key, and checks `.supabase.co`), `provisionSanctuaryVault` skips those validations before calling `createRoomSupabaseClient`.
9. **Missing `theme_id` in `RoomTable` Type (`src/lib/room-database.types.ts:4-54`)** — Causes `as unknown as` casts in `src/lib/rooms.ts` and `src/lib/room-setup.functions.ts`.
10. **No Idempotency Key on Sanctuary Creation** — Double-submit is only guarded client-side by React `saving` state; concurrent requests race against Postgres `UNIQUE(slug)`.
11. **`supabase/room-template.sql` Incomplete** — Only defines `public.chapters`, omitting `watcher_config` (probed in `provisionSanctuaryFromVault` Stage 3).

### Low
12. **Duplicated Slug Regex Across 4 Files** — `/^[a-z0-9]+(?:-[a-z0-9]+)*$/` is copy-pasted in `room-setup.functions.ts`, `room-integration.functions.ts`, and `room-vault.functions.ts` instead of shared from one helper.
13. **Frontend Validation Mismatch on `/create-sanctuary` & `/super-admin`** — No inline format hint or `pattern` attribute in `HEAD`.
14. **`createServerFn().inputValidator()` Deprecation Warnings** — Appears across room/chapter/chat server functions during Vite builds (non-blocking).

---

## E. Test Results

### Executed During This Audit
Command: `npx vitest run tests/room-access.test.ts tests/room-integrations.server.test.ts tests/sanctuary-isolation.test.ts tests/room-migration.test.ts tests/room-sync.test.ts tests/sanctuary-themes.test.ts tests/vault-crypto.test.ts tests/security-journeys.test.ts`

- **Result:** **8/8 test files passed — 41/41 tests passed** (`12.82s`).
  - `tests/room-access.test.ts`: 17 passed
  - `tests/room-integrations.server.test.ts`: 4 passed
  - `tests/sanctuary-isolation.test.ts`: 3 passed
  - `tests/room-migration.test.ts`: 2 passed
  - `tests/room-sync.test.ts`: 3 passed
  - `tests/sanctuary-themes.test.ts`: 4 passed
  - `tests/vault-crypto.test.ts`: 5 passed
  - `tests/security-journeys.test.ts`: 3 passed

### Coverage Gaps (NOT Yet Tested)
No automated tests currently exist for:
- `createRoomForAuthor` end-to-end validation (valid creation, uppercase/special-char slug rejection & normalization, duplicate `23505` collision, unauthenticated rejection, DB unavailable).
- `superAdminCreateSanctuary` slug normalization and draft-vs-published enforcement.
- `provisionSanctuaryFromVault` partial failure & rollback.
- Repeated/concurrent submission idempotency.
- Author RLS attempt to self-publish (`UPDATE rooms SET status = 'published'`) or set `is_featured = true`.
- Integration test against an isolated staging Supabase instance.

---

## F. Recommended Fixes (Prioritized, File-Level)

| Priority | File(s) | Recommended Change | Dependency |
| --- | --- | --- | --- |
| **P0** | Lovable Cloud Supabase DB | Apply `supabase/upgrade-sanctuary-platform.sql` (and `20261206000000_room_integration_vault.sql` if missing) so `public.rooms`, `room_integrations`, and `"Authors create draft rooms"` exist. | Must happen before live testing. |
| **P0** | `src/lib/room-setup.functions.ts` & `src/routes/create-sanctuary.tsx` | Commit, push, and republish the existing working-tree fixes (`normalizeSlug` + real DB error reporting). | None (already written in working tree). |
| **P0** | `supabase/migrations/<new>_harden_rooms_update_rls.sql` | Restrict `"Authors can update own rooms"` with a trigger or split policy so non-admins cannot mutate `status` (to `'published'`), `is_featured`, or `author_id` directly. | Requires DB migration deployment. |
| **P1** | `src/routes/super-admin.tsx` | Apply the same `normalizeSlug(slug || title)` helper and default `status` to `"draft"` until Vault provisioning succeeds. | Create shared `src/lib/slug.ts`. |
| **P1** | `src/lib/room-integration.functions.ts` | Remove `.eq("author_id", context.userId)` on `rooms.update(...)` after `canManageSanctuary` passes (lines 198 & 228) and check returned row count. | None. |
| **P1** | `src/lib/room-provisioning.server.ts` | Add compensating cleanup on failure (or only write `room_integrations` after `chat_rooms`/`watcher_config` succeed, and guard `status = 'published'` behind explicit success). | None. |
| **P2** | `src/lib/room-vault.functions.ts` | Reuse the URL/key sanity checks from `saveRoomIntegration` (`https://*.supabase.co`, `sb_secret_` vs `sb_publishable_`). | None. |
| **P2** | `src/lib/room-database.types.ts` & `supabase/room-template.sql` | Add `theme_id` to `RoomTable` and add optional `watcher_config` DDL to `room-template.sql`. | None. |
| **P3** | `tests/sanctuary-creation.test.ts` (new) | Add unit tests covering `normalizeSlug`, `createRoomSchema`, `23505` vs missing-table error branches, and `superAdminCreateSanctuary` validation. | After `src/lib/slug.ts` extraction. |

---

## G. Final Verdict

**Verdict: Partially Implemented**

The core architecture (authenticated `createRoomForAuthor` draft creation, AES-256-GCM encrypted `room_integrations` vault, 4-stage provisioning agent, and per-room `getRoomDatabase` routing) **exists and passes 41/41 existing unit tests**. However, a user **cannot reliably** create, own, configure, provision, and publish an independent sanctuary end-to-end today because:
1. Manual slugs with uppercase characters (`The-Pendant-by-Lost-Child`) are not normalized before Zod regex validation in `HEAD` (`create-sanctuary.tsx` and `super-admin.tsx`).
2. `createRoomForAuthor` masks all DB errors as duplicate slugs in `HEAD`, and the live Lovable Cloud database is still missing the upgraded `rooms` table / `INSERT` policy.
3. The `UPDATE` RLS policy allows self-publishing and `is_featured` escalation without provisioning.
4. Multi-stage provisioning lacks rollback/compensation and `superAdminCreateSanctuary` publishes rooms before any database is connected.
5. Zero automated tests currently cover the sanctuary creation workflow itself.
