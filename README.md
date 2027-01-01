# The Truth Chronicles — Reader Multiverse

An interactive serialized fiction platform, multi-sanctuary author host, and AI-assisted studio built with **TanStack Start**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **Nitro (`cloudflare-module`)**, and **Supabase**.

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [API Endpoints](#api-endpoints)
- [Environment Variables](#environment-variables)
- [Available Scripts](#available-scripts)
- [Testing & Verification](#testing--verification)
- [Performance & Load Reports](#performance--load-reports)
- [Architecture & Security Principles](#architecture--security-principles)
- [Audit Reports & Documentation](#audit-reports--documentation)
- [License & Rights](#license--rights)

---

## Overview

**The Truth Chronicles** powers both the primary story (_The Boy Who Saw The Truth_) and independent author sanctuaries. Readers can read chapters in 117 languages, bookmark individual passages, leave real-time whispers (comments), join community chat halls, explore interactive Lore Graphs, and converse with **The Keeper** — a spoiler-safe story companion anchored to server-verified reading progress. Authors and Super Admins manage sanctuaries, encrypted API Vaults, **The Scriptorium**, and **The Watcher** (an authenticated AI writing studio with hybrid RAG lore retrieval and isolated public-web research).

---

## Key Features

### Reader Experience
- **Immersive Chapter Reader (`/chapters/$slug`, `/sanctuary/$roomSlug/chapters/$chapterSlug`)**: 5-star chapter ratings, instant reaction pills with live counts, chapter & hover paragraph bookmarks, copy-quote attribution, live Realtime Whispers, top scroll progress bar, reading time/word count, keyboard navigation (`←` / `→`), Continue Reading resume, daily reading streak, and `Aa` reading preferences. Chapter summaries remain strictly author/Keeper data and are hidden from readers on chapter reading pages.
- **Multilingual Translations (`/api/public/translate`)**: Searchable 117-language catalog (`src/lib/translation-catalog.ts`, `src/components/TranslationLanguagePicker.tsx`) with English/native/code/group search and RTL support for 11 RTL languages (including Arabic, Urdu, Hebrew, Persian, Pashto, Sindhi, Kashmiri, Dhivehi, Uyghur, Yiddish, and Kurdish Sorani).
- **Dual UI Modes (Swift & Astral)**: Fast low-power Swift mode by default plus immersive gold/blue Astral mode, with **10 per-sanctuary Swift themes** and **10 matching sanctuary-only Astral WebGL shaders** (`src/lib/sanctuary-themes.ts`, `src/components/SanctuaryAstralAtmosphere.tsx`).
- **Interactive Lore Graph & Timeline (`/sanctuary/$roomSlug/lore`)**: Deterministic SVG radial graph & timeline with spoiler-safe chapter filtering (`src/lib/lore-graph.ts`).
- **Community Chat Halls (`/chat`, `/chat/$slug`)**: Partitioned Global Halls and per-sanctuary Author Rooms with message likes, pagination, and moderation.
- **Seeker Profiles & 2D Avatars (`/profile`, `/u/$username`)**: Custom bios, reading stats, and uploaded or AI-generated 2D seeker & character portraits (`src/components/CharacterAvatar.tsx`).
- **Responsive Design**: Mobile hamburger navigation in `SiteHeader.tsx` exposing all desktop routes, swipeable sanctuary sub-navigation, and touch-friendly controls.

### Multiverse Sanctuaries & Governance
- **Sanctuary Hub & Directory (`/`, `/explore`)**: Displays published sanctuaries with safe `http(s)://` **book cover (`cover_url`, 2:3 portrait)** and **faded banner backdrop (`banner_url`)** artwork rendered with `isolate`/`z-0`/`z-10` stacking context. **Enter Sanctuary** routes directly to `/sanctuary/$roomSlug`. Streamlined top header excludes individual sanctuary shortcuts.
- **Hardened Sanctuary Creation (`/create-sanctuary`, `/super-admin`)**: Shared `src/lib/slug.ts` (`normalizeSanctuarySlug`, `SANCTUARY_SLUG_REGEX`) ensures manual/uppercase slugs normalize before Zod validation. Distinct error reporting surfaces `23505` duplicate slugs, missing `public.rooms` tables, or raw DB errors. Super Admin creations default to `draft` until provisioned.
- **AES-256-GCM Encrypted Email Ownership Assignment (`/super-admin`, `/claim-sanctuary`)**: Super Admins assign ownership by Gmail/email. Existing verified accounts are assigned immediately; pending authors receive a 7-day, single-use claim token (stored only as a SHA-256 hash) bound to the **AES-256-GCM encrypted email** in `public.sanctuary_owner_invites` (`service_role` only). Claims verify `email_confirmed_at`, compare emails with `timingSafeEqualString`, and mark claimed atomically before updating `rooms.author_id`.
- **Encrypted Multi-Author Vault (`/admin/vault`, `/sanctuary/$roomSlug/settings`)**: Per-sanctuary Supabase URL, publishable key, service-role key, AI key, ElevenLabs key/voice ID, TinyFish key, and sync webhook secret are encrypted at rest with **AES-256-GCM** (`ROOM_CREDENTIALS_MASTER_KEY`, versioned key rotation `V1`/`V2`+). Includes compensating rollback in `provisionSanctuaryFromVault`.
- **Medium-Friendly Client Password Policy (`src/lib/password-policy.ts`)**: Shared `validatePassword` helper allowing medium-strength passwords (`>= 6` characters, no forced symbols/uppercase) on `/auth` and `/profile` (server-side Supabase Auth settings also apply).

### AI Companions, Swarms & MCP
- **The Keeper (`/api/keeper/chat`, `/api/keeper/tts`, `/api/keeper/progress`)**: Public spoiler-safe companion gated by server-anchored reading progress in `keeper_reader_progress`, UUID visitor validation, and hashed IP rate limits.
- **The Watcher (`/watcher`, `/admin/watcher`, `/admin/train-watcher`)**: Author-only AI studio with hybrid RAG lore retrieval (`src/lib/ai-quality.ts`), prose/pacing metrics, craft rules, voice narration, and isolated TinyFish web research (`src/lib/tinyfish.server.ts`).
- **Lightweight Parallel Swarm Agents**:
  - **Lore Swarm (`src/lib/lore-swarm.ts`)**: `EntityExtractorAgent`, `RelationLinkerAgent`, `SpoilerGuardAgent`.
  - **Watcher Swarm (`src/lib/watcher-swarm.ts`)**: `ContinuityScoutAgent`, `ProsePacingAgent`, `CharacterFocusAgent`.
  - **UI Swarm (`src/lib/ui-swarm.ts`)**: `PerformanceTunerAgent`, `PrefetchPlannerAgent`, `ContrastGuardAgent`.
- **Model Context Protocol (`/mcp`, `/.mcp/*`)**: Exposes `list_chapters`, `get_chapter`, `list_my_bookmarks`, `bookmark_chapter`, `post_comment`, and `whoami`.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Framework & Routing** | TanStack Start, TanStack Router, TanStack Query, React 19, TypeScript 5.8 |
| **Build & Runtime** | Vite 7, Nitro (`cloudflare-module`), Cloudflare Workers (`workerd`), Node.js |
| **Styling & UI** | Tailwind CSS v4, Radix UI, Lucide icons, Sonner |
| **Backend & Data** | Supabase (PostgreSQL, Auth, Storage, Realtime, RLS), Firebase Auth bridge |
| **AI & Integrations** | `@lovable.dev/ai-gateway`, `@lovable.dev/mcp-js`, OpenAI/Gemini, ElevenLabs TTS, TinyFish API |
| **Quality & Load Testing** | Vitest 5, Grafana k6 (`v2.4.0`), ESLint, Prettier, TypeScript (`tsc --noEmit`) |

---

## Project Structure

```text
truth-chronicles-reader-multiverse/
├── docs/                          # Verification & k6 load-test reports
├── public/                        # Static assets & Cloudflare edge _headers
├── scripts/                       # Helper scripts
├── src/
│   ├── components/                # Shared UI, SiteHeader, CharacterAvatar, SanctuaryAstralAtmosphere
│   ├── hooks/                     # Custom React hooks
│   ├── integrations/              # Supabase & Firebase browser/server clients and auth middleware
│   ├── lib/                       # Domain logic, server functions, crypto vault, AI/swarms, MCP tools
│   └── routes/                    # File-based TanStack Router pages & /api/* server endpoints
├── supabase/
│   ├── config.toml                # Supabase CLI config
│   ├── room-template.sql          # External Author DB schema (chapters + optional watcher_config)
│   ├── upgrade-sanctuary-platform.sql  # Consolidated idempotent multi-sanctuary migration
│   └── migrations/                # Sequential SQL migrations & RLS policies
├── tests/
│   ├── *.test.ts                  # 50 Vitest unit, security, boundary & benchmark suites
│   └── load/                      # Grafana k6 scripts (crashtest.js, spiketest.js, soaktest.js)
├── COMPREHENSIVE_TEST_GAP_AUDIT.md
├── SANCTUARY-CREATION-AUDIT.md
├── .env.example                   # Safe environment variable template
├── .gitignore                     # Blocks .env*, *.pem, *.key, credentials, soak/log outputs
├── package.json
├── vite.config.ts
└── vitest.config.ts
```

---

## API Endpoints

- `POST /api/auth/firebase-exchange` — Verifies Firebase ID token (`emailVerified === true`) and mints linked Supabase session.
- `POST /api/keeper/chat` — Public spoiler-safe Keeper companion chat (rate-limited).
- `GET / POST /api/keeper/progress` — Server-anchored reading progress checkpoints.
- `POST /api/keeper/tts` — Keeper voice synthesis.
- `POST /api/profile/avatar` — Authenticated seeker & character 2D portrait generation/upload.
- `POST /api/public/translate` — On-demand 117-language chapter translation.
- `POST /api/sanctuary/sync` — HMAC-SHA256 verified BYOK Author DB cache-invalidation webhook.
- `POST /api/watcher/chat` — Author-only AI writing studio chat with hybrid RAG & Watcher swarm.
- `POST /api/watcher/tts` — Author-only Watcher voice synthesis.

---

## Environment Variables

Copy [`.env.example`](./.env.example) to `.env`. Never commit `.env` or prefix server-only secrets with `VITE_`.

| Variable | Scope | Description |
| --- | --- | --- |
| `SUPABASE_PROJECT_ID` | Server | Supabase project reference ID |
| `SUPABASE_URL` | Server | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Server | Supabase publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | Elevated service-role key (never exposed to client) |
| `ROOM_CREDENTIALS_MASTER_KEY` | Server-only | Base64 32-byte AES-256-GCM key for `room_integrations` & `sanctuary_owner_invites` |
| `ROOM_CREDENTIALS_ACTIVE_KEY_VERSION` | Server-only | Active key version integer (`1`, `2`, ...) |
| `ROOM_CREDENTIALS_MASTER_KEY_V*` | Server-only | Versioned rotation keys (`_V2`, `_V3`, ...) |
| `LOVABLE_API_KEY` | Server-only | AI Gateway key |
| `GEMINI_API_KEY` | Server-only | Optional direct Gemini fallback |
| `ELEVENLABS_API_KEY` | Server-only | Optional ElevenLabs TTS key |
| `TINYFISH_API_KEY` | Server-only | Optional TinyFish public-web research key |
| `VITE_SUPABASE_PROJECT_ID` / `URL` / `PUBLISHABLE_KEY` | Client | Public Supabase browser client config |
| `VITE_FIREBASE_*` | Client | Public Firebase Web SDK config |

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite + TanStack Start dev server |
| `npm run build` | Build client & Nitro `cloudflare-module` Worker bundles (`.output/`) |
| `npm run preview` | Preview compiled Worker via Wrangler (`wrangler --cwd .output dev --port 3000`) |
| `npm run preview:vite` | Legacy Vite preview script |
| `npm test` | Run all Vitest suites (`vitest run`) |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run lint` | Run ESLint across the repository |
| `npm run format` | Format files with Prettier |
| `npx tsc --noEmit` | Run TypeScript type-checking |

---

## Testing & Verification

> **Latest verified run (`2027-01-01`):**
> - **Vitest:** **50/50 test files passed (250/250 tests)** in `3.02s`.
> - **TypeScript:** `npx tsc --noEmit` passed (`0` errors).
> - **Production Build:** `npm run build` succeeded (Nitro `cloudflare-module` output in `.output/`).

Key test groups across `tests/*.test.ts`:
- **Secret Hygiene & Boundary Security:** `secret-exposure-security.test.ts` (zero tracked `.env`/keys, zero hardcoded secrets, zero `VITE_` secret leaks, zero runtime `.server` imports in client files).
- **Sanctuary Creation, Encrypted Invites & Audit Gaps:** `sanctuary-creation.test.ts`, `owner-invite-crypto.test.ts`, `audit-gap-behaviors.test.ts`, `ui-and-auth-regressions.test.ts`.
- **Vault Crypto & Access Control:** `vault-crypto.test.ts`, `room-integrations.server.test.ts`, `room-access.test.ts`, `sanctuary-isolation.test.ts`, `selected-security-policies.test.ts`, `character-chat-security.test.ts`, `security-journeys.test.ts`.
- **Rate Limiting, Caching & High-Scale Benchmarks:** `rate-limit.test.ts`, `rate-limit-load.test.ts`, `server-load-capacity.test.ts`, `high-scale-load.test.ts`, `room-memory-cache.test.ts`, `architecture-optimizations.test.ts`.
- **API Endpoints, Auth & Translation:** `api-auth-constraints.test.ts`, `api-endpoints.test.ts`, `translate-api.test.ts`, `translation-catalog.test.ts`, `translation-security.test.ts`, `firebase-auth.test.ts`, `mcp-server.test.ts`.
- **AI, Swarms, Keeper, Watcher & Personas:** `ai-evals.test.ts`, `keeper.test.ts`, `keeper-chat.test.ts`, `keeper-progress.test.ts`, `keeper-progress-auth.test.ts`, `keeper-adversarial-evals.test.ts`, `watcher.test.ts`, `watcher-lore.test.ts`, `watcher-url.test.ts`, `watcher-chat-security.test.ts`, `tinyfish.server.test.ts`, `room-ai.server.test.ts`, `character-personas.test.ts`, `swarm-agents.test.ts`, `ui-swarm.test.ts`.
- **Reader UX, Themes, Lore Graph & Migration:** `reader-experience.test.ts`, `sanctuary-themes.test.ts`, `ui-mode.test.ts`, `lore-graph.test.ts`, `responsive-layout.test.ts`, `unicode-long-draft-edge-cases.test.ts`, `persona-theme-edge-cases.test.ts`, `room-migration.test.ts`, `room-sync.test.ts`, `utils.test.ts`.

---

## Performance & Load Reports

- **Local Vite Dev SSR Benchmark ([`docs/K6-FOUR-TEST-REPORT.md`](./docs/K6-FOUR-TEST-REPORT.md)):** `31,340` requests across Capacity (`50` VUs), Stress (`300` VUs), Spike (`0→250` VUs), and Soak (`40` VUs, `65s`) — `100.00%` checks passed, `0` HTTP `5xx` errors (note: dev-server RAM grew `417.4 → 2,284.9 MB`; compiled Worker soak test is pending on Linux/Docker/staging because emulated `workerd.exe` hangs on Windows ARM64).
- **Load Scripts (`tests/load/`):** `crashtest.js`, `spiketest.js`, `soaktest.js` (documented in [`tests/load/README.md`](./tests/load/README.md)).
- **Hot-Path Micro-Benchmarks (`tests/high-scale-load.test.ts`):** `160,000` rate-limit checks (`~114–162ms`), `50,000` cached stream reads (`~19–28ms`), `50,000` heavy AI/lore tasks (`~374–435ms`).

---

## Architecture & Security Principles

1. **AES-256-GCM Encrypted Vault & Invites**: All per-sanctuary keys, Supabase URLs, and invited owner emails are encrypted server-side with random 12-byte nonces and `key_version` rotation. Both `room_integrations` and `sanctuary_owner_invites` are strictly `service_role` only.
2. **RLS & Privilege-Escalation Guard**: `rooms_prevent_privilege_escalation` blocks non-admins from directly mutating `status`, `is_featured`, or `author_id` while permitting `session_user IN ('postgres', 'supabase_admin')`, `service_role`, and Super Admins.
3. **Public vs. Author Isolation**: Reader-facing Keeper and persona endpoints return only published/deployed projections stripped of drafts, private personality notes, and compiled system prompts.
4. **Edge Caching & Headers (`public/_headers`)**: Immutable caching on `/assets/*` plus `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `X-Frame-Options: SAMEORIGIN`.
5. **Known Remaining Gaps**: Tracked transparently in [`COMPREHENSIVE_TEST_GAP_AUDIT.md`](./COMPREHENSIVE_TEST_GAP_AUDIT.md) (no GitHub Actions CI yet, no Playwright E2E suite yet, no live Postgres RLS harness yet, rate limiting/body cap pending on `/api/sanctuary/sync`, and Linux/staging production Worker soak test pending).

---

## Audit Reports & Documentation

- [`COMPREHENSIVE_TEST_GAP_AUDIT.md`](./COMPREHENSIVE_TEST_GAP_AUDIT.md) — Full QA, test quality, security, DB, E2E & performance gap audit.
- [`SANCTUARY-CREATION-AUDIT.md`](./SANCTUARY-CREATION-AUDIT.md) — End-to-end sanctuary creation, slug, RLS & provisioning audit.
- [`docs/K6-FOUR-TEST-REPORT.md`](./docs/K6-FOUR-TEST-REPORT.md) — 4-test Grafana k6 baseline report.
- [`docs/LOAD-TEST-EXPERIMENTS.md`](./docs/LOAD-TEST-EXPERIMENTS.md) — Load-test experiment plan.
- [`docs/FEATURE-VERIFICATION-REPORT.md`](./docs/FEATURE-VERIFICATION-REPORT.md) — Feature verification summary.

---

## License & Rights

**All Rights Reserved.**

This repository and its contents (including source code, design, lore, characters, themes, and documentation) are proprietary and **not** licensed under the MIT License or any open-source license. No permission is granted to copy, modify, distribute, sublicense, or use this project or its assets without explicit prior written permission from the project owner.
