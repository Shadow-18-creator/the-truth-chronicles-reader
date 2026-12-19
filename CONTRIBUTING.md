# Contributing to The Truth Chronicles

Thank you for contributing to The Truth Chronicles!

## Prerequisites

- Node.js 20+ and npm
- A Supabase project (plus optional Firebase Auth, ElevenLabs, and TinyFish credentials)

## Local Setup

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your local credentials. Never commit `.env` or real secrets.
3. Start the development server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run format` — Format code with Prettier
- `npm run lint` — Run ESLint
- `npx tsc --noEmit` — Typecheck TypeScript without emitting files
- `npm test` — Run the Vitest test suite
- `npm run build` — Build the production bundle

## Pull Request Checklist

Before opening a pull request, ensure all checks pass locally:

```bash
npm run format && npx tsc --noEmit && npm run lint && npm test && npm run build
```

Please keep changes focused, preserve existing security boundaries (server-only keys, role checks, fail-closed rate limiting), and include unit tests for new behavior.
