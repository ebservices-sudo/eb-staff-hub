-- Enums
CREATE TYPE public.lead_stage AS ENUM ('new_lead','contacted','responded','interested','meeting','proposal','negotiation','won','lost');
CREATE TYPE public.lead_priority AS ENUM ('low','medium','high','urgent');
CREATE TYPE public.call_direction AS ENUM ('incoming','outgoing');
CREATE TYPE public.call_result AS ENUM ('connected','no_answer','voicemail','busy','wrong_number','callback','not_interested');
CREATE TYPE public.task_kind AS ENUM ('task','meeting','followup');
CREATE TYPE public.task_status AS ENUM ('open','done','cancelled');
CREATE TYPE public.activity_kind AS ENUM ('call','message','note','meeting','task','followup','status_change','edit','proposal','deal');

-- Leads: profile fields
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS industry text,
  ADD COLUMN IF NOT EXISTS contact_person text,
  ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS stage public.lead_stage NOT NULL DEFAULT 'new_lead',
  ADD COLUMN IF NOT EXISTS priority public.lead_priority NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS deal_value numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS score integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_action text,
  ADD COLUMN IF NOT EXISTS next_action_at timestamptz,
  ADD COLUMN IF NOT EXISTS lost_reason text,
  ADD COLUMN IF NOT EXISTS last_contacted_at timestamptz;

-- Activities: link to leads and type
ALTER TABLE public.activities
  ADD COLUMN IF NOT EXISTS lead_id uuid REFERENCES public.leads(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS kind public.activity_kind NOT NULL DEFAULT 'note',
  ADD COLUMN IF NOT EXISTS occurred_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS meta jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS activities_lead_idx ON public.activities(lead_id, occurred_at DESC);

-- Calls
CREATE TABLE IF NOT EXISTS public.calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  direction public.call_direction NOT NULL DEFAULT 'outgoing',
  result public.call_result NOT NULL DEFAULT 'connected',
  duration_minutes integer NOT NULL DEFAULT 0,
  notes text,
  next_follow_up_at timestamptz,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.calls TO authenticated;
GRANT ALL ON public.calls TO service_role;
ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff manage calls" ON public.calls FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE INDEX IF NOT EXISTS calls_lead_idx ON public.calls(lead_id, occurred_at DESC);

-- Tasks / meetings / follow-ups
CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid REFERENCES public.leads(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  kind public.task_kind NOT NULL DEFAULT 'task',
  status public.task_status NOT NULL DEFAULT 'open',
  priority public.lead_priority NOT NULL DEFAULT 'medium',
  due_at timestamptz,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;
GRANT ALL ON public.tasks TO service_role;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff manage tasks" ON public.tasks FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE TRIGGER tasks_updated BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX IF NOT EXISTS tasks_due_idx ON public.tasks(due_at) WHERE status = 'open';

-- allow deleting activities (edit history cleanup by staff)
CREATE POLICY "Staff delete activities" ON public.activities FOR DELETE TO authenticated USING (true);
