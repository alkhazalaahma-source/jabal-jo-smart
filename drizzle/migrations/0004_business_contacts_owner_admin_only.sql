DROP POLICY IF EXISTS "Signed-in read suppliers" ON public.suppliers;
DROP POLICY IF EXISTS "Signed-in read contractors" ON public.contractors;
DROP POLICY IF EXISTS "Signed-in read providers" ON public.service_providers;
CREATE POLICY "Admins read suppliers" ON public.suppliers FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Owner or admin read contractors" ON public.contractors FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins read providers" ON public.service_providers FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));