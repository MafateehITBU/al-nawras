-- Remove manage-admins from regular admin accounts (super admins keep full access by role)
UPDATE "admins"
SET "permissions" = array_remove("permissions", 'MANAGE_ADMINS'::"Permission")
WHERE "role" = 'ADMIN';

-- AlterTable
ALTER TABLE "admins" ADD COLUMN "failedPasswordAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "admins" ADD COLUMN "lockoutLevel" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "admins" ADD COLUMN "lockedUntil" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "admins_lockedUntil_idx" ON "admins"("lockedUntil");

-- CreateTable
CREATE TABLE "login_challenges" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "challengeTokenHash" TEXT NOT NULL,
    "otpHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "failedOtpAttempts" INTEGER NOT NULL DEFAULT 0,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_ip_failures" (
    "id" TEXT NOT NULL,
    "ipKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_ip_failures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "login_challenges_challengeTokenHash_key" ON "login_challenges"("challengeTokenHash");

-- CreateIndex
CREATE INDEX "login_challenges_adminId_idx" ON "login_challenges"("adminId");

-- CreateIndex
CREATE INDEX "login_challenges_expiresAt_idx" ON "login_challenges"("expiresAt");

-- CreateIndex
CREATE INDEX "login_ip_failures_ipKey_createdAt_idx" ON "login_ip_failures"("ipKey", "createdAt");

-- AddForeignKey
ALTER TABLE "login_challenges" ADD CONSTRAINT "login_challenges_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;
