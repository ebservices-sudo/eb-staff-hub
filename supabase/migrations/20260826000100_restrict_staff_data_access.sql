-- Security model: administrators can manage all CRM data; staff can access
-- only records they own, are assigned to, or that belong to one of their leads.

-- The original helper was SECURITY DEFINER and callable by signed-in users.
-- This invoker helper can safely read only the caller's own role through RLS.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT _user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = _role);
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin');
$$;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Bootstrap one owner for existing installations. New users remain staff.
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::public.app_role
FROM public.profiles
WHERE NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin')
ORDER BY created_at ASC
LIMIT 1
ON CONFLICT (user_id, role) DO NOTHING;

-- Profiles: staff can only read their own contact data; administrators may view all.
DROP POLICY IF EXISTS "Staff can view all profiles" ON public.profiles;
CREATE POLICY "Admins or owner view profiles" ON public.profiles FOR SELECT TO authenticated
  USING (public.is_admin() OR id = auth.uid());

-- Leads
DROP POLICY IF EXISTS "Staff manage leads" ON public.leads;
CREATE POLICY "Admins or owners view leads" ON public.leads FOR SELECT TO authenticated
  USING (public.is_admin() OR created_by = auth.uid() OR assigned_to = auth.uid());
CREATE POLICY "Staff create own leads" ON public.leads FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND (assigned_to IS NULL OR assigned_to = auth.uid())));
CREATE POLICY "Admins or owners update leads" ON public.leads FOR UPDATE TO authenticated
  USING (public.is_admin() OR created_by = auth.uid() OR assigned_to = auth.uid())
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND (assigned_to IS NULL OR assigned_to = auth.uid())));
CREATE POLICY "Admins or creators delete leads" ON public.leads FOR DELETE TO authenticated
  USING (public.is_admin() OR created_by = auth.uid());

-- Deals
DROP POLICY IF EXISTS "Staff manage deals" ON public.deals;
CREATE POLICY "Admins or owners view deals" ON public.deals FOR SELECT TO authenticated
  USING (public.is_admin() OR created_by = auth.uid() OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id));
CREATE POLICY "Staff create own deals" ON public.deals FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND (lead_id IS NULL OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id))));
CREATE POLICY "Admins or creators update deals" ON public.deals FOR UPDATE TO authenticated
  USING (public.is_admin() OR created_by = auth.uid())
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND (lead_id IS NULL OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id))));
CREATE POLICY "Admins or creators delete deals" ON public.deals FOR DELETE TO authenticated
  USING (public.is_admin() OR created_by = auth.uid());

-- Proposals and their price lines
DROP POLICY IF EXISTS "Staff manage proposals" ON public.proposals;
CREATE POLICY "Admins or owners view proposals" ON public.proposals FOR SELECT TO authenticated
  USING (public.is_admin() OR created_by = auth.uid() OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id));
CREATE POLICY "Staff create own proposals" ON public.proposals FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND (lead_id IS NULL OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id))));
CREATE POLICY "Admins or creators update proposals" ON public.proposals FOR UPDATE TO authenticated
  USING (public.is_admin() OR created_by = auth.uid())
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND (lead_id IS NULL OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id))));
CREATE POLICY "Admins or creators delete proposals" ON public.proposals FOR DELETE TO authenticated
  USING (public.is_admin() OR created_by = auth.uid());
DROP POLICY IF EXISTS "Staff manage proposal items" ON public.proposal_items;
CREATE POLICY "Owners manage proposal items" ON public.proposal_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.proposals p WHERE p.id = proposal_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.proposals p WHERE p.id = proposal_id));

-- Contracts and their price lines
DROP POLICY IF EXISTS "Staff manage contracts" ON public.contracts;
CREATE POLICY "Admins or owners view contracts" ON public.contracts FOR SELECT TO authenticated
  USING (public.is_admin() OR created_by = auth.uid() OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id));
CREATE POLICY "Staff create own contracts" ON public.contracts FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND (lead_id IS NULL OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id))));
CREATE POLICY "Admins or creators update contracts" ON public.contracts FOR UPDATE TO authenticated
  USING (public.is_admin() OR created_by = auth.uid())
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND (lead_id IS NULL OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id))));
CREATE POLICY "Admins or creators delete contracts" ON public.contracts FOR DELETE TO authenticated
  USING (public.is_admin() OR created_by = auth.uid());
DROP POLICY IF EXISTS "Staff manage contract items" ON public.contract_items;
CREATE POLICY "Owners manage contract items" ON public.contract_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id));

-- Calls may be read for an accessible lead, but only their author/admin may edit them.
DROP POLICY IF EXISTS "Staff manage calls" ON public.calls;
CREATE POLICY "Owners view calls" ON public.calls FOR SELECT TO authenticated
  USING (public.is_admin() OR created_by = auth.uid() OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id));
CREATE POLICY "Staff create own calls" ON public.calls FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id)));
CREATE POLICY "Admins or authors update calls" ON public.calls FOR UPDATE TO authenticated
  USING (public.is_admin() OR created_by = auth.uid())
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id)));
CREATE POLICY "Admins or authors delete calls" ON public.calls FOR DELETE TO authenticated
  USING (public.is_admin() OR created_by = auth.uid());

-- Tasks may be seen by their assignee/creator or the owner of the linked lead.
DROP POLICY IF EXISTS "Staff manage tasks" ON public.tasks;
CREATE POLICY "Relevant users view tasks" ON public.tasks FOR SELECT TO authenticated
  USING (public.is_admin() OR created_by = auth.uid() OR assigned_to = auth.uid() OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id));
CREATE POLICY "Staff create own tasks" ON public.tasks FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND (assigned_to IS NULL OR assigned_to = auth.uid()) AND (lead_id IS NULL OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id))));
CREATE POLICY "Admins or task owners update tasks" ON public.tasks FOR UPDATE TO authenticated
  USING (public.is_admin() OR created_by = auth.uid() OR assigned_to = auth.uid())
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND (assigned_to IS NULL OR assigned_to = auth.uid()) AND (lead_id IS NULL OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id))));
CREATE POLICY "Admins or creators delete tasks" ON public.tasks FOR DELETE TO authenticated
  USING (public.is_admin() OR created_by = auth.uid());

-- Audit records are append-only to staff and scoped to their own work.
DROP POLICY IF EXISTS "Staff view activities" ON public.activities;
DROP POLICY IF EXISTS "Staff insert activities" ON public.activities;
DROP POLICY IF EXISTS "Staff delete activities" ON public.activities;
CREATE POLICY "Relevant users view activities" ON public.activities FOR SELECT TO authenticated
  USING (public.is_admin() OR actor_id = auth.uid() OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id));
CREATE POLICY "Staff insert own activities" ON public.activities FOR INSERT TO authenticated
  WITH CHECK (actor_id = auth.uid() AND (lead_id IS NULL OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id)));
CREATE POLICY "Admins delete activities" ON public.activities FOR DELETE TO authenticated
  USING (public.is_admin());
