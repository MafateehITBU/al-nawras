import { cell, cellBool, cellInt } from "@/lib/csv/auth";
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
import { calculateReadingTime } from "@/lib/utils/index";
import { resolveUniqueSlug, resolveUniqueSlugWithExclude } from "@/lib/utils/slug";

const HEADERS = [
  "id",
  "slug",
  "authorName",
  "publishedAt",
  "isPublished",
  "readingTimeMinutes",
  "titleEn",
  "titleAr",
  "contentEn",
  "contentAr",
  "featuredImageUrl",
  "featuredImagePublicId",
  "featuredImageBase64",
  "attachmentUrl",
  "attachmentPublicId",
  "attachmentFormat",
  "attachmentName",
  "attachmentBase64",
  "categoryId",
  "categorySlug",
  "categoryNameEn",
  "createdAt",
  "updatedAt",
] as const;

async function resolveCategoryId(row: Record<string, string>) {
  const categoryId = cell(row, "categoryId");
  const categorySlug = cell(row, "categorySlug");
  const categoryNameEn = cell(row, "categoryNameEn");

  if (categoryId) {
    const byId = await prisma.blogCategory.findUnique({ where: { id: categoryId } });
    if (byId) return byId.id;
  }
  if (categorySlug) {
    const bySlug = await prisma.blogCategory.findUnique({ where: { slug: categorySlug } });
    if (bySlug) return bySlug.id;
  }
  if (categoryNameEn) {
    const byName = await prisma.blogCategory.findFirst({
      where: { nameEn: { equals: categoryNameEn, mode: "insensitive" } },
    });
    if (byName) return byName.id;
  }
  return null;
}

export async function exportBlogsCsv(): Promise<string> {
  const items = await prisma.blog.findMany({
    include: { category: { select: { id: true, slug: true, nameEn: true } } },
    orderBy: { createdAt: "asc" },
  });

  return encodeCsv(
    [...HEADERS],
    items.map((item) => ({
      id: item.id,
      slug: item.slug,
      authorName: item.authorName,
      publishedAt: item.publishedAt.toISOString(),
      isPublished: item.isPublished,
      readingTimeMinutes: item.readingTimeMinutes,
      titleEn: item.titleEn,
      titleAr: item.titleAr,
      contentEn: item.contentEn,
      contentAr: item.contentAr,
      featuredImageUrl: item.featuredImageUrl,
      featuredImagePublicId: item.featuredImagePublicId,
      featuredImageBase64: "",
      attachmentUrl: item.attachmentUrl ?? "",
      attachmentPublicId: item.attachmentPublicId ?? "",
      attachmentFormat: item.attachmentFormat ?? "",
      attachmentName: item.attachmentName ?? "",
      attachmentBase64: "",
      categoryId: item.categoryId,
      categorySlug: item.category.slug,
      categoryNameEn: item.category.nameEn,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    })),
  );
}

export async function importBlogsCsv(csvText: string): Promise<CsvImportResult> {
  const rows = parseCsv(csvText);
  const counts = emptyImportCounts();

  for (const [index, row] of rows.entries()) {
    const rowLabel = `Row ${index + 2}`;
    try {
      const id = cell(row, "id");
      const slug = cell(row, "slug");
      const titleEn = cell(row, "titleEn");
      const titleAr = cell(row, "titleAr");
      const contentEn = cell(row, "contentEn");
      const contentAr = cell(row, "contentAr");
      const authorName = cell(row, "authorName") || "Admin";

      if (!titleEn || !titleAr || !contentEn || !contentAr) {
        counts.skipped += 1;
        counts.errors.push(`${rowLabel}: titles and content are required`);
        continue;
      }

      const categoryId = await resolveCategoryId(row);
      if (!categoryId) {
        counts.skipped += 1;
        counts.errors.push(`${rowLabel}: blog category not found`);
        continue;
      }

      const existing =
        (id ? await prisma.blog.findUnique({ where: { id } }) : null) ??
        (slug ? await prisma.blog.findUnique({ where: { slug } }) : null) ??
        (await prisma.blog.findFirst({
          where: { titleEn: { equals: titleEn, mode: "insensitive" } },
        }));

      const featured = await resolveImportMedia({
        url: cell(row, "featuredImageUrl"),
        publicId: cell(row, "featuredImagePublicId"),
        base64: cell(row, "featuredImageBase64"),
        folder: CLOUDINARY_FOLDERS.BLOG_IMAGES,
        existing: existing
          ? {
              url: existing.featuredImageUrl,
              publicId: existing.featuredImagePublicId,
            }
          : null,
      });

      const hasAttachmentInput =
        Boolean(cell(row, "attachmentUrl")) ||
        Boolean(cell(row, "attachmentPublicId")) ||
        Boolean(cell(row, "attachmentBase64"));

      let attachmentUrl = existing?.attachmentUrl ?? null;
      let attachmentPublicId = existing?.attachmentPublicId ?? null;
      let attachmentFormat = cell(row, "attachmentFormat") || existing?.attachmentFormat || null;
      let attachmentName = cell(row, "attachmentName") || existing?.attachmentName || null;

      if (hasAttachmentInput) {
        const attachment = await resolveImportMedia({
          url: cell(row, "attachmentUrl"),
          publicId: cell(row, "attachmentPublicId"),
          base64: cell(row, "attachmentBase64"),
          folder: CLOUDINARY_FOLDERS.BLOG_ATTACHMENTS,
          existing:
            existing?.attachmentUrl && existing.attachmentPublicId
              ? {
                  url: existing.attachmentUrl,
                  publicId: existing.attachmentPublicId,
                }
              : null,
          resourceType: "raw",
        });
        if (attachment.publicId !== "import-placeholder") {
          attachmentUrl = attachment.url;
          attachmentPublicId = attachment.publicId;
        }
      }

      const publishedAtRaw = cell(row, "publishedAt");
      const publishedAt = publishedAtRaw
        ? new Date(publishedAtRaw)
        : existing?.publishedAt ?? new Date();
      const isPublished = cellBool(row, "isPublished", existing?.isPublished ?? true);
      const readingTimeMinutes =
        cellInt(row, "readingTimeMinutes", 0) ||
        calculateReadingTime(`${contentEn} ${contentAr}`);

      if (existing) {
        const nextSlug = slug
          ? slug
          : await resolveUniqueSlugWithExclude(
              titleEn,
              async () =>
                (await prisma.blog.findMany({ select: { slug: true } })).map((r) => r.slug),
              existing.slug,
            );

        await prisma.blog.update({
          where: { id: existing.id },
          data: {
            slug: nextSlug,
            authorName,
            publishedAt,
            isPublished,
            readingTimeMinutes,
            titleEn,
            titleAr,
            contentEn,
            contentAr,
            featuredImageUrl: featured.url,
            featuredImagePublicId: featured.publicId,
            attachmentUrl,
            attachmentPublicId,
            attachmentFormat,
            attachmentName,
            categoryId,
          },
        });
        counts.updated += 1;
      } else {
        const nextSlug =
          slug ||
          (await resolveUniqueSlug(titleEn, async () =>
            (await prisma.blog.findMany({ select: { slug: true } })).map((r) => r.slug),
          ));

        await prisma.blog.create({
          data: {
            ...(id ? { id } : {}),
            slug: nextSlug,
            authorName,
            publishedAt,
            isPublished,
            readingTimeMinutes,
            titleEn,
            titleAr,
            contentEn,
            contentAr,
            featuredImageUrl: featured.url,
            featuredImagePublicId: featured.publicId,
            attachmentUrl,
            attachmentPublicId,
            attachmentFormat,
            attachmentName,
            categoryId,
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
