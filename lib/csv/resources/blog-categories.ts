import { cell } from "@/lib/csv/auth";
import { encodeCsv } from "@/lib/csv/encode";
import { parseCsv } from "@/lib/csv/parse";
import {
  emptyImportCounts,
  formatImportResult,
  type CsvImportResult,
} from "@/lib/csv/result";
import prisma from "@/lib/db/prisma";
import { resolveUniqueSlug, resolveUniqueSlugWithExclude } from "@/lib/utils/slug";

const HEADERS = ["id", "slug", "nameEn", "nameAr", "createdAt", "updatedAt"] as const;

export async function exportBlogCategoriesCsv(): Promise<string> {
  const items = await prisma.blogCategory.findMany({
    orderBy: { createdAt: "asc" },
  });

  return encodeCsv(
    [...HEADERS],
    items.map((item) => ({
      id: item.id,
      slug: item.slug,
      nameEn: item.nameEn,
      nameAr: item.nameAr,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    })),
  );
}

export async function importBlogCategoriesCsv(csvText: string): Promise<CsvImportResult> {
  const rows = parseCsv(csvText);
  const counts = emptyImportCounts();

  for (const [index, row] of rows.entries()) {
    const rowLabel = `Row ${index + 2}`;
    try {
      const id = cell(row, "id");
      const slug = cell(row, "slug");
      const nameEn = cell(row, "nameEn", "name_en");
      const nameAr = cell(row, "nameAr", "name_ar");

      if (!nameEn || !nameAr) {
        counts.skipped += 1;
        counts.errors.push(`${rowLabel}: nameEn and nameAr are required`);
        continue;
      }

      let existing =
        (id
          ? await prisma.blogCategory.findUnique({ where: { id } })
          : null) ??
        (slug
          ? await prisma.blogCategory.findUnique({ where: { slug } })
          : null) ??
        (await prisma.blogCategory.findFirst({
          where: { nameEn: { equals: nameEn, mode: "insensitive" } },
        }));

      if (existing) {
        const nextSlug = slug
          ? slug
          : await resolveUniqueSlugWithExclude(
              nameEn,
              async () =>
                (await prisma.blogCategory.findMany({ select: { slug: true } })).map(
                  (r) => r.slug,
                ),
              existing.slug,
            );

        await prisma.blogCategory.update({
          where: { id: existing.id },
          data: { nameEn, nameAr, slug: nextSlug },
        });
        counts.updated += 1;
      } else {
        const nextSlug =
          slug ||
          (await resolveUniqueSlug(nameEn, async () =>
            (await prisma.blogCategory.findMany({ select: { slug: true } })).map(
              (r) => r.slug,
            ),
          ));

        await prisma.blogCategory.create({
          data: {
            ...(id ? { id } : {}),
            nameEn,
            nameAr,
            slug: nextSlug,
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
