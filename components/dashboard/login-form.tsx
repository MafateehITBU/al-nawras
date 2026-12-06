"use client";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/dashboard/logo";
import { ApiClientError, apiClient } from "@/lib/api/client";
import { notify } from "@/lib/utils/notify";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

type LoginStep = "credentials" | "otp";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/admin";

  const [step, setStep] = useState<LoginStep>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challengeToken, setChallengeToken] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const result = await apiClient<{
        challengeToken: string;
        expiresAt: string;
      }>("/api/admin/auth/login", {
        method: "POST",
        body: { email, password },
      });

      setChallengeToken(result.challengeToken);
      setOtp("");
      setStep("otp");
      notify.success("Verification code sent to your email");
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Invalid email or password. Please try again.";
      setError(message);
      notify.error("Sign-in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const result = await signIn("credentials", {
      challengeToken,
      otp: otp.trim(),
      redirect: false,
    });

    setLoading(false);

    if (result?.error) {
      setError("Invalid or expired verification code. Please try again.");
      notify.error("Verification failed");
      return;
    }

    notify.success("Welcome back");
    router.push(callbackUrl);
    router.refresh();
  };

  function backToCredentials() {
    setStep("credentials");
    setChallengeToken("");
    setOtp("");
    setError(null);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-dashboard-bg px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo href="/admin/login" />
        </div>

        <div className="rounded-xl border border-dashboard-border bg-dashboard-surface p-8 shadow-sm">
          <h1 className="text-2xl font-semibold text-dashboard-text">
            {step === "credentials" ? "Sign in" : "Verify your email"}
          </h1>
          <p className="mt-1 text-sm text-dashboard-text-muted">
            {step === "credentials"
              ? "Access the Al Nawras admin dashboard"
              : `Enter the 6-digit code sent to ${email}`}
          </p>

          {step === "credentials" ? (
            <form onSubmit={handleCredentialsSubmit} className="mt-8 space-y-5">
              <FormField label="Email" htmlFor="email" required error={error ?? undefined}>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@alnawras.com"
                  required
                />
              </FormField>

              <FormField label="Password" htmlFor="password" required>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </FormField>

              {error && (
                <p className="text-sm text-dashboard-error" role="alert">
                  {error}
                </p>
              )}

              <Button type="submit" className="w-full" loading={loading}>
                Continue
              </Button>
            </form>
          ) : (
            <form onSubmit={handleOtpSubmit} className="mt-8 space-y-5">
              <FormField
                label="Verification code"
                htmlFor="otp"
                required
                error={error ?? undefined}
              >
                <Input
                  id="otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  required
                />
              </FormField>

              {error && (
                <p className="text-sm text-dashboard-error" role="alert">
                  {error}
                </p>
              )}

              <Button type="submit" className="w-full" loading={loading}>
                Verify and sign in
              </Button>

              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={backToCredentials}
                disabled={loading}
              >
                Back to email and password
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
