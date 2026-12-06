import { handleCsvExport } from "@/lib/csv/export-route";
import { exportBlogCategoriesCsv } from "@/lib/csv/resources/blog-categories";
import { Permission } from "@prisma/client";

export async function GET() {
  return handleCsvExport(
    Permission.MANAGE_BLOGS,
    "blog-categories",
    exportBlogCategoriesCsv,
  );
}
