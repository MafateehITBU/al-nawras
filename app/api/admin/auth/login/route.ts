import { withHandler } from "@/lib/api/handler";
import { successResponse } from "@/lib/api/response";
import { getClientIp } from "@/lib/auth/client-ip";
import { startLoginChallenge } from "@/lib/auth/login.service";
import { parseJsonBody } from "@/lib/validations/common";
import { loginSchema } from "@/lib/validations/auth";

export const POST = withHandler(async (request) => {
  const input = await parseJsonBody(request, loginSchema);
  const result = await startLoginChallenge({
    email: input.email,
    password: input.password,
    ip: getClientIp(request),
  });

  return successResponse(result, {
    message: "Verification code sent to your email",
  });
});
