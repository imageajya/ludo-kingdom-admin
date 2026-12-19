import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";

/**
 * Address used only for OTP send limits. Reads the header the hosting platform itself sets
 * (Vercel overwrites x-vercel-forwarded-for; Cloudflare sets cf-connecting-ip) and never the
 * caller-controlled X-Forwarded-For. Without one, callers share a conservative bucket.
 */
export function clientAddress(): string {
  const header = process.env["VERCEL"]
    ? getRequestHeader("x-vercel-forwarded-for") ?? getRequestHeader("x-real-ip")
    : getRequestHeader("cf-connecting-ip");
  const first = header?.split(",")[0]?.trim();
  if (first && first.length <= 64 && /^[0-9a-fA-F:.]+$/.test(first)) return first;
  return getRequestIP({ xForwardedFor: false }) ?? "unknown-platform-address";
}
