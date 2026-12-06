"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { notify } from "@/lib/utils/notify";
import { Download, Upload } from "lucide-react";
import { useRef, useTransition } from "react";

type ImportActionResult = {
  ok: boolean;
  message: string;
};

export function CsvImportExport({
  exportHref,
  importAction,
  onImported,
}: {
  exportHref: string;
  importAction: (formData: FormData) => Promise<ImportActionResult>;
  onImported?: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={exportHref}
        className={cn(
          "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-dashboard-border bg-dashboard-surface px-3 text-xs font-medium text-dashboard-text transition-colors hover:bg-dashboard-bg focus-ring",
        )}
      >
        <Download className="size-4" />
        Export
      </a>

      <form
        className="flex flex-wrap items-center gap-2"
        action={(formData) => {
          startTransition(async () => {
            const result = await importAction(formData);
            if (result.ok) {
              notify.success(result.message);
              onImported?.();
            } else {
              notify.error(result.message);
            }
            if (fileInputRef.current) {
              fileInputRef.current.value = "";
            }
          });
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          name="file"
          accept=".csv,text/csv"
          required
          className="max-w-[14rem] text-sm text-dashboard-text-muted file:me-2 file:rounded-md file:border-0 file:bg-dashboard-bg file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-dashboard-text"
        />
        <Button type="submit" variant="outline" size="sm" loading={pending}>
          <Upload className="size-4" />
          Import
        </Button>
      </form>
    </div>
  );
}
