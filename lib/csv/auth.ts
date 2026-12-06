import { ForbiddenError, UnauthorizedError, ValidationError } from "@/lib/api/errors";
import { requirePermission } from "@/lib/authorization/guards";
import type { Permission } from "@prisma/client";

export async function requireCsvPermission(permission: Permission) {
  return requirePermission(permission);
}

export async function readCsvFileFromFormData(formData: FormData): Promise<string> {
  const file = formData.get("file");

  if (!(file instanceof File)) {
    throw new ValidationError("Choose a CSV file to import");
  }

  if (!file.name.toLowerCase().endsWith(".csv") && file.type && !file.type.includes("csv")) {
    throw new ValidationError("Only .csv files are supported");
  }

  const text = await file.text();
  if (!text.trim()) {
    throw new ValidationError("The CSV file is empty");
  }

  return text;
}

export function toActionError(error: unknown): { ok: false; message: string } {
  if (
    error instanceof UnauthorizedError ||
    error instanceof ForbiddenError ||
    error instanceof ValidationError
  ) {
    return { ok: false, message: error.message };
  }

  if (error instanceof Error) {
    return { ok: false, message: error.message };
  }

  return { ok: false, message: "Import failed" };
}

export function cell(row: Record<string, string>, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return String(value).trim();
    }
  }
  return "";
}

export function cellBool(row: Record<string, string>, key: string, fallback = true): boolean {
  const raw = cell(row, key).toLowerCase();
  if (!raw) return fallback;
  if (["1", "true", "yes", "y"].includes(raw)) return true;
  if (["0", "false", "no", "n"].includes(raw)) return false;
  return fallback;
}

export function cellInt(row: Record<string, string>, key: string, fallback = 0): number {
  const raw = cell(row, key);
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
}

export function cellJson<T>(row: Record<string, string>, key: string, fallback: T): T {
  const raw = cell(row, key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
