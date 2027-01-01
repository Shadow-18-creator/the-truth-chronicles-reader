# Comprehensive Test Gap Analysis, Reliability Audit & Missing Test Execution

**Repository:** `truth-chronicles-reader-multiverse`  
**Audit Date:** `2027-01-01`  
**Verification Run:** Vitest **`50/50` test files (`250/250` tests, `3.02s`)** · `tsc --noEmit` (`0` errors) · Production build (`vite build` + Nitro `cloudflare-module`).  
**Scope:** Critical, evidence-based audit of test quality, missing coverage, security boundaries, k6 benchmarks, database integrity, frontend/E2E gaps, and failure recovery. No production data was modified.

---

## A. Executive Summary

- **Overall Testing Health:** **Strong unit/boundary layer, weak integration/E2E/CI layer.** All `50` Vitest suites (`250` tests) pass cleanly, including real crypto, rate-limit, SSRF, and hot-path benchmarks. However, **no browser E2E suite**, **no live/disposable Postgres integration suite**, and **no GitHub Actions CI/CD workflow** exist.
- **Most Important Discoveries:**
  1. **No CI/CD automation** (`.github/workflows/` absent) — regressions can be pushed straight to `main` without automated `vitest`, `tsc`, `eslint`, or `build` checks.
  2. **9 of 50 test files use `readFileSync` static source-string checks** instead of executing runtime code paths.
  3. **`POST /api/sanctuary/sync` lacks rate limiting, body-size limits, and webhook timestamp/replay protection.**
  4. **`GET`/`POST /api/keeper/progress` lacks handler-level rate limiting** and `GET` skips Zod validation on `roomSlug`.
  5. **Production Cloudflare Worker soak test is blocked on Windows ARM64** (`workerd.exe` x64 emulation hangs on HTTP requests); existing k6 numbers (`31,340` requests) are **local Vite dev SSR only**, not production runtime evidence.
- **Production-Readiness Assessment:** **Conditionally ready for controlled/beta usage**, **not yet hardened for high-stakes public multi-tenant launch** until CI, live DB integration tests, `sanctuary.sync` rate limiting/body cap, and a native Linux production Worker soak test are completed.

---

## B. Test Inventory

- **Framework:** Vitest `5.1.2` (`vitest.config.ts`) + Grafana k6 `v2.4.0` (`tests/load/*.js`).
- **Automated Unit / Boundary / Static Suites:** **50 files (`tests/*.test.ts`), 250 tests** — **250 passed, 0 failed, 0 skipped.**
- **Load Scripts (`tests/load/`):** `crashtest.js`, `spiketest.js`, `soaktest.js` (documented in `tests/load/README.md`).
- **Browser E2E Tests (Playwright/Cypress):** **Not present (0 files).**
- **Live Postgres/Supabase Integration Tests:** **Not present (0 files) — BLOCKED locally without a disposable staging database.**
- **CI/CD Workflows (`.github/workflows/`):** **Not present (0 files).**
- **API Endpoints Inventoried (9):**
  - `src/routes/api/auth/firebase-exchange.ts`
  - `src/routes/api/keeper.chat.ts`
  - `src/routes/api/keeper.progress.ts`
  - `src/routes/api/keeper.tts.ts`
  - `src/routes/api/profile/avatar.ts`
  - `src/routes/api/public/translate.ts`
  - `src/routes/api/sanctuary.sync.ts`
  - `src/routes/api/watcher.chat.ts`
  - `src/routes/api/watcher.tts.ts`

### Static-String (`readFileSync`) Test Quality Note
The following 9 files rely partially or wholly on `readFileSync` source-text matching (fast regression guards, **not** runtime proof):
- `tests/architecture-optimizations.test.ts`
- `tests/owner-invite-crypto.test.ts` *(mixed: 4 behavioral crypto tests + 1 SQL file check)*
- `tests/responsive-layout.test.ts`
- `tests/sanctuary-creation.test.ts` *(mixed: 3 behavioral slug/Zod tests + 4 source checks)*
- `tests/sanctuary-isolation.test.ts`
- `tests/sanctuary-themes.test.ts`
- `tests/secret-exposure-security.test.ts` *(repo-wide static security scanner — intentionally static)*
- `tests/selected-security-policies.test.ts`
- `tests/ui-and-auth-regressions.test.ts` *(mixed: 2 behavioral password tests + 4 source checks)*

---

## C. Test Coverage Matrix

| Feature / Module | Existing Coverage | Missing Tests | Result | Risk |
| --- | --- | --- | --- | --- |
| Auth & Firebase Exchange | Unit (`firebase-auth.test.ts`, `api-auth-constraints.test.ts`) | Live token expiry, mid-session revocation, E2E sign-in/reset | Tested & Passed (Unit) | Medium |
| Password Policy | Behavioral (`password-policy.ts`, `audit-gap-behaviors.test.ts`) | Live Supabase Auth server policy alignment check | Tested & Passed (Unit) | Low |
| Sanctuary Creation & Slugs | Behavioral slug/Zod + static guards (`sanctuary-creation.test.ts`, `audit-gap-behaviors.test.ts`) | Live DB `23505` collision, concurrent duplicate submit, E2E flow | Tested & Passed (Unit) | High |
| Encrypted Owner Invites | Behavioral GCM/SHA-256/key-versioning (`owner-invite-crypto.test.ts`, `audit-gap-behaviors.test.ts`) | Live DB atomic claim race, expired/revoked invite HTTP flow | Tested & Passed (Unit) | Medium |
| Vault Crypto (`room_integrations`) | Behavioral GCM, rotation, tamper (`vault-crypto.test.ts`, `room-integrations.server.test.ts`) | Live DB Vault write + failure rollback integration | Tested & Passed (Unit) | Low |
| Provisioning Agent (`provisionSanctuaryFromVault`) | Source check only for `wroteNewIntegration` | Mocked/live Stage 3 & Stage 4 failure rollback behavioral test | Partially Tested | High |
| Rate Limiting | Behavioral + load (`rate-limit.test.ts`, `rate-limit-load.test.ts`, `high-scale-load.test.ts`) | Live Postgres atomic `increment_rate_limit` concurrency | Tested & Passed (Unit) | Medium |
| `/api/sanctuary/sync` Webhook | HMAC signature helper unit (`room-sync.test.ts`) | Rate limiting, body-size cap, replay timestamp, live webhook POST | Partially Tested | High |
| `/api/keeper/progress` | Auth/store unit (`keeper-progress.test.ts`, `keeper-progress-auth.test.ts`) | Handler-level rate limiting, invalid `GET ?roomSlug=` test | Partially Tested | Medium |
| The Keeper & Watcher AI | Unit, evals, adversarial, SSRF (`keeper*.test.ts`, `watcher*.test.ts`, `ai-evals.test.ts`) | Live LLM provider timeout/429 circuit-breaker E2E | Tested & Passed (Unit) | Medium |
| Character Personas & Avatars | Unit + public projection stripping (`character-personas.test.ts`) | Live upload MIME sniffing & storage policy test | Tested & Passed (Unit) | Low |
| Translation API (22 langs) | Unit + catalog + security (`translate-api.test.ts`, `translation-*.test.ts`) | Live AI Gateway fallback & RTL browser rendering E2E | Tested & Passed (Unit) | Low |
| MCP Server (`/mcp`) | Unit + env resolution (`mcp-server.test.ts`) | Live external MCP client end-to-end tool invocation | Tested & Passed (Unit) | Medium |
| RLS Policies & DB Triggers | Static SQL checks (`sanctuary-isolation.test.ts`, `selected-security-policies.test.ts`) | Live Postgres test verifying `rooms_prevent_privilege_escalation` & `sanctuary_owner_invites` | Static Only (Not Tested Live) | Critical |
| Frontend Routing & UX | Static layout checks (`responsive-layout.test.ts`, `ui-and-auth-regressions.test.ts`) | Playwright E2E desktop + mobile viewport, console errors, auth redirects | Not Tested | High |
| Production Worker Load / Soak | Local Vite dev SSR 4-test report (`K6-FOUR-TEST-REPORT.md`) | Compiled `workerd` Linux/staging 5–10m soak test | **BLOCKED (Windows ARM64)** | High |

---

## D. Confirmed Bugs and Problems

| ID | Severity | Location | Issue & Evidence | Status |
| --- | --- | --- | --- | --- |
| **AUD-01** | **High** | `src/routes/api/sanctuary.sync.ts:15-80` | No rate limit, no max body size before `await request.text()`, and no timestamp/replay window on HMAC webhook signatures. | Confirmed (code inspection) |
| **AUD-02** | **High** | `.github/workflows/` (missing) | Zero CI/CD pipeline enforcing `npm test`, `tsc --noEmit`, `eslint`, or `npm run build` on push/PR. | Confirmed |
| **AUD-03** | **High** | `package.json` (`preview` script) + Windows ARM64 | `wrangler dev` hangs on HTTP requests under x64 emulation of `workerd.exe` on Windows ARM64 (even `/cdn-cgi/local/explorer/api/local/workers` timed out with `0 bytes` and left `CloseWait` sockets). | Confirmed |
| **AUD-04** | **Medium** | `src/routes/api/keeper.progress.ts:25-48` | Duplicates slug regex instead of importing `SANCTUARY_SLUG_REGEX` from `src/lib/slug.ts`; `GET` does not validate `roomSlug` format before querying Supabase; handler has no rate limit check. | Confirmed |
| **AUD-05** | **Medium** | `tests/` (9 files) | Static `readFileSync` assertions guard source text presence rather than exercising live runtime behavior. | Confirmed |
| **AUD-06** | **Medium** | `src/lib/room-setup.functions.ts` | Duplicate `createRoomForAuthor` submissions rely on client `saving` flag + DB `UNIQUE(slug)` — no server idempotency key. | Confirmed |
| **AUD-07** | **Low** | Build output (`vite build`) | `createServerFn().inputValidator()` deprecation warnings across room, chapter, chat, and character server functions. | Confirmed |
| **AUD-08** | **Informational** | `src/routes/admin.vault.tsx:116-118, 386` | Client-side `.env` paste helper contains literal label strings (`SUPABASE_SERVICE_ROLE_KEY`, `ELEVENLABS_API_KEY`). No secret values are exposed. | Confirmed |

---

## E. Security Findings

### Confirmed Weaknesses
- **Medium — Unbounded Webhook Body & Missing Rate Limit (`src/routes/api/sanctuary.sync.ts`):** `POST /api/sanctuary/sync` calls `await request.text()` without a byte limit or rate limit, and omits a signed timestamp header to prevent replay attacks (mitigated partially because the action only invalidates cache, not mutating canon content).
- **Medium — Missing Rate Limit & `roomSlug` Validation on `GET /api/keeper/progress` (`src/routes/api/keeper.progress.ts:44-85`):** Allows repeated unvalidated `roomSlug` DB lookups per request.
- **Low — No Automated RLS Execution Tests:** `rooms_prevent_privilege_escalation`, `room_integrations`, and `sanctuary_owner_invites` are verified via SQL text checks, not live Postgres role-switching (`SET ROLE authenticated`) tests.

### Verified Strong Controls (Tested & Passed)
- **Zero tracked secrets or `.env` files**, zero hardcoded API/private keys in `src/` or `supabase/`, zero `VITE_` server-secret exposures, and zero runtime `.server` imports in client UI (`tests/secret-exposure-security.test.ts`).
- **AES-256-GCM Vault & Invite Encryption** with random 12-byte nonces, versioned key rotation (`V1`/`V2`), tamper rejection, and fail-closed missing-key errors (`tests/vault-crypto.test.ts`, `tests/owner-invite-crypto.test.ts`, `tests/audit-gap-behaviors.test.ts`).
- **SHA-256 hashed one-time claim tokens**, verified email requirement, constant-time email matching (`timingSafeEqualString`), and atomic claim guard (`src/lib/room-setup.functions.ts`).

---

## F. Performance and k6 Findings

### Existing Local Benchmark (`docs/K6-FOUR-TEST-REPORT.md` — **Vite dev SSR**, NOT Production Worker)
- **Environment:** Local Windows ARM64, single-process Vite dev SSR (`http://127.0.0.1:3002`), k6 `v2.4.0`.
- **Total:** `31,340` requests, `100.00%` checks passed, `0` HTTP `5xx` errors.

| Test | Load Profile | Reqs | Throughput | p(50) | p(95) | Max | Failed % | Dev SSR RAM |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Capacity | `5s→50`, hold `25s` @ `50` VUs | 5,105 | 164.4 req/s | 36.74ms | 394.71ms | 905.01ms | 0.00% | 417.4 → 633.3 MB |
| Stress | `25→100→200→300` VUs (`40s`) | 10,890 | 251.7 req/s | 122.29ms | 984.79ms | 1.56s | 0.00% | 633.3 → 1,361.8 MB |
| Spike | `0→250` in `5s`, hold `15s`, drop `5s` | 7,620 | 295.9 req/s | 523.14ms | 717.51ms | 955.93ms | 0.00% | 1,361.8 → 1,871.1 MB |
| Soak | `5s→40`, hold `60s` @ `40` VUs | 7,725 | 116.7 req/s | 96.48ms | 388.13ms | 865.61ms | 0.00% | 1,871.1 → 2,284.9 MB |

### Limitations & Unverified Production Metrics
- **Production Worker Soak (`tests/load/soaktest.js`):** **BLOCKED** locally on Windows ARM64 due to `workerd.exe` x64 emulation hanging on HTTP requests. Must be run on WSL2/Linux (`@cloudflare/workerd-linux-arm64` / `linux-64`), Docker, or against a staging Cloudflare Worker URL.
- **Confirmed Breaking Point:** **Not yet established** — `300` VUs on Vite dev SSR stayed at `0.00%` error rate and `984.79ms` p(95) (below the `2s` threshold).
- **In-Process Micro-Benchmarks (`tests/high-scale-load.test.ts`):** `160,000` rate-limit checks in `161.7ms`, `50,000` cached stream reads in `27.6ms`, `50,000` heavy AI/lore tasks in `434.7ms`.

---

## G. Database and Integration Findings

- **Tested & Passed:** Client type overlay includes `theme_id` and `sanctuary_owner_invites`; migrations are additive and idempotent; `rooms_prevent_privilege_escalation` allows `session_user IN ('postgres', 'supabase_admin')`, `service_role`, and Super Admins while blocking non-admins from changing `status`, `is_featured`, or `author_id`.
- **Not Tested Live:** Actual Postgres execution of foreign keys, unique constraints, RLS `SET ROLE authenticated` denials, and concurrent claim/create races against a disposable database.
- **Schema Split Risk:** Two Supabase project refs exist in history (`spkcqhmnaiylzcarffms` in local `.env` / `supabase/config.toml` vs Lovable Cloud DB); manual migrations must be kept in sync across both until consolidated.

---

## H. Frontend and E2E Findings

- **Not Tested (Missing E2E Runner):** Automated Playwright checks for sign-in, sanctuary creation, theme switching, Explore → Sanctuary navigation, cover/banner rendering, Astral/Swift mode switching, and mobile viewport console cleanliness.
- **Verified Manually / Fixed Earlier:**
  - `Explore` **"Enter Sanctuary"** link fixed (`/?room=` → `/sanctuary/$roomSlug`).
  - Homepage hero & card `banner_url` stacking context fixed (`isolate` + `z-0`/`z-10`).
  - Chapter summary hidden on both reader pages while preserved in drafting & Keeper.
  - Individual sanctuary links removed from `SiteHeader`.

---

## I. Missing Tests Added in This Audit

- **`tests/audit-gap-behaviors.test.ts` (8 behavioral tests — zero `readFileSync`):**
  - Slug normalization on Unicode, emoji-only, control characters, repeated separators, and length boundaries (`0, 1, 2, 80, 81`).
  - Password policy exact boundaries (`""`, `5`, `6`, `128`, Unicode/emoji).
  - AES-256-GCM versioned key rotation (`V1` vs `V2`), cross-version decryption rejection, and fail-closed missing-version error (`V99`).
  - `maskEmail`, `hashClaimToken`, and multi-byte `timingSafeEqualString` edge cases.
  - `getRoomMemoryCacheStats` and repeated invalidation safety.
  - `analyzeSupabasePoolerUrl` pooled (`6543`) vs direct (`5432`) vs invalid URLs.

---

## J. Execution Results

| Test Suite | Passed | Failed | Skipped | Blocked |
| --- | ---: | ---: | ---: | ---: |
| Vitest (`50` test files incl. `tests/audit-gap-behaviors.test.ts`) | **250** | 0 | 0 | 0 |
| TypeScript (`npx tsc --noEmit`) | **Pass** | 0 | 0 | 0 |
| Production build (`npm run build`) | **Pass** | 0 | 0 | 0 |
| k6 Vite dev SSR (`docs/K6-FOUR-TEST-REPORT.md`, prior run) | 31,340 reqs | 0 | 0 | 0 |
| k6 Production Worker Soak (`workerd` on Windows ARM64) | 0 | 0 | 0 | **1 (Blocked)** |
| Live Postgres RLS & Integration Suite | 0 | 0 | 0 | **1 (No test DB)** |
| Playwright Browser E2E Suite | 0 | 0 | 0 | **1 (Not installed)** |

---

## K. Prioritized Remediation Roadmap

- **P0 (Critical):** Add a GitHub Actions CI workflow (`.github/workflows/ci.yml`) running `npm test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` on every push/PR; add live Postgres RLS tests against a disposable staging DB.
- **P1 (High):** Add rate limiting, max body-size cap, and HMAC timestamp/replay window to `POST /api/sanctuary/sync`; add rate limiting + Zod `roomSlug` validation to `GET/POST /api/keeper/progress`; run `tests/load/soaktest.js` on native Linux/Docker or a staging Cloudflare Worker.
- **P2 (Medium):** Add Playwright E2E smoke tests covering auth, create sanctuary, claim invite, Explore → Sanctuary, and chapter reading on desktop & mobile viewports; convert remaining `readFileSync` tests into behavioral runtime tests; add server idempotency key to `createRoomForAuthor`.
- **P3 (Low):** Replace deprecated `createServerFn().inputValidator()` with `.validator()`; reuse `SANCTUARY_SLUG_REGEX` in `keeper.progress.ts`; reconcile local `spkcqhmnaiylzcarffms` vs Lovable Cloud migration tracking.

---

## L. Final Assessment

- **Functional correctness:** Strong at unit/helper level; partially verified end-to-end (manual live fixes confirmed).
- **Security:** Strong encryption, secret hygiene, and authorization primitives; two API hardening gaps (`sanctuary.sync`, `keeper.progress`).
- **Performance:** Healthy local dev-SSR baseline (`31,340` reqs, `0%` errors) and fast in-process hot paths; **unverified** on production Worker runtime.
- **Reliability:** Good fail-closed crypto and provisioning rollback; lacks automated failure-injection integration tests.
- **Database integrity:** Well-designed additive migrations and privilege trigger; **unverified** against a live isolated Postgres test harness.
- **Integration coverage:** **Partial** (no live DB or webhook HTTP integration tests).
- **Test completeness:** **50/50 Vitest suites pass**, but lacks CI, E2E, and production Worker soak execution.
- **Production readiness:** **Conditionally ready for beta**; complete P0/P1 items before high-scale public launch.

---

## Top 10 Most Important Remaining Problems (Ranked by Severity)

1. **[P0 — Dev]** No CI/CD pipeline (`.github/workflows/`) gating pushes/PRs.
2. **[P0 — Dev]** No live Postgres/Supabase integration test suite verifying RLS policies and trigger denials.
3. **[P1 — Dev]** Production Cloudflare Worker soak test blocked on Windows ARM64 (`workerd.exe` emulation hang); requires WSL2/Linux/Docker or staging URL.
4. **[P1 — Dev]** `POST /api/sanctuary/sync` lacks rate limiting, body-size cap, and HMAC replay timestamp.
5. **[P1 — Dev]** Two Supabase project references (`spkcqhmnaiylzcarffms` vs Lovable Cloud DB) require keeping migrations synchronized manually.
6. **[P1 — Dev]** No Playwright browser E2E suite testing desktop + mobile user journeys end-to-end.
7. **[P2 — Dev]** `GET`/`POST /api/keeper/progress` lacks handler-level rate limiting and `GET` skips Zod `roomSlug` validation.
8. **[P2 — Dev]** 9 test files rely on static `readFileSync` source-string checks rather than runtime behavioral tests.
9. **[P2 — Dev]** `createRoomForAuthor` lacks a server-side idempotency key for concurrent double-submit races.
10. **[P3 — Dev]** `createServerFn().inputValidator()` deprecation warnings across server functions.
