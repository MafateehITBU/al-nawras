import { handleCsvExport } from "@/lib/csv/export-route";
import { exportBlogsCsv } from "@/lib/csv/resources/blogs";
import { Permission } from "@prisma/client";

export async function GET() {
  return handleCsvExport(Permission.MANAGE_BLOGS, "blogs", exportBlogsCsv);
}
