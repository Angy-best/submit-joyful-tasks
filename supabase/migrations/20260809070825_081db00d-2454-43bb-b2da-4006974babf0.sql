GRANT SELECT ON public.security_login_attempts TO authenticated;
CREATE POLICY "Admins can review login attempts" ON public.security_login_attempts FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

GRANT SELECT, UPDATE ON public.security_alerts TO authenticated;
CREATE POLICY "Admins can review security alerts" ON public.security_alerts FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can resolve security alerts" ON public.security_alerts FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

GRANT SELECT, INSERT, UPDATE ON public.blocked_ips TO authenticated;
CREATE POLICY "Admins can review blocked IPs" ON public.blocked_ips FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can block IPs" ON public.blocked_ips FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin') AND blocked_by = auth.uid());
CREATE POLICY "Admins can update blocked IPs" ON public.blocked_ips FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));