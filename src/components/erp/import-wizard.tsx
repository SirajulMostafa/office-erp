"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Papa from "papaparse";
import { Upload, FileText, Loader2, CheckCircle, AlertCircle, Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Row { [k: string]: unknown }

export function ImportWizard({ moduleKey, onClose }: { moduleKey: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [rows, setRows] = React.useState<Row[]>([]);
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [step, setStep] = React.useState<"upload" | "map" | "preview" | "done">("upload");

  const cols = useQuery({
    queryKey: ["columns", moduleKey],
    queryFn: async () => { const r = await fetch(`/api/columns?module=${moduleKey}`); return r.json(); },
  });
  const moduleColumns = cols.data?.columns ?? [];
  const moduleMeta = cols.data?.module ?? null;
  const [mapping, setMapping] = React.useState<Record<string, string>>({});

  function handleFile(file: File) {
    setFileName(file.name);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (result) => {
        const rs = (result.data as Row[]).filter((r) => Object.values(r).some((v) => v !== "" && v !== null));
        setRows(rs);
        setHeaders(result.meta.fields ?? []);
        const auto: Record<string, string> = {};
        for (const h of result.meta.fields ?? []) {
          const exact = moduleColumns.find((c: any) => c.key === h);
          const byLabel = moduleColumns.find((c: any) => c.label.toLowerCase() === h.toLowerCase());
          if (exact) auto[h] = exact.key;
          else if (byLabel) auto[h] = byLabel.key;
          else auto[h] = "__skip__";
        }
        setMapping(auto);
        setStep("map");
      },
      error: (err) => toast.error("CSV parse failed", { description: String(err) }),
    });
  }

  const importMut = useMutation({
    mutationFn: async (args: { dryRun: boolean }) => {
      const r = await fetch(`/api/import/${moduleKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, dryRun: args.dryRun, columnMapping: Object.fromEntries(Object.entries(mapping).filter(([, v]) => v !== "__skip__")) }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Import failed");
      return data;
    },
    onSuccess: (data) => {
      toast.success(
        data.result.dryRun ? `Dry-run complete — ${data.result.importedRows}/${data.result.totalRows} rows would import.` : `Imported ${data.result.importedRows}/${data.result.totalRows} rows.`,
        { description: data.result.errorRows > 0 ? `${data.result.errorRows} row(s) had errors — see preview.` : undefined },
      );
      setStep("done");
      if (!data.result.dryRun) { qc.invalidateQueries({ queryKey: ["module-data", moduleKey] }); }
    },
    onError: (e) => toast.error("Import failed", { description: String(e) }),
  });

  const mappedCount = Object.values(mapping).filter((v) => v !== "__skip__").length;
  const unmappedHeaders = headers.filter((h) => mapping[h] === "__skip__");

  return (
    <Card className="w-full max-w-3xl mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Upload className="size-4" /> Import CSV — {moduleMeta?.name ?? moduleKey}</CardTitle>
        <CardDescription>Upload a CSV with column headers matching the module&apos;s column labels (case-insensitive). The wizard auto-maps headers; you can adjust before running the import. Dry-run validates without writing.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {step === "upload" && (
          <div className="space-y-3">
            <Label htmlFor="csv-file">CSV file</Label>
            <input id="csv-file" type="file" accept=".csv,text/csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} className="text-sm" />
            <p className="text-[11px] text-muted-foreground">Tip: export the current list via the Export button to get a CSV with the right header names, edit it offline, then re-import.</p>
            <Button variant="outline" size="sm" asChild><a href={`/api/export/${moduleKey}?format=csv`} download><Download className="size-3.5 mr-1.5" /> Download current list as a template</a></Button>
          </div>
        )}

        {step !== "upload" && (
          <div className="flex items-center gap-2 text-sm"><FileText className="size-4" /><strong>{fileName}</strong><span className="text-muted-foreground">· {rows.length} row(s) · {headers.length} column(s)</span></div>
        )}

        {step === "map" && (
          <div className="space-y-3">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Column mapping ({mappedCount} / {headers.length} mapped)</div>
            <div className="space-y-1.5 max-h-[280px] overflow-y-auto border rounded-md p-2">
              {headers.map((h) => {
                const sample = rows.slice(0, 3).map((r) => r[h]).filter((v) => v !== "" && v !== null).join(", ");
                return (
                  <div key={h} className="grid grid-cols-[1fr_auto] items-center gap-2 py-1">
                    <div className="min-w-0"><div className="text-sm font-medium truncate">{h}</div><div className="text-[11px] text-muted-foreground truncate">e.g. {sample || "(empty)"}</div></div>
                    <Select value={mapping[h] ?? "__skip__"} onValueChange={(v) => setMapping((m) => ({ ...m, [h]: v }))}><SelectTrigger className="w-[220px] h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="__skip__">— Skip —</SelectItem>{moduleColumns.map((c: any) => (<SelectItem key={c.key} value={c.key}>{c.label} ({c.type})</SelectItem>))}</SelectContent></Select>
                  </div>
                );
              })}
            </div>
            {unmappedHeaders.length > 0 && (
              <div className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5"><AlertCircle className="size-3.5" />{unmappedHeaders.length} header(s) will be skipped: {unmappedHeaders.join(", ")}</div>
            )}
          </div>
        )}

        {step === "done" && importMut.data && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm"><CheckCircle className="size-4 text-emerald-600" /><strong>{importMut.data.result.dryRun ? `Dry-run OK: ${importMut.data.result.importedRows}/${importMut.data.result.totalRows} rows would import.` : `Imported ${importMut.data.result.importedRows}/${importMut.data.result.totalRows} rows.`}</strong></div>
            {importMut.data.result.errorRows > 0 && (
              <div className="border rounded-md overflow-y-auto max-h-[240px]">
                <div className="bg-rose-50 dark:bg-rose-950/30 p-2 text-xs font-medium text-rose-700 dark:text-rose-300">{importMut.data.result.errorRows} row(s) had errors:</div>
                <ul className="text-xs">{importMut.data.result.errors.slice(0, 50).map((e: any, i: number) => (<li key={i} className="border-t px-2 py-1.5"><strong>Row {e.row}:</strong> {e.message}</li>))}</ul>
              </div>
            )}
          </div>
        )}
      </CardContent>
      <CardFooter className="gap-2 justify-between flex-wrap">
        <Button variant="ghost" onClick={onClose} disabled={importMut.isPending}>Close</Button>
        {step === "map" && (
          <div className="flex gap-2">
            <Button variant="outline" disabled={importMut.isPending || mappedCount === 0} onClick={() => importMut.mutate({ dryRun: true })}>{importMut.isPending ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : null}Dry-run</Button>
            <Button disabled={importMut.isPending || mappedCount === 0} onClick={() => { if (rows.length > 0 && !confirm(`Import ${rows.length} row(s) into ${moduleKey}? This cannot be undone.`)) return; importMut.mutate({ dryRun: false }); }}>{importMut.isPending ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <Upload className="size-4 mr-1.5" />}Import {rows.length} row(s)</Button>
          </div>
        )}
        {step === "done" && importMut.data?.result?.errorRows === 0 && (<Button onClick={onClose}>Done</Button>)}
        {step === "done" && importMut.data?.result?.errorRows > 0 && (<Button variant="outline" onClick={() => setStep("map")}>Re-map & retry</Button>)}
      </CardFooter>
    </Card>
  );
}
