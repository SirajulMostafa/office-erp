"use client";

import * as React from "react";
import { toast } from "sonner";
import { Plus, Pencil, AlertCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import type { ColumnMeta, ColumnType } from "@/lib/types";

export type FormMode = "create" | "edit";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: FormMode;
  moduleKey: string;
  moduleName: string;
  /** Visible + custom columns the user can edit. Custom (formula) columns are read-only. */
  columns: ColumnMeta[];
  /** The row being edited (for edit mode), or null for create mode. */
  row: Record<string, unknown> | null;
  onSubmit: (values: Record<string, unknown>) => Promise<void>;
  submitting?: boolean;
}

// Per-type sensible defaults for new rows.
function defaultForType(type: ColumnType): unknown {
  switch (type) {
    case "string": return "";
    case "number": return 0;
    case "currency": return 0;
    case "date": return new Date().toISOString().slice(0, 10);
    case "bool": return true;
    case "enum": return "";
  }
}

// Common enum option sets — keyed by column key (since the registry doesn't
// carry an option list yet). Falls back to a free-text input if no preset.
const ENUM_OPTIONS: Record<string, string[]> = {
  // Employees
  status: ["ACTIVE", "ON_LEAVE", "PROBATION", "INACTIVE"],
  department: ["Engineering", "Product", "Design", "QA", "Operations", "Finance", "HR", "Sales", "Marketing", "Admin"],
  // Clients (also uses status)
  // Projects
  billingModel: ["FixedBid", "T&M", "Retainer", "Internal"],
  // Tasks
  priority: ["Low", "Medium", "High", "Critical"],
  // Timesheets (also uses status)
  // Default unseeded module enums
  category: ["General", "Operations", "Compliance", "Reporting", "Engineering"],
};

// Columns the user shouldn't edit directly in the form — auto-generated or
// formula-driven.
const READ_ONLY_KEYS = new Set([
  "recordId", "createdAt", "updatedAt", "_rowId", "_isUserRow", "_isSample",
]);

function isFormable(col: ColumnMeta): boolean {
  if (READ_ONLY_KEYS.has(col.key)) return false;
  if (col.custom) return false; // custom formula columns are computed, not edited
  return true;
}

export function DynamicForm({
  open,
  onOpenChange,
  mode,
  moduleKey: _moduleKey,
  moduleName,
  columns,
  row,
  onSubmit,
  submitting,
}: Props) {
  // Build the initial values from the row (edit) or from defaults (create).
  const formable = React.useMemo(() => columns.filter(isFormable), [columns]);
  const initialValues = React.useMemo(() => {
    const v: Record<string, unknown> = {};
    for (const c of formable) {
      v[c.key] = row && row[c.key] !== undefined && row[c.key] !== null
        ? row[c.key]
        : defaultForType(c.type);
    }
    return v;
  }, [formable, row]);

  const [values, setValues] = React.useState<Record<string, unknown>>(initialValues);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  // Re-sync when the dialog opens or the row changes.
  React.useEffect(() => {
    if (open) {
      setValues(initialValues);
      setErrors({});
    }
  }, [open, initialValues]);

  function setField(key: string, value: unknown) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function validate(): boolean {
    const e: Record<string, string> = {};
    for (const c of formable) {
      const v = values[c.key];
      // Required fields per type (registry doesn't mark required; we treat
      // string columns that are empty as warnings rather than blockers, but
      // dates and currency must be parseable).
      if (c.type === "date" && v) {
        if (isNaN(new Date(String(v)).getTime())) {
          e[c.key] = "Invalid date";
        }
      }
      if (c.type === "currency" || c.type === "number") {
        if (v !== "" && v !== null && v !== undefined && isNaN(Number(v))) {
          e[c.key] = "Must be a number";
        }
      }
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;
    // Strip empty strings from the payload so Prisma defaults apply.
    const cleaned: Record<string, unknown> = {};
    for (const c of formable) {
      const v = values[c.key];
      if (v !== "" && v !== undefined && v !== null) cleaned[c.key] = v;
    }
    await onSubmit(cleaned);
  }

  // Group formable columns into a 2-col grid (single-col on mobile).
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[640px] max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {mode === "create" ? <Plus className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
            {mode === "create" ? "New" : "Edit"} — {moduleName}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Fill in the fields below. Custom formula columns (if any) are computed automatically — you'll see them in the table."
              : "Update the fields below. Changes are audited and persisted per your user."}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 min-h-0 -mx-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 px-1 py-1">
            {formable.map((col) => (
              <FieldCell
                key={col.key}
                col={col}
                value={values[col.key]}
                error={errors[col.key]}
                onChange={(v) => setField(col.key, v)}
              />
            ))}
            {formable.length === 0 && (
              <div className="col-span-2 text-sm text-muted-foreground p-4 text-center">
                No editable columns. Custom formula columns can be configured via the
                "Customize columns" dialog.
              </div>
            )}
          </div>
        </ScrollArea>

        {Object.keys(errors).length > 0 && (
          <div className="text-xs text-destructive flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5" /> Please fix the highlighted fields.
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={submitting}>
            {mode === "create" ? "Create row" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FieldCell({
  col, value, error, onChange,
}: {
  col: ColumnMeta;
  value: unknown;
  error?: string;
  onChange: (v: unknown) => void;
}) {
  const labelEl = (
    <Label htmlFor={`f-${col.key}`} className="text-xs flex items-center gap-1.5">
      {col.label}
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
        {col.type}
      </span>
    </Label>
  );

  let input: React.ReactNode;
  const enumOpts = ENUM_OPTIONS[col.key];
  const isEnumWithOpts = col.type === "enum" && enumOpts;

  if (col.type === "bool") {
    input = (
      <div className="flex items-center gap-2 h-9">
        <Switch
          id={`f-${col.key}`}
          checked={Boolean(value)}
          onCheckedChange={(c) => onChange(c)}
        />
        <span className="text-xs text-muted-foreground">{value ? "Yes" : "No"}</span>
      </div>
    );
  } else if (col.type === "date") {
    input = (
      <Input
        id={`f-${col.key}`}
        type="date"
        value={value ? String(value).slice(0, 10) : ""}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 text-sm"
      />
    );
  } else if (col.type === "number" || col.type === "currency") {
    input = (
      <Input
        id={`f-${col.key}`}
        type="number"
        inputMode="decimal"
        value={value === null || value === undefined ? "" : String(value)}
        onChange={(e) => onChange(e.target.value)}
        placeholder={col.type === "currency" ? "0.00" : "0"}
        className="h-9 text-sm tabular-nums"
      />
    );
  } else if (isEnumWithOpts) {
    input = (
      <Select value={String(value ?? "")} onValueChange={(v) => onChange(v)}>
        <SelectTrigger id={`f-${col.key}`} className="h-9 text-sm">
          <SelectValue placeholder="Select…" />
        </SelectTrigger>
        <SelectContent>
          {enumOpts.map((o) => (
            <SelectItem key={o} value={o} className="text-xs">
              {o.replace(/_/g, " ")}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  } else if (col.key === "notes" || col.key === "description") {
    input = (
      <Textarea
        id={`f-${col.key}`}
        value={String(value ?? "")}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Notes…"
        className="text-sm min-h-[60px]"
      />
    );
  } else {
    input = (
      <Input
        id={`f-${col.key}`}
        type="text"
        value={String(value ?? "")}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`${col.label}…`}
        className="h-9 text-sm"
      />
    );
  }

  return (
    <div className={cn("flex flex-col gap-1.5", (col.key === "notes" || col.key === "description") && "sm:col-span-2")}>
      {labelEl}
      {input}
      {error && <span className="text-[10px] text-destructive">{error}</span>}
    </div>
  );
}
