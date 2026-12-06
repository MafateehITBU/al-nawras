import { handleCsvExport } from "@/lib/csv/export-route";
import { exportServiceCategoriesCsv } from "@/lib/csv/resources/service-categories";
import { Permission } from "@prisma/client";

export async function GET() {
  return handleCsvExport(
    Permission.MANAGE_SERVICES,
    "service-categories",
    exportServiceCategoriesCsv,
  );
}
