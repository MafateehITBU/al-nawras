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
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();

  function runImport(formData: FormData) {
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
  }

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
        ref={formRef}
        className="contents"
        action={runImport}
        onChange={(event) => {
          const input = event.target;
          if (
            input instanceof HTMLInputElement &&
            input.type === "file" &&
            input.files?.length
          ) {
            formRef.current?.requestSubmit();
          }
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          name="file"
          accept=".csv,text/csv"
          required
          className="sr-only"
          tabIndex={-1}
          aria-hidden
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={pending}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="size-4" />
          Import
        </Button>
      </form>
    </div>
  );
}
