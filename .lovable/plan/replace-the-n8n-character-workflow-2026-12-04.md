# Replace the n8n character workflow

## What will change
- Replace n8n-dependent persona creation and character replies with an in-app AI workflow.
- Store compiled character profiles durably in the existing Lovable Cloud database so profiles remain available across deployments.
- Keep author verification on persona changes and keep character chat usable by readers.
- Update the character screens so they describe the new workflow accurately, without changing their overall visual style.
- Add focused tests for persona validation, shared storage behavior, chat handling, and safe failure states.

## Technical approach
- Use the workspace AI Gateway text model from a server-only implementation; stream and consume the full response server-side.
- Add a private character-persona table with explicit grants and admin-only row policies; use server-side access for the public chat response without returning stored prompts.
- Remove filesystem persistence and n8n request dependencies from active character paths, retaining compatible endpoint shapes where routes are already used.
- Regenerate database types through the database migration workflow and verify with tests, TypeScript checks, and preview diagnostics.