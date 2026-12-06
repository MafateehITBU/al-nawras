"use server";

import { readCsvFileFromFormData, toActionError } from "@/lib/csv/auth";
import { requirePermission } from "@/lib/authorization/guards";
import { importBlogCategoriesCsv } from "@/lib/csv/resources/blog-categories";
import { importBlogsCsv } from "@/lib/csv/resources/blogs";
import { importPartnersCsv } from "@/lib/csv/resources/partners";
import { importServiceCategoriesCsv } from "@/lib/csv/resources/service-categories";
import { importServicesCsv } from "@/lib/csv/resources/services";
import type { CsvImportResult } from "@/lib/csv/result";
import { Permission } from "@prisma/client";

async function runImport(
  permission: Permission,
  importer: (csvText: string) => Promise<CsvImportResult>,
  formData: FormData,
): Promise<CsvImportResult | { ok: false; message: string }> {
  try {
    await requirePermission(permission);
    const csvText = await readCsvFileFromFormData(formData);
    return await importer(csvText);
  } catch (error) {
    return toActionError(error);
  }
}

export async function importBlogCategoriesAction(formData: FormData) {
  return runImport(Permission.MANAGE_BLOGS, importBlogCategoriesCsv, formData);
}

export async function importBlogsAction(formData: FormData) {
  return runImport(Permission.MANAGE_BLOGS, importBlogsCsv, formData);
}

export async function importServiceCategoriesAction(formData: FormData) {
  return runImport(Permission.MANAGE_SERVICES, importServiceCategoriesCsv, formData);
}

export async function importServicesAction(formData: FormData) {
  return runImport(Permission.MANAGE_SERVICES, importServicesCsv, formData);
}

export async function importPartnersAction(formData: FormData) {
  return runImport(Permission.MANAGE_WEBSITE_SETTINGS, importPartnersCsv, formData);
}
