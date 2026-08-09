import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { checkLoginIp, recordCustomerLoginFailure } from "@/lib/login-security.server";

export const checkLoginAccess = createServerFn({ method: "GET" }).handler(async () => {
  const forwarded = getRequestHeader("x-forwarded-for") ?? getRequestHeader("cf-connecting-ip") ?? "";
  return checkLoginIp({ ip: forwarded.split(",")[0]?.trim() || null, userAgent: getRequestHeader("user-agent") ?? "" });
});

export const reportCustomerLoginFailure = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ email: z.string().email().max(320) }).parse(input))
  .handler(async ({ data }) => {
    const forwarded = getRequestHeader("x-forwarded-for") ?? getRequestHeader("cf-connecting-ip") ?? "";
    return recordCustomerLoginFailure(data.email, {
      ip: forwarded.split(",")[0]?.trim() || null,
      userAgent: getRequestHeader("user-agent") ?? "",
    });
  });