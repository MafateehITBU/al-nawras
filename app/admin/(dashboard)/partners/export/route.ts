import { handleCsvExport } from "@/lib/csv/export-route";
import { exportPartnersCsv } from "@/lib/csv/resources/partners";
import { Permission } from "@prisma/client";

export async function GET() {
  return handleCsvExport(
    Permission.MANAGE_WEBSITE_SETTINGS,
    "partners",
    exportPartnersCsv,
  );
}
