export interface CsvImportCounts {
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
}

export interface CsvImportResult {
  ok: boolean;
  message: string;
  counts: CsvImportCounts;
}

export function emptyImportCounts(): CsvImportCounts {
  return { created: 0, updated: 0, skipped: 0, errors: [] };
}

export function formatImportResult(counts: CsvImportCounts): CsvImportResult {
  const parts = [
    `Created ${counts.created}`,
    `updated ${counts.updated}`,
    `skipped ${counts.skipped}`,
  ];

  if (counts.errors.length > 0) {
    parts.push(`${counts.errors.length} error${counts.errors.length === 1 ? "" : "s"}`);
  }

  const summary = parts.join(", ");
  const detail =
    counts.errors.length > 0
      ? `${summary}. ${counts.errors.slice(0, 5).join(" | ")}`
      : `${summary}.`;

  return {
    ok: counts.errors.length === 0 || counts.created + counts.updated > 0,
    message: detail,
    counts,
  };
}
