# TinyFish setup
- [x] Save TinyFish key securely for direct server calls.
- [x] Add public-web research to Watcher and Keeper without forwarding drafts, lore, or training data.
- [x] Test privacy boundaries, provider handling, and signed-in assistant flows.
- [x] Let unsigned readers chat with The Keeper and hear Keeper replies, while keeping daily limits and published-story-only access.

# Automated testing and code modularity
- [x] Add Vitest, React Testing Library, jsdom, and a `test` script.
- [x] Add focused unit and UI workflow tests for shared helpers and Watcher behavior.
- [x] Extract testable Watcher prompt and request-validation logic.
- [x] Document the testing command and architecture in README.
- [x] Run focused tests and validate typecheck/build; commit the finished change.

# Profile image persistence
- [ ] Trace upload, profile database update, and read/display flow for uploaded and generated avatars.
- [ ] Fix verified persistence/display issue and add focused regression coverage.
- [ ] Verify saved avatar readback through the profile UI and commit all completed changes.

# Watcher URL import security
- [x] Restrict URL imports to public HTTP(S) destinations and validate each redirect.
- [x] Add regression tests for private hosts, IP ranges, and unsafe redirects.

# Selected security findings
- [x] Audit every application entry point that can change reactions, personas, or avatar files for the selected findings.
- [x] Sign guest reaction identities and verify them before reading or changing reactions.
- [x] Require verified author-role checks in both persona-saving entry points.
- [x] Validate raster signatures and restrict the shared avatar bucket to image MIME types.
- [x] Require sign-in before spending shared translation and Keeper voice credits; keep cached translations and personal-key voice public.
- [x] Treat Keeper conversation roles and author drafts as untrusted model input.
- [x] Add focused regression tests for access rules, role normalization, and draft isolation.

# Reader progress typecheck
- [x] Add the owner-scoped reader progress table, grants, policies, and foreign-key index.
- [x] Regenerate database types and verify the preview build succeeds.

# n8n persona workflow
- [x] Inspect the uploaded workflow's trigger, request fields, and persona response fields.
- [ ] Implement the persona delivery path the user chooses; n8n account access is unavailable.
- [ ] Verify persona compilation and persistence after the chosen path is implemented.