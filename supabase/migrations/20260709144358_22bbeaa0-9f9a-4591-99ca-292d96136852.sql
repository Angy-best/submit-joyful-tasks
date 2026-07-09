DROP POLICY IF EXISTS "Junior admins read orders" ON public.orders;
CREATE POLICY "Junior admins read orders" ON public.orders FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'junior_admin'));

DROP POLICY IF EXISTS "Junior admins update orders" ON public.orders;
CREATE POLICY "Junior admins update orders" ON public.orders FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'junior_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'junior_admin'));

DROP POLICY IF EXISTS "Junior admins read messages" ON public.messages;
CREATE POLICY "Junior admins read messages" ON public.messages FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'junior_admin'));

DROP POLICY IF EXISTS "Junior admins send messages" ON public.messages;
CREATE POLICY "Junior admins send messages" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'junior_admin') AND sender_id = auth.uid());

DROP POLICY IF EXISTS "Junior admins read revisions" ON public.revisions;
CREATE POLICY "Junior admins read revisions" ON public.revisions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'junior_admin'));

DROP POLICY IF EXISTS "Junior admins read profiles" ON public.profiles;
CREATE POLICY "Junior admins read profiles" ON public.profiles FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'junior_admin'));