-- =============================================================================
-- Encrypted, one-time Sanctuary Ownership Invites (service_role only).
-- Invited email addresses are stored AES-256-GCM encrypted.
-- Claim tokens are stored ONLY as SHA-256 hashes (raw token never persisted).
-- Zero direct access for PUBLIC, anon, or authenticated roles.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.sanctuary_owner_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  email_ciphertext TEXT NOT NULL,
  email_nonce TEXT NOT NULL,
  key_version SMALLINT NOT NULL DEFAULT 1,
  token_hash TEXT NOT NULL UNIQUE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  claimed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  claimed_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sanctuary_owner_invites_room_idx
  ON public.sanctuary_owner_invites (room_id, created_at DESC);

ALTER TABLE public.sanctuary_owner_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sanctuary_owner_invites FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.sanctuary_owner_invites TO service_role;
