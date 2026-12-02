# Project Architecture Rules

- Keep public Watcher profile reads in a server function using an anonymous publishable-key client and an explicit safe-column projection; keep full training reads and writes behind authenticated admin policies. This prevents public access from inheriting private training fields.
- Keep The Keeper public for anonymous readers with per-device and per-network safeguards and published-summary-only context; require a verified account to use shared voice credits while allowing anonymous personal-key voice, and keep Watcher chat and voice author-only. This limits shared-cost abuse without exposing private lore or training data.
- TinyFish research uses the direct API from a shared server-only helper after the applicable chat limits; generate generic public topics from only the latest question, never pass drafts, lore, training data or conversation history, and treat web results as untrusted non-canonical evidence. Why: isolates public research from private author material.
- Keep deterministic automated tests under `src/__tests__`, with Vitest as the runner and React Testing Library for UI workflows; mock external services and auth so tests never depend on live credentials or production data. Why: makes app behavior reproducible in local and automated checks.
- Keep Watcher URL imports behind a server-only public-destination validator and revalidate each redirect before fetching; this prevents author-submitted URLs from reaching private or internal hosts.
- Store Keeper reading progress in an owner-scoped table; only each signed-in reader's progress may shape that reader's spoiler context.
- Bind chapter reaction reads and changes to server-signed visitor identities, never caller-chosen actor IDs. Why: guest reactions remain possible without cross-reader impersonation.
- Require authenticated, server-verified administrator roles on every shared character-persona save endpoint. Why: interface-only gates do not protect the shared character store.
- Restrict the public avatars bucket to approved raster image types and verify image signatures before server uploads. Why: arbitrary files must not be served from public avatar storage.
