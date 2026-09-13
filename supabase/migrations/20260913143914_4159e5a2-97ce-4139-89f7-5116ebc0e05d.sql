-- Helper predicate inlined in policies (no SECURITY DEFINER function needed)
-- Replace permissive USING(true) policies with verified staff/admin role checks.

-- activities
DROP POLICY IF EXISTS "Staff view activities" ON public.activities;
DROP POLICY IF EXISTS "Staff delete activities" ON public.activities;
DROP POLICY IF EXISTS "Staff insert activities" ON public.activities;
CREATE POLICY "Staff view activities" ON public.activities FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')));
CREATE POLICY "Staff insert activities" ON public.activities FOR INSERT TO authenticated
WITH CHECK (auth.uid() = actor_id AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')));
CREATE POLICY "Staff delete activities" ON public.activities FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')));

-- calls
DROP POLICY IF EXISTS "Staff manage calls" ON public.calls;
CREATE POLICY "Staff manage calls" ON public.calls FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')))
WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')));

-- contracts
DROP POLICY IF EXISTS "Staff manage contracts" ON public.contracts;
CREATE POLICY "Staff manage contracts" ON public.contracts FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')))
WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')));

-- contract_items
DROP POLICY IF EXISTS "Staff manage contract items" ON public.contract_items;
CREATE POLICY "Staff manage contract items" ON public.contract_items FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.contracts c JOIN public.user_roles ur ON ur.user_id = auth.uid() AND ur.role IN ('admin','staff') WHERE c.id = contract_items.contract_id))
WITH CHECK (EXISTS (SELECT 1 FROM public.contracts c JOIN public.user_roles ur ON ur.user_id = auth.uid() AND ur.role IN ('admin','staff') WHERE c.id = contract_items.contract_id));

-- deals
DROP POLICY IF EXISTS "Staff manage deals" ON public.deals;
CREATE POLICY "Staff manage deals" ON public.deals FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')))
WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')));

-- leads
DROP POLICY IF EXISTS "Staff manage leads" ON public.leads;
CREATE POLICY "Staff manage leads" ON public.leads FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')))
WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')));

-- profiles
DROP POLICY IF EXISTS "Staff can view all profiles" ON public.profiles;
CREATE POLICY "Staff can view profiles" ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = id OR EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')));

-- proposals
DROP POLICY IF EXISTS "Staff manage proposals" ON public.proposals;
CREATE POLICY "Staff manage proposals" ON public.proposals FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')))
WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')));

-- proposal_items
DROP POLICY IF EXISTS "Staff manage proposal items" ON public.proposal_items;
CREATE POLICY "Staff manage proposal items" ON public.proposal_items FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.proposals p JOIN public.user_roles ur ON ur.user_id = auth.uid() AND ur.role IN ('admin','staff') WHERE p.id = proposal_items.proposal_id))
WITH CHECK (EXISTS (SELECT 1 FROM public.proposals p JOIN public.user_roles ur ON ur.user_id = auth.uid() AND ur.role IN ('admin','staff') WHERE p.id = proposal_items.proposal_id));

-- tasks
DROP POLICY IF EXISTS "Staff manage tasks" ON public.tasks;
CREATE POLICY "Staff manage tasks" ON public.tasks FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')))
WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','staff')));

-- SECURITY DEFINER functions must not be callable by signed-in users
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon, authenticated;
