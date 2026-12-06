import {
  argon2id,
  hash,
  verify,
  type HashOptions,
} from "argon2";
import bcrypt from "bcryptjs";

const ARGON2_OPTIONS: HashOptions = {
  type: argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

/** Fixed dummy hash for missing-user timing parity. */
let dummyArgon2HashPromise: Promise<string> | null = null;

function getDummyArgon2Hash(): Promise<string> {
  if (!dummyArgon2HashPromise) {
    dummyArgon2HashPromise = hash(
      "__al_nawras_dummy_password_v1__",
      ARGON2_OPTIONS,
    );
  }
  return dummyArgon2HashPromise;
}

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

function isBcryptHash(passwordHash: string): boolean {
  return /^\$2[aby]\$/.test(passwordHash);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  if (isBcryptHash(passwordHash)) {
    return bcrypt.compare(password, passwordHash);
  }

  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

/** Always perform a password verify work factor, even when no account exists. */
export async function verifyPasswordOrDummy(
  password: string,
  passwordHash: string | null | undefined,
): Promise<boolean> {
  if (!passwordHash) {
    const dummy = await getDummyArgon2Hash();
    await verify(dummy, password).catch(() => false);
    return false;
  }

  return verifyPassword(password, passwordHash);
}

export function needsPasswordRehash(passwordHash: string): boolean {
  return isBcryptHash(passwordHash);
}
