-- Multi-page project model. Existing html remains the canonical home-page fallback.
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS pages jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS site_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS last_analyzed_at timestamptz;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_pages_is_array
  CHECK (jsonb_typeof(pages) = 'array') NOT VALID;

CREATE TABLE IF NOT EXISTS public.project_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  submission_type text NOT NULL DEFAULT 'contact'
    CHECK (submission_type IN ('contact', 'booking', 'quote')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_path text NOT NULL DEFAULT '/',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS project_submissions_project_created_idx
  ON public.project_submissions (project_id, created_at DESC);

ALTER TABLE public.project_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.project_submissions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.project_submissions TO service_role;

NOTIFY pgrst, 'reload schema';
