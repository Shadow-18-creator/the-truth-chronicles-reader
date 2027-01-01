CREATE TABLE IF NOT EXISTS public.chapters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number INTEGER NOT NULL UNIQUE CHECK (number > 0),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT,
  content TEXT NOT NULL,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.chapters FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.chapters TO service_role;

-- Optional per-sanctuary Watcher configuration (used by provisioning Stage 3).
CREATE TABLE IF NOT EXISTS public.watcher_config (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  name TEXT NOT NULL DEFAULT 'The Watcher',
  system_prompt TEXT NOT NULL DEFAULT 'You are The Watcher, private literary assistant for this sanctuary.',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.watcher_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.watcher_config FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.watcher_config TO service_role;
