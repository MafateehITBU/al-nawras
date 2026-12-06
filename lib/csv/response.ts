import { csvExportFilename } from "@/lib/csv/filename";

export function csvDownloadResponse(
  resource: string,
  csv: string,
): Response {
  const filename = csvExportFilename(resource);
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
