import { createServerFn } from "@tanstack/react-start";

export type PublicService = {
  id: string;
  name: string;
  slug: string | null;
  category: string;
  description: string | null;
};

export const listPublicServices = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("services" as any)
    .select("id, name, slug, category, description")
    .eq("active", true)
    .order("sort_order");
  const list = (data ?? []) as unknown as PublicService[];
  const seen = new Set<string>();
  return list.filter((s) => {
    const k = (s.name ?? "").trim().toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
});
