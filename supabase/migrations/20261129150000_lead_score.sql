-- Lead Score (Phase 11). Additive only: new nullable columns and new tables.
-- No existing row or column is changed.

-- 1) Leads: where the score and the confirmed sources are kept (all empty to start).
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS google_place_id text,
  ADD COLUMN IF NOT EXISTS instagram_handle text,
  ADD COLUMN IF NOT EXISTS meta_ads text CHECK (meta_ads IN ('po', 'jo', 'nuk_dihet')),
  ADD COLUMN IF NOT EXISTS lead_score integer CHECK (lead_score BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS lead_tier text CHECK (lead_tier IN ('hot', 'warm', 'cold')),
  ADD COLUMN IF NOT EXISTS scored_at timestamptz;

CREATE INDEX IF NOT EXISTS leads_score_idx ON public.leads (lead_score DESC NULLS LAST);

-- 2) One row per analysis run (history is kept).
CREATE TABLE IF NOT EXISTS public.lead_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  lang text NOT NULL DEFAULT 'sq',
  facts jsonb NOT NULL DEFAULT '{}'::jsonb,
  rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  need_score integer,
  fit_score integer,
  score integer,
  tier text,
  coverage jsonb,
  pitch jsonb,
  cost_usd numeric(10, 4) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS lead_analyses_lead_idx ON public.lead_analyses (lead_id, created_at DESC);

-- 3) Tunable weights and thresholds (a single row).
CREATE TABLE IF NOT EXISTS public.scoring_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.scoring_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 4) Cost log for every paid API call.
CREATE TABLE IF NOT EXISTS public.api_usage_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  at timestamptz NOT NULL DEFAULT now(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  provider text NOT NULL,
  sku text NOT NULL,
  units integer NOT NULL DEFAULT 1,
  cost_usd numeric(10, 5) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS api_usage_log_at_idx ON public.api_usage_log (at DESC);

-- Row Level Security: the team reads; owners (admin role) change settings;
-- analyses and costs are written by the Edge Function with the service role.
ALTER TABLE public.lead_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scoring_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_usage_log ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.lead_analyses TO authenticated;
GRANT SELECT, UPDATE ON public.scoring_settings TO authenticated;
GRANT SELECT ON public.api_usage_log TO authenticated;
GRANT ALL ON public.lead_analyses, public.scoring_settings, public.api_usage_log TO service_role;

CREATE POLICY "Team reads analyses" ON public.lead_analyses FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin', 'staff')));

CREATE POLICY "Team reads scoring settings" ON public.scoring_settings FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin', 'staff')));
CREATE POLICY "Owners update scoring settings" ON public.scoring_settings FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'));

CREATE POLICY "Owners read API costs" ON public.api_usage_log FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'));
