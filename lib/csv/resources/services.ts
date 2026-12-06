import { cell, cellJson } from "@/lib/csv/auth";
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
  "categoryId",
  "categorySlug",
  "categoryNameEn",
  "nameEn",
  "nameAr",
  "heroTitleEn",
  "heroTitleAr",
  "heroDescriptionEn",
  "heroDescriptionAr",
  "overviewTitleEn",
  "overviewTitleAr",
  "overviewDescriptionEn",
  "overviewDescriptionAr",
  "overviewImageUrl",
  "overviewImagePublicId",
  "overviewImageBase64",
  "strategicBenefitsImageUrl",
  "strategicBenefitsImagePublicId",
  "strategicBenefitsImageBase64",
  "strategicBenefits",
  "createdAt",
  "updatedAt",
] as const;

type BenefitInput = {
  icon?: string;
  titleEn?: string;
  titleAr?: string;
  descriptionEn?: string;
  descriptionAr?: string;
  sortOrder?: number;
};

async function resolveCategoryId(row: Record<string, string>) {
  const categoryId = cell(row, "categoryId");
  const categorySlug = cell(row, "categorySlug");
  const categoryNameEn = cell(row, "categoryNameEn");

  if (categoryId) {
    const byId = await prisma.serviceCategory.findUnique({ where: { id: categoryId } });
    if (byId) return byId.id;
  }
  if (categorySlug) {
    const bySlug = await prisma.serviceCategory.findUnique({
      where: { slug: categorySlug },
    });
    if (bySlug) return bySlug.id;
  }
  if (categoryNameEn) {
    const byName = await prisma.serviceCategory.findFirst({
      where: { nameEn: { equals: categoryNameEn, mode: "insensitive" } },
    });
    if (byName) return byName.id;
  }
  return null;
}

export async function exportServicesCsv(): Promise<string> {
  const items = await prisma.service.findMany({
    include: {
      category: { select: { id: true, slug: true, nameEn: true } },
      strategicBenefits: { orderBy: { sortOrder: "asc" } },
    },
    orderBy: { createdAt: "asc" },
  });

  return encodeCsv(
    [...HEADERS],
    items.map((item) => ({
      id: item.id,
      slug: item.slug,
      categoryId: item.categoryId,
      categorySlug: item.category.slug,
      categoryNameEn: item.category.nameEn,
      nameEn: item.nameEn,
      nameAr: item.nameAr,
      heroTitleEn: item.heroTitleEn,
      heroTitleAr: item.heroTitleAr,
      heroDescriptionEn: item.heroDescriptionEn,
      heroDescriptionAr: item.heroDescriptionAr,
      overviewTitleEn: item.overviewTitleEn,
      overviewTitleAr: item.overviewTitleAr,
      overviewDescriptionEn: item.overviewDescriptionEn,
      overviewDescriptionAr: item.overviewDescriptionAr,
      overviewImageUrl: item.overviewImageUrl,
      overviewImagePublicId: item.overviewImagePublicId,
      overviewImageBase64: "",
      strategicBenefitsImageUrl: item.strategicBenefitsImageUrl,
      strategicBenefitsImagePublicId: item.strategicBenefitsImagePublicId,
      strategicBenefitsImageBase64: "",
      strategicBenefits: item.strategicBenefits.map((benefit) => ({
        icon: benefit.icon,
        titleEn: benefit.titleEn,
        titleAr: benefit.titleAr,
        descriptionEn: benefit.descriptionEn,
        descriptionAr: benefit.descriptionAr,
        sortOrder: benefit.sortOrder,
      })),
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    })),
  );
}

export async function importServicesCsv(csvText: string): Promise<CsvImportResult> {
  const rows = parseCsv(csvText);
  const counts = emptyImportCounts();

  for (const [index, row] of rows.entries()) {
    const rowLabel = `Row ${index + 2}`;
    try {
      const id = cell(row, "id");
      const slug = cell(row, "slug");
      const nameEn = cell(row, "nameEn");
      const nameAr = cell(row, "nameAr");
      const heroTitleEn = cell(row, "heroTitleEn") || nameEn;
      const heroTitleAr = cell(row, "heroTitleAr") || nameAr;
      const heroDescriptionEn = cell(row, "heroDescriptionEn");
      const heroDescriptionAr = cell(row, "heroDescriptionAr");
      const overviewTitleEn = cell(row, "overviewTitleEn") || nameEn;
      const overviewTitleAr = cell(row, "overviewTitleAr") || nameAr;
      const overviewDescriptionEn = cell(row, "overviewDescriptionEn");
      const overviewDescriptionAr = cell(row, "overviewDescriptionAr");

      if (
        !nameEn ||
        !nameAr ||
        !heroDescriptionEn ||
        !heroDescriptionAr ||
        !overviewDescriptionEn ||
        !overviewDescriptionAr
      ) {
        counts.skipped += 1;
        counts.errors.push(`${rowLabel}: required service fields are missing`);
        continue;
      }

      const categoryId = await resolveCategoryId(row);
      if (!categoryId) {
        counts.skipped += 1;
        counts.errors.push(`${rowLabel}: service category not found`);
        continue;
      }

      const existing =
        (id ? await prisma.service.findUnique({ where: { id } }) : null) ??
        (slug ? await prisma.service.findUnique({ where: { slug } }) : null) ??
        (await prisma.service.findFirst({
          where: { nameEn: { equals: nameEn, mode: "insensitive" } },
        }));

      const overviewImage = await resolveImportMedia({
        url: cell(row, "overviewImageUrl"),
        publicId: cell(row, "overviewImagePublicId"),
        base64: cell(row, "overviewImageBase64"),
        folder: CLOUDINARY_FOLDERS.SERVICE_IMAGES,
        existing: existing
          ? {
              url: existing.overviewImageUrl,
              publicId: existing.overviewImagePublicId,
            }
          : null,
      });

      const benefitsImage = await resolveImportMedia({
        url: cell(row, "strategicBenefitsImageUrl"),
        publicId: cell(row, "strategicBenefitsImagePublicId"),
        base64: cell(row, "strategicBenefitsImageBase64"),
        folder: CLOUDINARY_FOLDERS.SERVICE_IMAGES,
        existing: existing
          ? {
              url: existing.strategicBenefitsImageUrl,
              publicId: existing.strategicBenefitsImagePublicId,
            }
          : null,
      });

      const benefits = cellJson<BenefitInput[]>(row, "strategicBenefits", []).filter(
        (benefit) =>
          benefit.titleEn &&
          benefit.titleAr &&
          benefit.descriptionEn &&
          benefit.descriptionAr,
      );

      const nextSlug = existing
        ? slug ||
          (await resolveUniqueSlugWithExclude(
            nameEn,
            async () =>
              (await prisma.service.findMany({ select: { slug: true } })).map((r) => r.slug),
            existing.slug,
          ))
        : slug ||
          (await resolveUniqueSlug(nameEn, async () =>
            (await prisma.service.findMany({ select: { slug: true } })).map((r) => r.slug),
          ));

      const serviceData = {
        slug: nextSlug,
        categoryId,
        nameEn,
        nameAr,
        heroTitleEn,
        heroTitleAr,
        heroDescriptionEn,
        heroDescriptionAr,
        overviewTitleEn,
        overviewTitleAr,
        overviewDescriptionEn,
        overviewDescriptionAr,
        overviewImageUrl: overviewImage.url,
        overviewImagePublicId: overviewImage.publicId,
        strategicBenefitsImageUrl: benefitsImage.url,
        strategicBenefitsImagePublicId: benefitsImage.publicId,
      };

      if (existing) {
        await prisma.$transaction(async (tx) => {
          await tx.service.update({
            where: { id: existing.id },
            data: serviceData,
          });

          if (benefits.length > 0) {
            await tx.serviceStrategicBenefit.deleteMany({
              where: { serviceId: existing.id },
            });
            await tx.serviceStrategicBenefit.createMany({
              data: benefits.map((benefit, benefitIndex) => ({
                serviceId: existing.id,
                icon: benefit.icon || "mdi:check-circle-outline",
                titleEn: benefit.titleEn!,
                titleAr: benefit.titleAr!,
                descriptionEn: benefit.descriptionEn!,
                descriptionAr: benefit.descriptionAr!,
                sortOrder: benefit.sortOrder ?? benefitIndex,
              })),
            });
          }
        });
        counts.updated += 1;
      } else {
        const created = await prisma.service.create({
          data: {
            ...(id ? { id } : {}),
            ...serviceData,
            strategicBenefits:
              benefits.length > 0
                ? {
                    create: benefits.map((benefit, benefitIndex) => ({
                      icon: benefit.icon || "mdi:check-circle-outline",
                      titleEn: benefit.titleEn!,
                      titleAr: benefit.titleAr!,
                      descriptionEn: benefit.descriptionEn!,
                      descriptionAr: benefit.descriptionAr!,
                      sortOrder: benefit.sortOrder ?? benefitIndex,
                    })),
                  }
                : {
                    create: [
                      {
                        icon: "mdi:check-circle-outline",
                        titleEn: "Benefit",
                        titleAr: "ميزة",
                        descriptionEn: "Imported placeholder benefit",
                        descriptionAr: "ميزة مستوردة مؤقتة",
                        sortOrder: 0,
                      },
                    ],
                  },
          },
        });
        void created;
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
