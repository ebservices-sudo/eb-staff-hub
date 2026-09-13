-- 1) Owner accounts: lajqi.sh.euron@gmail.com and eliassinani793@gmail.com get the admin role.
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::public.app_role
FROM auth.users
WHERE lower(email) IN ('lajqi.sh.euron@gmail.com', 'eliassinani793@gmail.com')
ON CONFLICT (user_id, role) DO NOTHING;

-- If an owner account is created later, make it admin automatically.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email));
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'staff');
  IF lower(NEW.email) IN ('lajqi.sh.euron@gmail.com', 'eliassinani793@gmail.com') THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 2) Calls record the agreed next action.
ALTER TABLE public.calls ADD COLUMN IF NOT EXISTS next_action text;

-- 3) Follow-ups live in tasks. Convert "next action" dates that were only stored on the lead.
INSERT INTO public.tasks (lead_id, title, kind, due_at, assigned_to, created_by)
SELECT l.id, COALESCE(NULLIF(l.next_action, ''), 'Follow-up'), 'followup', l.next_action_at,
       COALESCE(l.assigned_to, l.created_by), COALESCE(l.assigned_to, l.created_by)
FROM public.leads l
WHERE l.next_action_at IS NOT NULL
  AND l.stage NOT IN ('won', 'lost')
  AND NOT EXISTS (SELECT 1 FROM public.tasks t WHERE t.lead_id = l.id AND t.status = 'open');
