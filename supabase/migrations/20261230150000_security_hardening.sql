-- Security hardening. No data and no table structure is changed.

-- 1) The activity log is the record of who did what: only owners may delete from it
--    ("Admins delete activities" stays). Deleting a lead still removes its own activities.
DROP POLICY IF EXISTS "Staff delete activities" ON public.activities;
DROP POLICY IF EXISTS "Admins delete activities" ON public.activities;
CREATE POLICY "Admins delete activities" ON public.activities FOR DELETE TO authenticated
  USING (public.is_admin());

-- 2) Users may change only their name on their profile, not the email shown to the team.
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon, authenticated;
GRANT UPDATE (full_name) ON public.profiles TO authenticated;
