import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";

const OPEN_STATUSES = [
  "ordered",
  "in_progress",
  "waiting_for_client",
  "revision_requested",
  "revision_in_progress",
];

export const Route = createFileRoute("/api/public/hooks/overdue-orders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = request.headers.get("apikey");
        if (!key || key !== process.env.SUPABASE_PUBLISHABLE_KEY) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }

        const supabase = createClient(
          process.env.SUPABASE_URL!,
          process.env.SUPABASE_SERVICE_ROLE_KEY!,
          { auth: { autoRefreshToken: false, persistSession: false } },
        );

        const today = new Date().toISOString().slice(0, 10);
        const { data: orders, error } = await supabase
          .from("orders")
          .select("id, order_code, service_name, user_id, expected_delivery, status")
          .in("status", OPEN_STATUSES)
          .lt("expected_delivery", today)
          .limit(500);
        if (error) {
          return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }

        let sent = 0;
        for (const o of orders ?? []) {
          const { data: existing } = await supabase
            .from("user_messages")
            .select("id")
            .eq("user_id", o.user_id)
            .eq("category", "Delayed Submission")
            .ilike("subject", `%${o.order_code}%`)
            .limit(1);
          if (existing && existing.length) continue;

          await supabase.from("user_messages").insert({
            user_id: o.user_id,
            subject: `Delayed submission · ${o.order_code}`,
            body: `We are sorry, your order "${o.service_name}" is running past its expected delivery. Please choose to wait up to 48 more hours for delivery, or cancel and get a full refund to your wallet.`,
            category: "Delayed Submission",
            color: "#f97316",
            cta_label: "Take action",
            cta_href: `/orders#order-${o.id}`,
          });
          sent += 1;
        }

        return new Response(JSON.stringify({ ok: true, checked: orders?.length ?? 0, sent }), {
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
