import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { WELCOME_CATEGORY, WELCOME_INTRO } from "@/lib/welcome-steps";

/** Adds the onboarding walkthrough message to a new user's inbox exactly once. */
export const ensureWelcomeMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: existing } = await context.supabase
      .from("user_messages")
      .select("id")
      .eq("user_id", context.userId)
      .eq("category", WELCOME_CATEGORY)
      .limit(1)
      .maybeSingle();
    if (existing) return { created: false };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("user_messages").insert({
      user_id: context.userId,
      category: WELCOME_CATEGORY,
      color: "#E53935",
      subject: "Getting started with Submit Tasks",
      body: WELCOME_INTRO,
    });
    if (error) throw new Error(error.message);
    return { created: true };
  });
