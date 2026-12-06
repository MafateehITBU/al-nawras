import { getEnv } from "@/lib/env";

export function getClientIp(request: Request): string {
  const env = getEnv();

  if (env.TRUST_PROXY) {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) return first;
    }

    const realIp = request.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp;
  }

  return "unknown";
}

export function loginIpKey(ip: string): string {
  return `login-ip:${ip}`;
}
