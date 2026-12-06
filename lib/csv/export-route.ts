import { ForbiddenError, UnauthorizedError } from "@/lib/api/errors";
import { requirePermission } from "@/lib/authorization/guards";
import { csvDownloadResponse } from "@/lib/csv/response";
import type { Permission } from "@prisma/client";

export async function handleCsvExport(
  permission: Permission,
  resource: string,
  exporter: () => Promise<string>,
): Promise<Response> {
  try {
    await requirePermission(permission);
    const csv = await exporter();
    return csvDownloadResponse(resource, csv);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return Response.json(
        { success: false, error: { code: "UNAUTHORIZED", message: error.message } },
        { status: 401 },
      );
    }
    if (error instanceof ForbiddenError) {
      return Response.json(
        { success: false, error: { code: "FORBIDDEN", message: error.message } },
        { status: 403 },
      );
    }
    console.error("[csv export]", error);
    return Response.json(
      {
        success: false,
        error: { code: "EXPORT_FAILED", message: "Failed to export CSV" },
      },
      { status: 500 },
    );
  }
}
