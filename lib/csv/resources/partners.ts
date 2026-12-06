import { cell, cellInt } from "@/lib/csv/auth";
import { encodeCsv } from "@/lib/csv/encode";
import { resolveImportMedia } from "@/lib/csv/media";
import { parseCsv } from "@/lib/csv/parse";
import {
  emptyImportCounts,
  formatImportResult,
  type CsvImportResult,
} from "@/lib/csv/result";
import { CLOUDINARY_FOLDERS } from "@/constants";
import prisma from "@/lib/db/prisma";

const HEADERS = [
  "id",
  "name",
  "logoUrl",
  "logoPublicId",
  "logoBase64",
  "sortOrder",
  "createdAt",
  "updatedAt",
] as const;

export async function exportPartnersCsv(): Promise<string> {
  const items = await prisma.partner.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return encodeCsv(
    [...HEADERS],
    items.map((item) => ({
      id: item.id,
      name: item.name,
      logoUrl: item.logoUrl,
      logoPublicId: item.logoPublicId,
      logoBase64: "",
      sortOrder: item.sortOrder,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    })),
  );
}

export async function importPartnersCsv(csvText: string): Promise<CsvImportResult> {
  const rows = parseCsv(csvText);
  const counts = emptyImportCounts();

  for (const [index, row] of rows.entries()) {
    const rowLabel = `Row ${index + 2}`;
    try {
      const id = cell(row, "id");
      const name = cell(row, "name");
      const sortOrder = cellInt(row, "sortOrder", 0);

      if (!name) {
        counts.skipped += 1;
        counts.errors.push(`${rowLabel}: name is required`);
        continue;
      }

      const existing =
        (id ? await prisma.partner.findUnique({ where: { id } }) : null) ??
        (await prisma.partner.findFirst({
          where: { name: { equals: name, mode: "insensitive" } },
        }));

      const media = await resolveImportMedia({
        url: cell(row, "logoUrl"),
        publicId: cell(row, "logoPublicId"),
        base64: cell(row, "logoBase64"),
        folder: CLOUDINARY_FOLDERS.PARTNER_LOGOS,
        existing: existing
          ? { url: existing.logoUrl, publicId: existing.logoPublicId }
          : null,
      });

      if (existing) {
        await prisma.partner.update({
          where: { id: existing.id },
          data: {
            name,
            sortOrder,
            logoUrl: media.url,
            logoPublicId: media.publicId,
          },
        });
        counts.updated += 1;
      } else {
        await prisma.partner.create({
          data: {
            ...(id ? { id } : {}),
            name,
            sortOrder,
            logoUrl: media.url,
            logoPublicId: media.publicId,
          },
        });
        counts.created += 1;
      }
    } catch (error) {
      counts.skipped += 1;
      counts.errors.push(
        `${rowLabel}: ${error instanceof Error ? error.message : "failed"}`,
      );
    }
  }

  return formatImportResult(counts);
}
