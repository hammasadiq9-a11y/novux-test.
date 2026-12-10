-- Generation quota reservation ledger used by reserve/release RPCs.
CREATE TABLE IF NOT EXISTS public.generation_batches (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL,
  variation_slots integer[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, batch_id)
);
CREATE INDEX IF NOT EXISTS generation_batches_created_at_idx
  ON public.generation_batches (created_at);
CREATE INDEX IF NOT EXISTS generation_batches_user_created_at_idx
  ON public.generation_batches (user_id, created_at DESC);

ALTER TABLE public.generation_batches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.generation_batches FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.generation_batches TO service_role;
