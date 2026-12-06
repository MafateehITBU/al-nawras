export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 3;
export const PASSWORD_FAILURES_PER_LOCK = 5;

export const LOCKOUT_DURATIONS_MS = [
  1 * 60 * 60 * 1000, // level 1 → 1h
  5 * 60 * 60 * 1000, // level 2 → 5h
  12 * 60 * 60 * 1000, // level 3 → 12h
  24 * 60 * 60 * 1000, // level 4 → 24h
] as const;

export const IP_FAILURE_WINDOW_MS = 15 * 60 * 1000;
export const IP_FAILURE_LIMIT = 30;
