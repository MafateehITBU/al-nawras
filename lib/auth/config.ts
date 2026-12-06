import { getEnv } from "@/lib/env";
import { edgeAuthConfig } from "@/lib/auth/edge-config";
import { completeLoginWithOtp } from "@/lib/auth/login.service";
import { getClientIp } from "@/lib/auth/client-ip";
import { otpLoginSchema } from "@/lib/validations/auth";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { headers } from "next/headers";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...edgeAuthConfig,
  secret: getEnv().AUTH_SECRET,
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        challengeToken: { label: "Challenge token", type: "text" },
        otp: { label: "OTP", type: "text" },
      },
      authorize: async (credentials) => {
        const parsed = otpLoginSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const headerStore = await headers();
        const requestLike = {
          headers: {
            get(name: string) {
              return headerStore.get(name);
            },
          },
        } as Request;

        try {
          return await completeLoginWithOtp({
            challengeToken: parsed.data.challengeToken,
            otp: parsed.data.otp,
            ip: getClientIp(requestLike),
          });
        } catch {
          return null;
        }
      },
    }),
  ],
});
