# The Truth Chronicles — Reader Multiverse

An interactive fiction reading platform, multiverse sanctuary host, and AI-assisted author studio built with **TanStack Start**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **Supabase**.

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Available Scripts](#available-scripts)
- [Testing](#testing)
- [Architecture & Security Principles](#architecture--security-principles)

---

## Overview

**The Truth Chronicles** powers both the primary story (_The Boy Who Saw The Truth_) and a multiverse of independent author sanctuaries. Readers can read chapters in 22 languages, bookmark individual passages, leave real-time whispers (comments), join community chat halls, and converse with **The Keeper**—a public, spoiler-safe story companion. Authors and admins have access to **The Scriptorium** and **The Watcher**, an authenticated AI studio backed by a RAG knowledge library, writing-craft guidance, voice narration, and isolated public-web research.

---

## Key Features

### Reader Experience

- **Chapter Reader (`/chapters`, `/chapters/$slug`)**: Immersive reading view with chapter ratings, paragraph-level & chapter-level bookmarks (`/bookmarks`), and real-time comments (_Whispers_).
- **Multilingual Translations (`/api/public/translate`)**: On-demand translation catalog (`src/lib/translation-catalog.ts`) supporting 22 languages across Indian, European, East Asian, and other language groups, including RTL layout support for Arabic (`ar`) and Urdu (`ur`).
- **Community Chat Halls (`/chat`, `/chat/$slug`)**: Real-time Supabase-powered chat rooms with message likes, pagination, and author/admin moderation.
- **Seeker Profiles (`/profile`, `/u/$username`)**: Custom bios, reading stats, and uploaded or AI-generated 2D seeker portraits (`/api/profile/avatar`).

### Multiverse Sanctuaries

- **Sanctuary Directory & Creation (`/explore`, `/create-sanctuary`)**: Discover published sanctuaries or launch a new private draft sanctuary.
- **Per-Sanctuary Hubs (`/sanctuary/$roomSlug/*`)**: Dedicated landing page, chapter index, chapter reader, public Keeper, author admin panel, and integration settings.
- **Encrypted Integration Vault (`src/lib/room-integrations.server.ts`)**: Per-sanctuary Supabase, AI provider, and ElevenLabs voice credentials are encrypted at rest with AES-256-GCM using `ROOM_CREDENTIALS_MASTER_KEY`.

### AI Companions & MCP

- **The Keeper (`/api/keeper.chat`, `/api/keeper.tts`)**: Public reader companion restricted to published chapter summaries, protected by UUID visitor validation and per-device/per-IP rate limiting (`src/lib/keeper.ts`).
- **The Watcher (`/watcher`, `/admin/watcher`, `/admin/train-watcher`)**: Author-only studio with RAG knowledge ingestion (`src/lib/watcher-ingest.server.ts`), craft rules (`src/lib/watcher-craft.ts`), voice presets (`src/lib/watcher-voices.ts`), and TinyFish public-web research isolation (`src/lib/tinyfish.server.ts`).
- **Model Context Protocol (`/mcp`, `/.mcp/*`)**: Exposes tools (`list-chapters`, `get-chapter`, `bookmark-chapter`, `list-bookmarks`, `post-comment`, `whoami`) under `src/lib/mcp/tools/`.

---

## Tech Stack

| Layer                   | Technologies                                                                   |
| ----------------------- | ------------------------------------------------------------------------------ |
| **Framework & Routing** | TanStack Start, TanStack Router, TanStack Query, React 19, TypeScript          |
| **Build & Runtime**     | Vite 7, Nitro, Node.js                                                         |
| **Styling & UI**        | Tailwind CSS v4, Radix UI primitives, Lucide icons, Sonner                     |
| **Backend & Data**      | Supabase (Postgres, Auth, Storage, Realtime, RLS)                              |
| **AI & Integrations**   | `@lovable.dev/ai-gateway`, `@lovable.dev/mcp-js`, TinyFish API, ElevenLabs TTS |
| **Quality & Testing**   | Vitest, ESLint, Prettier, TypeScript (`tsc --noEmit`)                          |

---

## Project Structure

```text
truth-chronicles-reader-multiverse/
├── public/                     # Static public assets
├── scripts/                    # Rollback helper scripts (ps1 / bat)
├── src/
│   ├── components/             # Shared UI and feature components (ui/, SiteHeader, SeekerAvatar, ScriptoriumWatcher)
│   ├── hooks/                  # Custom React hooks
│   ├── integrations/supabase/  # Supabase browser/server clients, auth middleware, generated DB types
│   ├── lib/                    # Core domain logic, server functions, AI/RAG helpers, MCP tools
│   └── routes/                 # File-based TanStack Router pages and API endpoints
├── supabase/
│   ├── config.toml             # Supabase CLI configuration
│   ├── room-template.sql       # Minimum external schema for dedicated sanctuary projects
│   └── migrations/             # SQL migrations & RLS policies
├── tests/                      # Vitest test suites covering core features & security boundaries
├── .env.example                # Environment variable template (safe to commit)
├── .gitignore                  # Excludes .env, build artifacts, and dependencies
├── package.json                # Dependencies and npm scripts
├── vite.config.ts              # Vite + TanStack Start + MCP plugin configuration
└── vitest.config.ts            # Vitest test runner configuration
```

---



## Environment Variables

See [`.env.example`](./.env.example) for the full template. Never commit `.env` or expose server-only keys with a `VITE_` prefix.

| Variable                              | Scope       | Description                                                      |
| ------------------------------------- | ----------- | ---------------------------------------------------------------- |
| `SUPABASE_PROJECT_ID`                 | Server      | Supabase project reference ID                                    |
| `SUPABASE_URL`                        | Server      | Supabase project URL                                             |
| `SUPABASE_PUBLISHABLE_KEY`            | Server      | Supabase publishable/anon key                                    |
| `VITE_SUPABASE_PROJECT_ID`            | Client      | Public Supabase project ID for browser client                    |
| `VITE_SUPABASE_URL`                   | Client      | Public Supabase URL for browser client                           |
| `VITE_SUPABASE_PUBLISHABLE_KEY`       | Client      | Public Supabase anon key for browser client                      |
| `SUPABASE_SERVICE_ROLE_KEY`           | Server-only | Elevated Supabase service-role key                               |
| `ROOM_CREDENTIALS_MASTER_KEY`         | Server-only | Base64-encoded 32-byte AES-GCM key for `room_integrations`       |
| `ROOM_CREDENTIALS_ACTIVE_KEY_VERSION` | Server-only | Active key version integer (`1`, `2`, ...) for Vault rotation    |
| `ROOM_CREDENTIALS_MASTER_KEY_V*`      | Server-only | Versioned AES-GCM keys (`_V2`, `_V3`, ...) for seamless rotation |
| `LOVABLE_API_KEY`                     | Server-only | AI Gateway key for Watcher embeddings, chat, and translations    |
| `GEMINI_API_KEY`                      | Server-only | Optional direct Gemini fallback for character personas and chat  |
| `ELEVENLABS_API_KEY`                  | Server-only | Optional ElevenLabs key for Watcher voice synthesis (TTS)        |
| `TINYFISH_API_KEY`                    | Server-only | Optional API key for TinyFish public-web research                |
| `VITE_FIREBASE_API_KEY`               | Client      | Firebase Web API key for Firebase Authentication                 |
| `VITE_FIREBASE_AUTH_DOMAIN`           | Client      | Firebase Auth domain for sign-in and password reset flows        |
| `VITE_FIREBASE_PROJECT_ID`            | Client      | Firebase project ID                                              |
| `VITE_FIREBASE_STORAGE_BUCKET`        | Client      | Firebase storage bucket                                          |
| `VITE_FIREBASE_MESSAGING_SENDER_ID`   | Client      | Firebase messaging sender ID                                     |
| `VITE_FIREBASE_APP_ID`                | Client      | Firebase web app ID                                              |

---

## Available Scripts

| Command              | Description                                          |
| -------------------- | ---------------------------------------------------- |
| `npm run dev`        | Start the Vite + TanStack Start development server   |
| `npm run build`      | Build client and Nitro server bundles for production |
| `npm run preview`    | Preview the production build locally                 |
| `npm test`           | Run all Vitest unit and boundary test suites         |
| `npm run test:watch` | Run Vitest in watch mode                             |
| `npm run lint`       | Run ESLint across the repository                     |
| `npm run format`     | Format all files with Prettier                       |
| `npx tsc --noEmit`   | Run TypeScript type-checking                         |

---

## Testing

Feature and security-boundary tests live in `tests/`:

- `tests/keeper.test.ts` — Keeper rate-limit constants, UUID visitor validation, and SHA-256 IP key hashing.
- `tests/tinyfish.server.test.ts` — TinyFish public-web research isolation, credential/URL/control-char rejection, and error redaction.
- `tests/room-integrations.server.test.ts` — AES-256-GCM encryption/decryption round-trips and `ROOM_CREDENTIALS_MASTER_KEY` validation.
- `tests/translation-catalog.test.ts` — 22-language catalog integrity and RTL/LTR direction metadata.
- `tests/watcher.test.ts` — Text chunking, HTML stripping, embedding key checks, craft knowledge, and voice catalog.
- `tests/utils.test.ts` — Shared Tailwind class-merging utility (`cn`).

Run the full verification suite:

```bash
npm test && npx tsc --noEmit && npm run lint && npm run build
```

---

## Architecture & Security Principles

1. **Public vs. Author Isolation**: Public Watcher profile reads use an anonymous publishable-key client with safe column projections; training data and Watcher chat/voice remain author-only.
2. **Keeper Safeguards**: The Keeper is accessible to anonymous readers using published chapter summaries only, enforced with per-visitor UUID checks and hashed IP rate limits.
3. **Research Boundary**: TinyFish research only receives generic, abstracted public topics from the latest question—never drafts, lore, or chat history—and treats web results as untrusted non-canonical evidence.
4. **Single `.env` + Encrypted Multi-Author Vault (`room_integrations`)**: Instead of maintaining separate `.env` files per author, all per-sanctuary keys (Author Supabase, OpenAI/Gemini, ElevenLabs, optional webhook secret) are encrypted server-side with AES-256-GCM (`ROOM_CREDENTIALS_MASTER_KEY`) in `room_integrations` keyed by `room_id`. Super Admins and authors inspect key status per sanctuary in `/admin/vault` without ever exposing plaintext secrets.
5. **Firebase Auth + Platform Storage + Ephemeral BYOK Streaming**:
   - **Firebase → Supabase Bridge (`/api/auth/firebase-exchange`)**: Users sign in with Firebase (Google or Email/Password) and automatically receive a linked Supabase session (`auth.uid()`).
   - **Platform-Allocated Storage (Zero-Key Quick Start)**: New sanctuaries start immediately on platform storage (with a `200`-chunk Watcher lore quota to keep Main DB compact).
   - **Seamless BYOK Migration (`migratePlatformDataToAuthorDb`)**: When an author connects their own Supabase in `/admin/vault`, existing chapters, Watcher data, and character personas are automatically migrated to their DB and cleaned from the Main DB.
   - **Ephemeral In-Memory Reader Streaming (`room-memory-cache.server.ts`)**: BYOK chapters and personas are **never** permanently stored on the Main DB—they are streamed directly from the Author's Supabase through a bounded, TTL-cached temporary server memory layer (`invalidateRoomMemoryCache` via `/api/sanctuary/sync`).
6. **Caching & Low-Latency Reader Path**:
   - `QueryClient` ([src/router.tsx](./src/router.tsx)) uses a `60s` `staleTime`, `5m` `gcTime`, `refetchOnWindowFocus: false`, and `retry: 1` to eliminate redundant refetches and retry stalls.
   - `room-integrations.server.ts` caches decrypted sanctuary Vault configs and Supabase clients for `60s` (invalidated immediately on key updates) and supports per-sanctuary Vault overrides (AI, ElevenLabs, TinyFish) on the primary sanctuary as well as custom sanctuaries.
   - Reader chapter queries (`getRoomChapters`, `getRoomChapter`) read synced chapters from the Main DB first before falling back to external Author DB calls.
7. **Watcher Lore Grounding & Speed**:
   - `/api/watcher/chat` runs `watcher_config` lookup, draft-aware vector + keyword lore retrieval (`buildWatcherRetrievalQuery` + `searchWatcherLoreFallback`), chapter summary loading, and optional TinyFish web research in parallel.
   - `consistency` and `polish` modes skip web research for faster author feedback and enforce structured continuity checks against canon lore.
8. **Per-Reader Server-Anchored Keeper Memory**:
   - `useReadingProgress` sends periodic checkpoints to `/api/keeper/progress`, persisted strictly in Supabase `keeper_reader_progress` (no module-level `Map` in production; tests inject an explicit adapter via `setKeeperProgressStoreForTests`).
   - Elapsed duration is anchored strictly to server wall-clock timestamps (`MAX_HEARTBEAT_DELTA_SECONDS = 60s` per heartbeat, starting at `0s` on the first checkpoint); client-reported `elapsedDeltaSeconds`, `scrollIntervals`, and `scrollPercent` are advisory only.
   - Requires `>= 30s` active reading duration, `>= 3` checkpoints spaced `>= 8s` apart, and `>= 85%` scroll depth before unlocking a chapter summary. Stale incomplete rows are purged via `public.cleanup_stale_keeper_reader_progress(90)` (service-role only).
   - `/api/keeper/chat` filters published chapter summaries to only the chapters that specific reader (`user:<id>` or `visitor:<uuid>`) has completed, preventing spoilers and personalizing Keeper answers per reader.
   - Client-side live tracking (`useReadingProgress`) records active reading time and scroll-interval checkpoints (`localStorage` snapshot + `pagehide` keepalive flush), reconciled with server-authoritative totals returned by `GET /api/keeper/progress` and displayed on chapter readers and The Keeper page.
9. **MCP Server for External AI Clients (`/mcp`)**:
   - Exposes `list_chapters`, `get_chapter`, `list_my_bookmarks`, `bookmark_chapter`, `post_comment`, and `whoami` over Streamable HTTP (`/mcp`), REST companion routes (`/.mcp/list-tools`, `/.mcp/invoke-tool/$tool`), and RFC 9728 OAuth metadata (`/.well-known/oauth-protected-resource`).
   - Fails fast at startup if `SUPABASE_PROJECT_ID` is unset via consolidated env helpers (`getMcpProjectRef`, `getMcpSupabaseEnv`).
10. **Character Persona Persistence & Server-Only AI Resolution**:
    - `saveCompiledCharacterAsync` persists trained personas directly to `character_personas` in Main Supabase (and Author DBs when configured), merges by `updated_at`, and raises explicit errors if persistence fails.
    - Public reads (`getAvailableCharacters` → `listPublicCharactersAsync`) return only `deployment_status === "deployed"` personas stripped of `raw_personality` and `compiled_system_prompt`; full records are restricted to authenticated admins/sanctuary owners via `getManageableCharacters`.
    - Client-supplied `gemini_api_key` overrides have been removed. `generateCharacterAI` resolves credentials strictly server-side: per-sanctuary Vault AI key → `GEMINI_API_KEY` env fallback → `LOVABLE_API_KEY` AI Gateway.
11. **Typed Server-Function UI Boundary & Isolated Halls**:
    - `ChatRoomView.tsx` and `SiteHeader.tsx` route all data queries and mutations through typed server functions (`src/lib/chat.functions.ts`, `src/lib/profile.functions.ts`) with no direct Supabase client imports. Live chat Realtime updates remain active via `src/hooks/use-chat-realtime.ts`.
    - `getChatMessages` and `getMessageLikes` enforce `requireSupabaseAuth` so chat reads execute under the caller's JWT and RLS policies.
    - Global Halls (`kind = 'global'`, `sanctuary_id IS NULL`) and per-sanctuary Author Rooms (`kind = 'author'`, unique `sanctuary_id` per sanctuary) are strictly partitioned on the Super Admin Supabase connection (`20261220000000_isolate_global_and_author_halls.sql`), with race-safe room provisioning (`upsert`) and explicit loading/error states.
12. **Public Profile Pictures & Header Sync**:
    - The `avatars` storage bucket is configured as publicly readable by URL (`20261219180000_harden_avatar_and_rpc_security.sql`), `SeekerAvatar.tsx` falls back gracefully on image load errors, and uploading/generating a portrait immediately invalidates `["header-profile", user.id]` so the top-right header avatar updates right away.
13. **Security Hardening & Provider-Agnostic AI Adapter**:
    - `/api/auth/firebase-exchange` enforces `emailVerified === true` and `firebase_uid` matching before minting a Supabase session.
    - `has_role` and `user_chapters_rated_count` RPCs are scoped so non-admins can only inspect their own user ID.
    - `src/lib/ai-adapter.server.ts` provides a provider-agnostic `AiChatProviderAdapter` interface (`createOpenAiCompatibleAdapter`) to avoid single-vendor lock-in.

14. **Sanctuary Reader Experience, Dual-Mode & 10 Themed Astral Auroras**:
    - 10 uniform per-sanctuary Swift-mode themes (`src/lib/sanctuary-themes.ts`) backed by `rooms.theme_id` with automatic `watcher_sources` fallback when `public.rooms` is not yet created.
    - Sanctuary-only Astral Mode (`src/components/SanctuaryAstralAtmosphere.tsx`, `src/lib/sanctuary-astral-palettes.ts`): bespoke WebGL FBM aurora & parallax starfield/light-mote shaders matching each of the 10 templates (with light-theme awareness, CSS fallback, live preview switching, ambient particles toggle, and battery-saver pause).
    - Full Sanctuary chapter reader parity (`src/routes/sanctuary.$roomSlug.chapters.$chapterSlug.tsx`): 5-star chapter ratings, instant reaction pills with live counter badges, persisted chapter & hover paragraph bookmarks, copy-quote attribution, live Realtime Whispers/comments, 22-language translation picker, `Aa` reading preferences bar (font size/spacing/family), top scroll progress bar, estimated reading time & word count, keyboard chapter navigation (`←` / `→`), Continue Reading resume button, daily reading streak badge, and shareable sanctuary invite copy.

15. **AI Quality Layer (Watcher, Keeper & Personas)** (`src/lib/ai-quality.ts`):
    - Hybrid lore retrieval combining token overlap, title boost, exact phrase match, and 30-day recency weighting so updated canon outranks stale drafts.
    - Compact Story Bible entity filtering (`buildCompactStoryBibleContext`) and pre-LLM prose/pacing metrics (`extractDraftMetrics`: sentence variance, dialogue ratio, filler/filter words, repeated words) injected into `/api/watcher/chat`.
    - Safe structured Watcher issue parsing (`parseStructuredWatcherIssues`), upgraded Keeper prompts (`buildKeeperCitationPrompt`) with inline `[Ch. X]` citations and strict in-world spoiler refusals, optional Character voice/mood/relationship/chapter-lock directives (`buildCharacterVoiceBlock`), and task-based model tiering (`selectModelTier`).
16. **Interactive Lore Graph & Timeline Explorer** (`src/lib/lore-graph.ts`, `src/routes/sanctuary.$roomSlug.lore.tsx`):
    - Deterministic SVG radial node graph & chronological timeline linking **Characters**, **Locations**, **Relics**, **Factions**, and **Events** built automatically from published chapters and deployed characters.
    - Spoiler-safe chapter filtering (`filterLoreGraphForReader`) with dangling-edge removal and an author/admin **Full Canon / Reader View** toggle.
17. **Lightweight Parallel Swarm Agents (Lore, Watcher & UI)**:
    - **Lore Mapping Swarm** (`src/lib/lore-swarm.ts`): runs `EntityExtractorAgent`, `RelationLinkerAgent` (cross-chapter mention discovery), and `SpoilerGuardAgent` locally in milliseconds with zero LLM calls.
    - **Watcher Pre-Analysis Swarm** (`src/lib/watcher-swarm.ts`): runs `ContinuityScoutAgent`, `ProsePacingAgent`, and `CharacterFocusAgent` concurrently via `Promise.all` before the single Watcher completion call.
    - **UI Swarm** (`src/lib/ui-swarm.ts`): includes `PerformanceTunerAgent` (auto-pauses Astral motion on reduced motion, low unplugged battery, low FPS, or low memory), `PrefetchPlannerAgent` (idle-time next-chapter prefetch), and `ContrastGuardAgent` (WCAG AA `>= 4.5:1` verification across all 10 themes).
18. **2D Character Avatars** (`src/components/CharacterAvatar.tsx`, `src/components/AdminPersonaDrawer.tsx`):
    - Authors can attach a 2D portrait to any character persona by **uploading** (`PNG/JPG/WebP` up to `1.5 MB` to the `avatars` bucket with inline data-URL fallback), **generating with AI** right inside the Persona Drawer (`/api/profile/avatar`), or pasting an `https://` URL.
    - Portraits are sanitized server-side (`sanitizeCharacterAvatarUrl`), preserved in public projections (`toPublicCharacter`) without leaking private notes/system prompts, and rendered beside character names on persona cards and chat replies.
19. **Full Mobile, Tablet & Desktop Responsiveness**:
    - Mobile hamburger menu in `SiteHeader.tsx` exposing all desktop links (`Sanctuaries`, `Halls`, `Bookmarks`, `Seekers`, `Super Admin`, `Scriptorium`, `Train Watcher`).
    - Swipeable non-wrapping sanctuary navigation, touch-accessible chapter **Save** / **Quote** buttons, stacked mobile CTAs/pagination, and horizontally scrollable Lore Graph.
20. **Hardened Sanctuary Creation & Encrypted Email Ownership Assignment**:
    - Shared `src/lib/slug.ts` (`normalizeSanctuarySlug`, `SANCTUARY_SLUG_REGEX`) wired into `/create-sanctuary`, `/super-admin`, and all Zod schemas so uppercase/spaced manual slugs normalize cleanly before validation.
    - Explicit Supabase error reporting (`23505` duplicate slug vs missing `public.rooms` vs raw error), draft-first Super Admin creation, compensating rollback in `provisionSanctuaryFromVault`, URL/key safety checks in `room-vault.functions.ts`, and `rooms_prevent_privilege_escalation` trigger (`20270101000000_harden_rooms_update_rls.sql`, allowing `session_user IN ('postgres', 'supabase_admin')`, `service_role`, and Super Admins).
    - **AES-256-GCM Encrypted Email Ownership Invites** (`20270101120000_sanctuary_owner_invites.sql`, `inviteSanctuaryOwnerByEmail`, `claimSanctuaryOwnership`, `/claim-sanctuary`): assigns immediately if the verified Gmail already exists, or creates a 7-day one-time claim token (SHA-256 hashed in DB) bound to the AES-256-GCM encrypted email with constant-time verification (`timingSafeEqualString`) and atomic replay protection.
21. **Sanctuary Card Artwork & Streamlined Navigation**:
    - Sanctuary cards on `/` (`src/routes/index.tsx`) and `/explore` (`src/routes/explore.tsx`) render `cover_url` (2:3 book cover thumbnail) and `banner_url` (faded hero backdrop with scrim), safely validated to `http(s)://` URLs with proper `isolate`/`z-0`/`z-10` stacking context.
    - Removed individual sanctuary shortcuts (`The Boy Who Saw The Truth`, `Astral Veil`) from the top header bar and fixed `/explore` **Enter Sanctuary** links to route directly to `/sanctuary/$roomSlug`.
22. **Medium-Friendly Client Password Policy** (`src/lib/password-policy.ts`):
    - Shared `validatePassword` helper allowing medium-strength passwords (`>= 6` characters, no forced symbols/uppercase) across `/auth` and `/profile`.

## Test Suite & Security Coverage

The project includes **49 Vitest test files (242 passing tests)** verifying core functionality, secret-leak & frontend boundary security, sanctuary creation/ownership crypto, AI evaluation benchmarks, parallel swarms, responsive UI, adversarial/edge-case resilience, API constraints, server load capacity, and security boundaries. See the full audits at [`SANCTUARY-CREATION-AUDIT.md`](./SANCTUARY-CREATION-AUDIT.md) and [`docs/FEATURE-VERIFICATION-REPORT.md`](./docs/FEATURE-VERIFICATION-REPORT.md).

> **Latest verified run (`2027-01-01`):** `npm test` passed (**49/49 test files, 242/242 tests**, `3.38s`).

- **Sanctuary Creation, Encrypted Invites & UI Regressions** (`tests/secret-exposure-security.test.ts`, `tests/sanctuary-creation.test.ts`, `tests/owner-invite-crypto.test.ts`, `tests/ui-and-auth-regressions.test.ts`, `tests/character-chat-security.test.ts`, `tests/selected-security-policies.test.ts`, `tests/high-scale-load.test.ts`, `tests/architecture-optimizations.test.ts`): Tests secret-leak prevention, `.gitignore` rules, zero runtime `.server` imports in client files, slug normalization/Zod validation, `23505` vs missing-table errors, AES-256-GCM invite encryption/tamper rejection, SHA-256 token hashing, constant-time email matching, medium-friendly password validation, streamlined `SiteHeader`, direct `/sanctuary/$roomSlug` Explore links, safe `cover_url`/`banner_url` rendering, and 160k+ request/50k heavy-task hot-path benchmarks.
- **API Auth, Contracts & Validation** (`tests/api-auth-constraints.test.ts`, `tests/api-endpoints.test.ts`, `tests/translate-api.test.ts`): Enforces 401 on unauthenticated `/api/watcher/chat`, `/api/watcher/tts`, and `/api/profile/avatar` requests; validates 400 rejections on malformed `/api/keeper/chat`, `/api/keeper/progress`, `/api/sanctuary/sync`, `/api/auth/firebase-exchange`, and `/api/public/translate` payloads; validates UUID/IP-hashing, theme allowlist, and translation catalog contracts.
- **Rate Limiting, Concurrency & Server Load Capacity** (`tests/rate-limit.test.ts`, `tests/rate-limit-load.test.ts`, `tests/server-load-capacity.test.ts`): Verifies atomic `increment_rate_limit` fail-closed behavior, `PGRST202` in-memory fallback enforcement, 100-request burst precision, 5,500+ rapid key checks within budget, 200 concurrent cache-read deduplication, bounded 100-entry eviction, and multi-sanctuary isolation under load.
- **Vault Crypto & Master-Key Rotation** (`tests/vault-crypto.test.ts`, `tests/room-integrations.server.test.ts`): Verifies AES-256-GCM encryption/decryption, unique random nonces, multi-version key rotation (`V1` → `V2`), invalid/missing key rejection, and tampered-ciphertext rejection.
- **Access Control, Isolation & Migration** (`tests/room-access.test.ts`, `tests/sanctuary-isolation.test.ts`, `tests/room-migration.test.ts`, `tests/room-memory-cache.test.ts`, `tests/watcher-chat-security.test.ts`): Verifies `admin`, `super_admin`, and sanctuary owner authorization, static RLS migration checks across sensitive tables, idempotent BYOK migration with cleanup-after-verify safety, ephemeral cache TTL/eviction/concurrency deduplication, admin-only global Watcher training/lore access, and sanctuary-scoped Watcher chapter retrieval.
- **Multi-Provider AI & SSRF** (`tests/room-ai.server.test.ts`, `tests/tinyfish.server.test.ts`, `tests/watcher-url.test.ts`): Verifies Lovable/OpenAI/Gemini routing, TinyFish secret redaction, and SSRF/URL validation (including cloud metadata, IPv4-mapped IPv6, credentials, and redirects).
- **AI Quality, Swarms, Lore Graph & Responsiveness** (`tests/ai-evals.test.ts`, `tests/swarm-agents.test.ts`, `tests/ui-swarm.test.ts`, `tests/lore-graph.test.ts`, `tests/responsive-layout.test.ts`, `tests/keeper-adversarial-evals.test.ts`, `tests/unicode-long-draft-edge-cases.test.ts`, `tests/persona-theme-edge-cases.test.ts`): Tests hybrid lore retrieval with recency bias, Story Bible entity filtering, local prose/pacing metrics, safe Watcher JSON parsing, Lore/Watcher/UI swarms, WCAG AA contrast across all 10 themes, spoiler-filtered Lore Graph layout, responsive/mobile header layouts, prompt-injection containment, Unicode/60k-char drafts, and 2D character avatar public projection safety.
- **Reader Experience, Themes, Watcher, Keeper, Personas, MCP & Journeys** (`tests/reader-experience.test.ts`, `tests/sanctuary-themes.test.ts`, `tests/ui-mode.test.ts`, `tests/watcher-lore.test.ts`, `tests/watcher.test.ts`, `tests/keeper-progress.test.ts`, `tests/keeper-progress-auth.test.ts`, `tests/keeper.test.ts`, `tests/keeper-chat.test.ts`, `tests/character-personas.test.ts`, `tests/mcp-server.test.ts`, `tests/room-sync.test.ts`, `tests/firebase-auth.test.ts`, `tests/translation-catalog.test.ts`, `tests/translation-security.test.ts`, `tests/security-journeys.test.ts`, `tests/utils.test.ts`).

## Architecture Diagram

```mermaid
flowchart LR
  Reader["Reader / Author Browser"] -->|Firebase Auth & UI| App["TanStack Start App"]
  App -->|Read Synced Chapters & Personas| MainDB["Main Supabase DB"]
  App -->|Encrypted Keys AES-GCM| Vault["Sanctuary Vault (room_integrations)"]
  App -->|Author Drafts & BYOK Sync| AuthorDB["External Author Supabase DB"]
  App -->|Watcher / Keeper / TTS| AI["AI Gateway & ElevenLabs & TinyFish"]
  MainDB -->|Audit & Health| Monitor["Provisioning & Sync Runs"]
```

## Screenshots

UI screenshots and verification captures can be placed under `docs/screenshots/` (for example, `docs/screenshots/sanctuary-hall.png` and `docs/screenshots/admin-vault.png`) and linked here as they are added.

## License & Rights

**All Rights Reserved.**

This repository and its contents (including source code, design, lore, characters, themes, and documentation) are proprietary and **not** licensed under the MIT License or any open-source license. No permission is granted to copy, modify, distribute, sublicense, or use this project or its assets without explicit prior written permission from the project owner.
