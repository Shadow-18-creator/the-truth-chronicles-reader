# Rollback Guide: How to Return to the Stable Single-Room Project

If at any point you wish to revert all changes and return to the exact stable single-room version of **The Truth Chronicles Reader**:

### Option 1: Using Git Command (Recommended)

Open your terminal in `reference_repo` and run:

```bash
git checkout backup-stable-single-room
```

Or to reset hard to the exact snapshot tag:

```bash
git reset --hard v1.0-stable
```

### Option 2: Using the Automated Script

- **Windows**: Double-click or run `scripts/rollback.bat`
- **Mac / Linux**: Run `./scripts/rollback.sh`

---

### What is preserved in `backup-stable-single-room`?

- The exact original single-room structure (The Truth Chronicles Reader).
- All core bug fixes already applied (fixed Supabase `getUser`, TinyFish error fallback).
- Zero multi-room changes or super-app additions.
