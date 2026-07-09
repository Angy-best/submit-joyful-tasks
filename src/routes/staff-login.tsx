import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/staff-login")({
  head: () => ({ meta: [{ title: "Staff sign-in" }, { name: "robots", content: "noindex" }] }),
  beforeLoad: () => {
    throw redirect({ to: "/admin/unlock" });
  },
  component: () => null,
});
