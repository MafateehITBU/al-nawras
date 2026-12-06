import { cell } from "@/lib/csv/auth";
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
import { resolveUniqueSlug, resolveUniqueSlugWithExclude } from "@/lib/utils/slug";

const HEADERS = [
  "id",
  "slug",
  "nameEn",
  "nameAr",
  "icon",
  "descriptionEn",
  "descriptionAr",
  "imageUrl",
  "imagePublicId",
  "imageBase64",
  "createdAt",
  "updatedAt",
] as const;

export async function exportServiceCategoriesCsv(): Promise<string> {
  const items = await prisma.serviceCategory.findMany({
    orderBy: { createdAt: "asc" },
  });

  return encodeCsv(
    [...HEADERS],
    items.map((item) => ({
      id: item.id,
      slug: item.slug,
      nameEn: item.nameEn,
      nameAr: item.nameAr,
      icon: item.icon,
      descriptionEn: item.descriptionEn,
      descriptionAr: item.descriptionAr,
      imageUrl: item.imageUrl,
      imagePublicId: item.imagePublicId,
      imageBase64: "",
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    })),
  );
}

export async function importServiceCategoriesCsv(
  csvText: string,
): Promise<CsvImportResult> {
  const rows = parseCsv(csvText);
  const counts = emptyImportCounts();

  for (const [index, row] of rows.entries()) {
    const rowLabel = `Row ${index + 2}`;
    try {
      const id = cell(row, "id");
      const slug = cell(row, "slug");
      const nameEn = cell(row, "nameEn");
      const nameAr = cell(row, "nameAr");
      const icon = cell(row, "icon") || "mdi:briefcase-outline";
      const descriptionEn = cell(row, "descriptionEn");
      const descriptionAr = cell(row, "descriptionAr");

      if (!nameEn || !nameAr || !descriptionEn || !descriptionAr) {
        counts.skipped += 1;
        counts.errors.push(`${rowLabel}: names and descriptions are required`);
        continue;
      }

      const existing =
        (id
          ? await prisma.serviceCategory.findUnique({ where: { id } })
          : null) ??
        (slug
          ? await prisma.serviceCategory.findUnique({ where: { slug } })
          : null) ??
        (await prisma.serviceCategory.findFirst({
          where: { nameEn: { equals: nameEn, mode: "insensitive" } },
        }));

      const media = await resolveImportMedia({
        url: cell(row, "imageUrl"),
        publicId: cell(row, "imagePublicId"),
        base64: cell(row, "imageBase64"),
        folder: CLOUDINARY_FOLDERS.SERVICE_CATEGORY_IMAGES,
        existing: existing
          ? { url: existing.imageUrl, publicId: existing.imagePublicId }
          : null,
      });

      if (existing) {
        const nextSlug = slug
          ? slug
          : await resolveUniqueSlugWithExclude(
              nameEn,
              async () =>
                (await prisma.serviceCategory.findMany({ select: { slug: true } })).map(
                  (r) => r.slug,
                ),
              existing.slug,
            );

        await prisma.serviceCategory.update({
          where: { id: existing.id },
          data: {
            nameEn,
            nameAr,
            slug: nextSlug,
            icon,
            descriptionEn,
            descriptionAr,
            imageUrl: media.url,
            imagePublicId: media.publicId,
          },
        });
        counts.updated += 1;
      } else {
        const nextSlug =
          slug ||
          (await resolveUniqueSlug(nameEn, async () =>
            (await prisma.serviceCategory.findMany({ select: { slug: true } })).map(
              (r) => r.slug,
            ),
          ));

        await prisma.serviceCategory.create({
          data: {
            ...(id ? { id } : {}),
            nameEn,
            nameAr,
            slug: nextSlug,
            icon,
            descriptionEn,
            descriptionAr,
            imageUrl: media.url,
            imagePublicId: media.publicId,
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
