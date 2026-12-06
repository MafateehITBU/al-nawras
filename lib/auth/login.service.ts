import { AppError, ForbiddenError, UnauthorizedError } from "@/lib/api/errors";
import {
  generateOpaqueToken,
  generateOtpCode,
  sha256,
} from "@/lib/auth/crypto";
import { loginIpKey } from "@/lib/auth/client-ip";
import {
  IP_FAILURE_LIMIT,
  IP_FAILURE_WINDOW_MS,
  LOCKOUT_DURATIONS_MS,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MS,
  PASSWORD_FAILURES_PER_LOCK,
} from "@/lib/auth/login-constants";
import {
  hashPassword,
  needsPasswordRehash,
  verifyPasswordOrDummy,
} from "@/lib/auth/password";
import {
  ADMIN_PUBLIC_SELECT,
  toAdminPublic,
} from "@/lib/authorization/permissions";
import prisma from "@/lib/db/prisma";
import { isSmtpConfigured, sendMail } from "@/lib/email/mailer";
import { buildLoginOtpEmail } from "@/lib/email/templates/login-otp";
import { buildSecurityAlertEmail } from "@/lib/email/templates/security-alert";
import { getSiteUrl } from "@/lib/i18n/config";

export class RateLimitedError extends AppError {
  constructor(message = "Too many login attempts. Try again later.") {
    super("RATE_LIMITED", message, 429);
    this.name = "RateLimitedError";
  }
}

export class AccountLockedError extends AppError {
  constructor(message: string) {
    super("ACCOUNT_LOCKED", message, 423);
    this.name = "AccountLockedError";
  }
}

async function resolveLogoUrl() {
  const siteUrl = getSiteUrl();
  const settings = await prisma.websiteSettings.findUnique({
    where: { id: 1 },
    select: { logoUrl: true },
  });
  const trimmed = settings?.logoUrl?.trim();
  if (!trimmed) return `${siteUrl}/logo.png`;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return `${siteUrl}${trimmed}`;
  return `${siteUrl}/${trimmed}`;
}

async function sendOtpEmail(admin: { name: string; email: string }, otp: string) {
  if (!isSmtpConfigured()) {
    throw new AppError(
      "EMAIL_NOT_CONFIGURED",
      "Sign-in email is not configured. Contact a system administrator.",
      503,
    );
  }

  const siteUrl = getSiteUrl();
  const logoUrl = await resolveLogoUrl();
  const email = buildLoginOtpEmail({
    recipientName: admin.name,
    otp,
    logoUrl,
    siteUrl,
    expiresMinutes: Math.round(OTP_TTL_MS / 60000),
  });

  await sendMail({
    to: admin.email,
    subject: email.subject,
    html: email.html,
    text: email.text,
  });
}

async function sendSecurityAlert(
  admin: { name: string; email: string },
  title: string,
  body: string,
) {
  if (!isSmtpConfigured()) {
    console.warn("[email] SMTP not configured; skipped security alert");
    return;
  }

  try {
    const siteUrl = getSiteUrl();
    const logoUrl = await resolveLogoUrl();
    const email = buildSecurityAlertEmail({
      recipientName: admin.name,
      title,
      body,
      logoUrl,
      siteUrl,
    });
    await sendMail({
      to: admin.email,
      subject: email.subject,
      html: email.html,
      text: email.text,
    });
  } catch (error) {
    console.error("[email] Security alert failed", error);
  }
}

async function assertIpNotRateLimited(ip: string) {
  const since = new Date(Date.now() - IP_FAILURE_WINDOW_MS);
  const ipKey = loginIpKey(ip);
  const failures = await prisma.loginIpFailure.count({
    where: { ipKey, createdAt: { gte: since } },
  });

  if (failures >= IP_FAILURE_LIMIT) {
    throw new RateLimitedError(
      "Too many failed sign-in attempts from this network. Try again in 15 minutes.",
    );
  }
}

async function recordIpFailure(ip: string) {
  await prisma.loginIpFailure.create({
    data: { ipKey: loginIpKey(ip) },
  });

  const cutoff = new Date(Date.now() - IP_FAILURE_WINDOW_MS * 4);
  await prisma.loginIpFailure.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
}

function formatLockMessage(lockedUntil: Date) {
  return `This account is temporarily locked until ${lockedUntil.toUTCString()}.`;
}

async function applyPasswordFailure(adminId: string) {
  const admin = await prisma.admin.findUnique({ where: { id: adminId } });
  if (!admin) return;

  const nextAttempts = admin.failedPasswordAttempts + 1;

  if (nextAttempts < PASSWORD_FAILURES_PER_LOCK) {
    await prisma.admin.update({
      where: { id: adminId },
      data: { failedPasswordAttempts: nextAttempts },
    });
    return;
  }

  const nextLevel = admin.lockoutLevel + 1;

  if (nextLevel > LOCKOUT_DURATIONS_MS.length) {
    await prisma.admin.update({
      where: { id: adminId },
      data: {
        failedPasswordAttempts: 0,
        lockoutLevel: nextLevel,
        lockedUntil: null,
        isActive: false,
      },
    });

    await sendSecurityAlert(
      admin,
      "Account deactivated after repeated failed sign-ins",
      "Your admin account was deactivated after repeated incorrect passwords.\nA super admin must reactivate the account before you can sign in again.",
    );
    return;
  }

  const duration = LOCKOUT_DURATIONS_MS[nextLevel - 1]!;
  const lockedUntil = new Date(Date.now() + duration);

  await prisma.admin.update({
    where: { id: adminId },
    data: {
      failedPasswordAttempts: 0,
      lockoutLevel: nextLevel,
      lockedUntil,
    },
  });

  await sendSecurityAlert(
    admin,
    "Account temporarily locked",
    `Your admin account was locked after repeated incorrect passwords.\nIt will unlock at ${lockedUntil.toUTCString()}.`,
  );
}

export async function startLoginChallenge(input: {
  email: string;
  password: string;
  ip: string;
}): Promise<{ challengeToken: string; expiresAt: string }> {
  await assertIpNotRateLimited(input.ip);

  const admin = await prisma.admin.findUnique({
    where: { email: input.email },
  });

  if (admin?.lockedUntil && admin.lockedUntil > new Date()) {
    await recordIpFailure(input.ip);
    throw new AccountLockedError(formatLockMessage(admin.lockedUntil));
  }

  if (admin?.lockedUntil && admin.lockedUntil <= new Date()) {
    await prisma.admin.update({
      where: { id: admin.id },
      data: { lockedUntil: null },
    });
  }

  const passwordOk = await verifyPasswordOrDummy(
    input.password,
    admin?.passwordHash,
  );

  if (!admin || !admin.isActive || !passwordOk) {
    await recordIpFailure(input.ip);
    if (admin?.isActive) {
      await applyPasswordFailure(admin.id);
    }
    throw new UnauthorizedError("Invalid email or password");
  }

  if (needsPasswordRehash(admin.passwordHash)) {
    await prisma.admin.update({
      where: { id: admin.id },
      data: { passwordHash: await hashPassword(input.password) },
    });
  }

  await prisma.loginChallenge.updateMany({
    where: { adminId: admin.id, consumedAt: null },
    data: { consumedAt: new Date() },
  });

  const challengeToken = generateOpaqueToken();
  const otp = generateOtpCode();
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await prisma.loginChallenge.create({
    data: {
      adminId: admin.id,
      challengeTokenHash: sha256(challengeToken),
      otpHash: sha256(otp),
      expiresAt,
    },
  });

  await sendOtpEmail(admin, otp);

  return {
    challengeToken,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function completeLoginWithOtp(input: {
  challengeToken: string;
  otp: string;
  ip: string;
}) {
  await assertIpNotRateLimited(input.ip);

  const challenge = await prisma.loginChallenge.findUnique({
    where: { challengeTokenHash: sha256(input.challengeToken) },
    include: { admin: true },
  });

  if (!challenge || challenge.consumedAt || challenge.expiresAt <= new Date()) {
    await recordIpFailure(input.ip);
    throw new UnauthorizedError("Invalid or expired verification code");
  }

  const admin = challenge.admin;

  if (!admin.isActive) {
    await prisma.loginChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });
    throw new ForbiddenError("This account is deactivated");
  }

  if (admin.lockedUntil && admin.lockedUntil > new Date()) {
    await recordIpFailure(input.ip);
    throw new AccountLockedError(formatLockMessage(admin.lockedUntil));
  }

  if (sha256(input.otp) !== challenge.otpHash) {
    await recordIpFailure(input.ip);
    const failedOtpAttempts = challenge.failedOtpAttempts + 1;

    if (failedOtpAttempts >= OTP_MAX_ATTEMPTS) {
      await prisma.loginChallenge.update({
        where: { id: challenge.id },
        data: { failedOtpAttempts, consumedAt: new Date() },
      });

      await sendSecurityAlert(
        admin,
        "Sign-in challenge invalidated",
        "Too many incorrect verification codes were entered.\nThe sign-in challenge was cancelled. Start again with your email and password.",
      );

      throw new UnauthorizedError(
        "Too many incorrect codes. Please sign in again.",
      );
    }

    await prisma.loginChallenge.update({
      where: { id: challenge.id },
      data: { failedOtpAttempts },
    });

    throw new UnauthorizedError("Invalid or expired verification code");
  }

  await prisma.$transaction([
    prisma.loginChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    }),
    prisma.admin.update({
      where: { id: admin.id },
      data: {
        failedPasswordAttempts: 0,
        lockoutLevel: 0,
        lockedUntil: null,
      },
    }),
  ]);

  const publicAdmin = await prisma.admin.findUniqueOrThrow({
    where: { id: admin.id },
    select: ADMIN_PUBLIC_SELECT,
  });

  return {
    id: publicAdmin.id,
    email: publicAdmin.email,
    admin: toAdminPublic(publicAdmin),
  };
}
