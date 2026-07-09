import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });

    // Junior admins are staff, not users — restrict them to /admin/orders and /admin/notifications.
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", data.user.id);
    const roleList = (roles ?? []).map((r: any) => r.role);
    const isJunior = roleList.includes("junior_admin") && !roleList.includes("admin");
    if (isJunior) {
      const p = location.pathname;
      const allowed = p.startsWith("/admin/orders") || p.startsWith("/admin/notifications");
      if (!allowed) throw redirect({ to: "/admin/orders" });
    }

    return { user: data.user };
  },
  component: () => <Outlet />,
});

