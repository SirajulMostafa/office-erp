// POST /api/import/[moduleKey]
//   body: { rows: Record<string,unknown>[], dryRun?: boolean, columnMapping?: Record<string,string> }
//   -> Validates + bulk-creates rows in the given module. Returns per-row
//      errors + an aggregate report. Writes a CsvImportJob record.
//
// The `columnMapping` is the mapping from incoming CSV header → module
// column key. The frontend computes it from the user's preview step.
//
// We cap the import at 5,000 rows per request to keep the SQLite
// transaction reasonable.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getModuleByKey } from "@/lib/modules-registry";
import { getColumnsForModule } from "@/lib/columns-registry";
import { createRow, validateRow } from "@/lib/crud";
import { can, denyReason } from "@/lib/permissions";
import { db } from "@/lib/db";

const MAX_ROWS_PER_REQUEST = 5000;

type ImportError = { row: number; message: string };
type ImportResult = {
  totalRows: number;
  importedRows: number;
  errorRows: number;
  errors: ImportError[];
  dryRun: boolean;
};

export async function POST(
  req: Request,
  { params }: { params: Promise<{ moduleKey: string }> },
) {
  const { moduleKey } = await params;
  if (!getModuleByKey(moduleKey)) {
    return NextResponse.json({ error: "unknown module" }, { status: 404 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!can(user.role, "create", moduleKey)) {
    return NextResponse.json(
      { error: "access denied", reason: denyReason(user.role, "create", moduleKey) },
      { status: 403 },
    );
  }

  const body = (await req.json().catch(() => null)) as {
    rows?: Record<string, unknown>[];
    dryRun?: boolean;
    columnMapping?: Record<string, string>;
  } | null;
  if (!body?.rows || !Array.isArray(body.rows)) {
    return NextResponse.json({ error: "missing `rows` array" }, { status: 400 });
  }
  if (body.rows.length > MAX_ROWS_PER_REQUEST) {
    return NextResponse.json(
      { error: `too many rows — limit is ${MAX_ROWS_PER_REQUEST}. Split the file.` },
      { status: 400 },
    );
  }

  const dryRun = body.dryRun === true;
  const columnMapping = body.columnMapping ?? {};
  const columns = getColumnsForModule(moduleKey);
  const colByKey = new Map(columns.map((c) => [c.key, c]));
  const colByLabel = new Map(columns.map((c) => [c.label.toLowerCase(), c]));

  const result: ImportResult = {
    totalRows: body.rows.length,
    importedRows: 0,
    errorRows: 0,
    errors: [],
    dryRun,
  };

  // Apply column mapping: each incoming row's keys may be CSV headers, not
  // module column keys. We translate them to module column keys here.
  function translateRow(incoming: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(incoming)) {
      // 1. Explicit mapping from the user.
      if (columnMapping[k]) {
        out[columnMapping[k]] = v;
        continue;
      }
      // 2. Already a module key.
      if (colByKey.has(k)) {
        out[k] = v;
        continue;
      }
      // 3. Match by label.
      const byLabel = colByLabel.get(k.toLowerCase());
      if (byLabel) {
        out[byLabel.key] = v;
        continue;
      }
      // 4. Unknown header — drop. (The preview UI warns about these.)
    }
    return out;
  }

  // Coerce values per type so a CSV "true"/"FALSE"/"1" becomes a proper bool,
  // "1,200.50" → 1200.50, "2024-01-15" stays a date string.
  function coerceRow(row: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      const col = colByKey.get(k);
      if (!col) {
        out[k] = v;
        continue;
      }
      if (v === null || v === undefined || v === "") {
        out[k] = v;
        continue;
      }
      const s = String(v).trim();
      switch (col.type) {
        case "currency":
        case "number": {
          // Strip thousands separators (comma) — handle both 1,200.50 and 1200.50
          const n = Number(s.replace(/,/g, ""));
          out[k] = isNaN(n) ? s : n;
          break;
        }
        case "bool": {
          const lc = s.toLowerCase();
          out[k] = (lc === "true" || lc === "yes" || lc === "1" || lc === "y");
          break;
        }
        case "date": {
          // Keep as ISO yyyy-mm-dd; the CRUD layer validates + normalises.
          out[k] = s;
          break;
        }
        default:
          out[k] = s;
      }
    }
    return out;
  }

  // Import the rows. If dryRun, don't write to the DB but still run
  // validation + report errors.
  for (let i = 0; i < body.rows.length; i++) {
    const raw = body.rows[i];
    const translated = translateRow(raw);
    const coerced = coerceRow(translated);
    const errors = validateRow(moduleKey, coerced, columns, "create");
    if (errors) {
      result.errorRows++;
      result.errors.push({ row: i + 1, message: Object.values(errors).join("; ") });
      continue;
    }
    if (dryRun) {
      result.importedRows++;
      continue;
    }
    try {
      await createRow(moduleKey, coerced, user.id);
      result.importedRows++;
    } catch (e) {
      result.errorRows++;
      result.errors.push({
        row: i + 1,
        message: e instanceof Error ? e.message : "Unknown error",
      });
    }
  }

  // Record the import job (even for dry runs, so the user can see what they
  // previewed — useful when re-importing after fixes).
  const job = await db.csvImportJob.create({
    data: {
      userId: user.id,
      moduleKey,
      fileName: "upload.csv",  // frontend can override this in a follow-up
      fileType: "csv",
      totalRows: result.totalRows,
      importedRows: result.importedRows,
      errorRows: result.errorRows,
      errors: result.errors.length > 0 ? JSON.stringify(result.errors.slice(0, 50)) : null,
      dryRun,
      status: dryRun ? "DRY_RUN" : (result.errorRows === 0 ? "DONE" : "DONE"),
    },
  });

  // Audit-log the bulk import.
  await db.auditLog.create({
    data: {
      userId: user.id,
      action: dryRun ? "csv_import_preview" : "csv_import",
      entity: `module:${moduleKey}`,
      entityId: job.id,
      after: JSON.stringify({ total: result.totalRows, ok: result.importedRows, err: result.errorRows }),
    },
  });

  return NextResponse.json({ ok: true, job, result });
}
