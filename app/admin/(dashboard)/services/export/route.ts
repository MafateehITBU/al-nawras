import { handleCsvExport } from "@/lib/csv/export-route";
import { exportServicesCsv } from "@/lib/csv/resources/services";
import { Permission } from "@prisma/client";

export async function GET() {
  return handleCsvExport(Permission.MANAGE_SERVICES, "services", exportServicesCsv);
}
