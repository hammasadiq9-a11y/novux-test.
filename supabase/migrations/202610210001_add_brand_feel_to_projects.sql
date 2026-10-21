-- Novux: add the brand feel field used by the project-save API.
-- Safe to run more than once.
ALTER TABLE public.projects
ADD COLUMN IF NOT EXISTS brand_feel text;

-- Refresh PostgREST's schema cache so the new column is recognized.
NOTIFY pgrst, 'reload schema';
