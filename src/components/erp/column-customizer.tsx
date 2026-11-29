"use client";

import * as React from "react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  GripVertical, Eye, EyeOff, Pin, PinOff, RotateCcw, Save, Search,
  Plus, Trash2, Pencil, Star, StarOff, Bookmark, Layers, FunctionSquare,
  Check, X, AlertCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Tabs, TabsList, TabsTrigger, TabsContent,
} from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { makeCustomColumnKey } from "@/lib/columns-registry";
import { validateFormula, formulaRefs, evalFormula } from "@/lib/formula";
import type { ColumnMeta, CustomColumnDef, UserViewConfig, PinSide, ViewPresetMeta } from "@/lib/types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  columns: ColumnMeta[];
  config: UserViewConfig;
  presets: ViewPresetMeta[];
  /** Rows sampled from the data — used to live-preview custom column formulas. */
  sampleRows: Record<string, unknown>[];
  onApply: (next: Partial<UserViewConfig>) => void;
  onSave: () => void;
  onReset: () => void;
  onSavePreset: (name: string, makeDefault?: boolean) => void;
  onApplyPreset: (preset: ViewPresetMeta) => void;
  onDeletePreset: (presetId: string) => void;
  onSetDefaultPreset: (presetId: string, makeDefault: boolean) => void;
}

interface RowProps {
  col: ColumnMeta;
  index: number;
  visible: boolean;
  width: number;
  pinned: PinSide;
  onToggleVisible: () => void;
  onWidthChange: (w: number) => void;
  onPinToggle: () => void;
}

function SortableRow(props: RowProps) {
  const { col, index, visible, width, pinned, onToggleVisible, onWidthChange, onPinToggle } = props;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: col.key });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    opacity: isDragging ? 0.85 : 1,
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-md border bg-card px-3 py-2.5",
        !visible && "opacity-60",
        col.custom && "border-violet-200 dark:border-violet-900/50",
      )}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground touch-none"
          aria-label="Drag to reorder"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <span className="font-medium text-sm flex-1 truncate">{col.label}</span>
        {col.custom && (
          <Badge variant="outline" className="text-[9px] uppercase tracking-wider text-violet-700 dark:text-violet-300 border-violet-300 dark:border-violet-700">
            custom
          </Badge>
        )}
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground bg-muted px-1.5 py-0.5 rounded">{col.type}</span>
        <button
          type="button"
          onClick={onPinToggle}
          className={cn(
            "inline-flex items-center justify-center rounded-md p-1.5 transition",
            pinned !== "none"
              ? "bg-primary/10 text-primary"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
          title="Pin to side (cycles: none, left, right)"
        >
          {pinned !== "none" ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onToggleVisible}
          className={cn(
            "inline-flex items-center justify-center rounded-md p-1.5 transition",
            visible
              ? "text-primary hover:bg-primary/10"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
          title={visible ? "Hide column" : "Show column"}
        >
          {visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        </button>
      </div>
      <div className="mt-2 flex items-center gap-3 pl-6">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground w-12">Width</span>
        <Slider
          value={[width]}
          min={60}
          max={420}
          step={10}
          onValueChange={(v) => onWidthChange(v[0])}
          className="flex-1 max-w-[220px]"
        />
        <span className="text-xs text-muted-foreground tabular-nums w-12">{width}px</span>
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground ml-auto">#{index + 1}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Custom-column editor (used inside the "Custom Columns" tab)
// ---------------------------------------------------------------------------

interface CustomEditorProps {
  columns: ColumnMeta[]; // registry columns — for the {{col}} hint picker
  customColumns: CustomColumnDef[];
  sampleRows: Record<string, unknown>[];
  onChange: (next: CustomColumnDef[]) => void;
}

const COL_TYPES: { value: CustomColumnDef["type"]; label: string }[] = [
  { value: "string", label: "Text" },
  { value: "number", label: "Number" },
  { value: "currency", label: "Currency" },
  { value: "date", label: "Date" },
  { value: "bool", label: "Boolean" },
  { value: "enum", label: "Enum" },
];

function CustomColumnsEditor({ columns, customColumns, sampleRows, onChange }: CustomEditorProps) {
  const [editingKey, setEditingKey] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<Partial<CustomColumnDef>>({});
  const [formulaInput, setFormulaInput] = React.useState("");

  const startNew = () => {
    const k = makeCustomColumnKey(customColumns);
    setDraft({
      key: k,
      label: "",
      type: "string",
      formula: "",
      defaultWidth: 160,
      visibleByDefault: true,
      pinSide: "none",
      createdAt: Date.now(),
    });
    setFormulaInput("");
    setEditingKey("__new__");
  };

  const startEdit = (cc: CustomColumnDef) => {
    setDraft({ ...cc });
    setFormulaInput(cc.formula ?? "");
    setEditingKey(cc.key);
  };

  const cancelEdit = () => {
    setEditingKey(null);
    setDraft({});
    setFormulaInput("");
  };

  const saveDraft = () => {
    if (!draft.label || !draft.label.trim()) return;
    const formula = formulaInput.trim();
    const sampleRow = sampleRows[0] ?? {};
    if (formula) {
      const v = validateFormula(formula, sampleRow);
      if (!v.ok) {
        // Surface error in the preview area but still allow save — formula errors
        // are non-fatal (they render as `#ERR: ...` in the table).
      }
    }
    const cc: CustomColumnDef = {
      key: draft.key!,
      label: draft.label!.trim(),
      type: (draft.type as CustomColumnDef["type"]) ?? "string",
      formula,
      defaultWidth: draft.defaultWidth ?? 160,
      visibleByDefault: draft.visibleByDefault ?? true,
      pinSide: (draft.pinSide as PinSide) ?? "none",
      createdAt: draft.createdAt ?? Date.now(),
    };
    const exists = customColumns.some((c) => c.key === cc.key);
    const next = exists
      ? customColumns.map((c) => (c.key === cc.key ? cc : c))
      : [...customColumns, cc];
    onChange(next);
    cancelEdit();
  };

  const remove = (key: string) => {
    onChange(customColumns.filter((c) => c.key !== key));
    if (editingKey === key) cancelEdit();
  };

  // Live preview of the formula being edited
  const preview = React.useMemo(() => {
    if (!formulaInput.trim()) return { value: null, error: null, refs: [] };
    const refs = formulaRefs(formulaInput);
    const sampleRow = sampleRows[0] ?? {};
    const v = validateFormula(formulaInput, sampleRow);
    return v.ok ? { value: evalPreview(formulaInput, sampleRow), error: null, refs } : { value: null, error: v.error, refs };
  }, [formulaInput, sampleRows]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="text-xs text-muted-foreground">
          {customColumns.length} custom column{customColumns.length === 1 ? "" : "s"} for this module. They live in your saved layout only.
        </div>
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={startNew} disabled={editingKey !== null}>
          <Plus className="h-3.5 w-3.5 mr-1" />
          New custom column
        </Button>
      </div>

      {/* Existing custom columns */}
      {customColumns.length === 0 && editingKey !== "__new__" && (
        <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          No custom columns yet. Click <strong>New custom column</strong> to add one — e.g. <code>{"{{baseSalary}} * 12"}</code> for an "Annual Salary" column on the Employees module.
        </div>
      )}
      <div className="flex flex-col gap-2">
        {customColumns.map((cc) => (
          <div key={cc.key} className="rounded-md border bg-card px-3 py-2.5">
            {editingKey === cc.key ? null : (
              <div className="flex items-center gap-2">
                <FunctionSquare className="h-4 w-4 text-violet-500" />
                <span className="font-medium text-sm flex-1 truncate">{cc.label}</span>
                <Badge variant="outline" className="text-[10px] uppercase">{cc.type}</Badge>
                <span className="text-[10px] text-muted-foreground font-mono truncate max-w-[160px]">{cc.formula || "(no formula)"}</span>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => startEdit(cc)}>
                  <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                </Button>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive hover:text-destructive" onClick={() => remove(cc.key)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Editor panel */}
      {editingKey !== null && draft && (
        <div className="rounded-md border-2 border-violet-200 dark:border-violet-900/50 bg-violet-50/40 dark:bg-violet-950/10 p-3 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-violet-700 dark:text-violet-300">
            <FunctionSquare className="h-3.5 w-3.5" />
            {editingKey === "__new__" ? "New custom column" : "Edit custom column"}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">Label</Label>
              <Input
                value={draft.label ?? ""}
                onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                placeholder="e.g. Annual Salary"
                className="h-8 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">Type</Label>
              <Select value={draft.type as string} onValueChange={(v) => setDraft({ ...draft, type: v as CustomColumnDef["type"] })}>
                <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {COL_TYPES.map((t) => <SelectItem key={t.value} value={t.value} className="text-xs">{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label className="text-xs">
              Formula <span className="text-muted-foreground font-normal">(optional — reference other columns with `{"{{colName}}"}`)</span>
            </Label>
            <Input
              value={formulaInput}
              onChange={(e) => setFormulaInput(e.target.value)}
              placeholder='e.g. {{baseSalary}} * 12   OR   {{fullName}} ({{department}})'
              className="h-8 text-sm font-mono"
            />
            <div className="flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
              <span>Available refs:</span>
              {columns.slice(0, 8).map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setFormulaInput((s) => `${s || ""}{{${c.key}}}`)}
                  className="rounded bg-muted px-1.5 py-0.5 font-mono hover:bg-muted/80 hover:text-foreground"
                  title={`Insert {{${c.key}}}`}
                >
                  {`{{${c.key}}}`}
                </button>
              ))}
              {columns.length > 8 && <span className="text-[10px] text-muted-foreground">+ {columns.length - 8} more</span>}
            </div>
            {preview.refs.length > 0 && (
              <div className="text-[10px] text-muted-foreground">
                <span className="font-medium">References:</span>{" "}
                {preview.refs.map((r) => `{{${r}}}`).join(", ")}
              </div>
            )}
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Preview:</span>
              {preview.error ? (
                <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                  <AlertCircle className="h-3 w-3" /> {preview.error}
                </span>
              ) : (
                <code className="font-mono text-foreground bg-muted px-1.5 py-0.5 rounded">
                  {preview.value === null || preview.value === undefined ? "(empty)" : String(preview.value)}
                </code>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">Default width ({draft.defaultWidth ?? 160}px)</Label>
              <Slider
                value={[draft.defaultWidth ?? 160]}
                min={60}
                max={420}
                step={10}
                onValueChange={(v) => setDraft({ ...draft, defaultWidth: v[0] })}
              />
            </div>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.visibleByDefault ?? true}
                  onChange={(e) => setDraft({ ...draft, visibleByDefault: e.target.checked })}
                  className="h-3.5 w-3.5"
                />
                Visible by default
              </label>
              <div className="flex flex-col gap-1">
                <Label className="text-xs">Pin side</Label>
                <Select value={draft.pinSide ?? "none"} onValueChange={(v) => setDraft({ ...draft, pinSide: v as PinSide })}>
                  <SelectTrigger className="h-8 text-xs w-[120px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" className="text-xs">None</SelectItem>
                    <SelectItem value="left" className="text-xs">Left</SelectItem>
                    <SelectItem value="right" className="text-xs">Right</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 mt-1">
            <Button size="sm" variant="ghost" onClick={cancelEdit} className="h-8">
              <X className="h-3.5 w-3.5 mr-1" /> Cancel
            </Button>
            <Button size="sm" onClick={saveDraft} disabled={!draft.label?.trim()} className="h-8">
              <Check className="h-3.5 w-3.5 mr-1" /> Save column
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// Live eval helper for the editor preview — wrapped in try/catch.
function evalPreview(formula: string, sampleRow: Record<string, unknown>): unknown {
  try {
    return evalFormula(formula, sampleRow);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Saved Views tab
// ---------------------------------------------------------------------------

interface ViewsTabProps {
  presets: ViewPresetMeta[];
  currentConfig: UserViewConfig;
  onSavePreset: (name: string, makeDefault?: boolean) => void;
  onApplyPreset: (preset: ViewPresetMeta) => void;
  onDeletePreset: (presetId: string) => void;
  onSetDefaultPreset: (presetId: string, makeDefault: boolean) => void;
}

function SavedViewsTab({ presets, currentConfig, onSavePreset, onApplyPreset, onDeletePreset, onSetDefaultPreset }: ViewsTabProps) {
  const [newName, setNewName] = React.useState("");

  const save = (makeDefault?: boolean) => {
    if (!newName.trim()) return;
    onSavePreset(newName.trim(), makeDefault);
    setNewName("");
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-md border bg-muted/30 p-3 flex flex-col gap-2">
        <Label className="text-xs">Save the current layout as a named view</Label>
        <div className="flex items-center gap-2">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder='e.g. "Daily Check", "Audit View", "Monthly Close"'
            className="h-8 text-sm flex-1"
            onKeyDown={(e) => {
              if (e.key === "Enter") save(false);
            }}
          />
          <Button size="sm" onClick={() => save(false)} disabled={!newName.trim()} className="h-8">
            <Save className="h-3.5 w-3.5 mr-1" /> Save
          </Button>
          <Button size="sm" variant="outline" onClick={() => save(true)} disabled={!newName.trim()} className="h-8">
            <Star className="h-3.5 w-3.5 mr-1" /> Save as default
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground">
          Your current layout has {currentConfig.visible.length} visible column{currentConfig.visible.length === 1 ? "" : "s"} (of {currentConfig.order.length}),
          {" "}{(currentConfig.customColumns ?? []).length} custom column{(currentConfig.customColumns ?? []).length === 1 ? "" : "s"}.
        </p>
      </div>

      <div className="text-xs text-muted-foreground">
        {presets.length} saved view{presets.length === 1 ? "" : "s"} for this module.
      </div>
      {presets.length === 0 ? (
        <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          No saved views yet. Give the current layout a name above to save it for quick switching.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {presets.map((p) => (
            <div key={p.id} className="rounded-md border bg-card px-3 py-2.5 flex items-center gap-2">
              <Bookmark className="h-4 w-4 text-muted-foreground" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm truncate">{p.name}</span>
                  {p.isDefault && (
                    <Badge variant="outline" className="text-[9px] uppercase tracking-wider text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700">
                      <Star className="h-3 w-3 mr-1" /> default
                    </Badge>
                  )}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {p.config.visible.length} cols · {(p.config.customColumns ?? []).length} custom · updated {new Date(p.updatedAt).toLocaleDateString()}
                </div>
              </div>
              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => onApplyPreset(p)}>
                Apply
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                title={p.isDefault ? "Remove default" : "Make default"}
                onClick={() => onSetDefaultPreset(p.id, !p.isDefault)}
              >
                {p.isDefault ? <StarOff className="h-3.5 w-3.5" /> : <Star className="h-3.5 w-3.5" />}
              </Button>
              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive hover:text-destructive" onClick={() => onDeletePreset(p.id)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function ColumnCustomizer({
  open,
  onOpenChange,
  columns,
  config,
  presets,
  sampleRows,
  onApply,
  onSave,
  onReset,
  onSavePreset,
  onApplyPreset,
  onDeletePreset,
  onSetDefaultPreset,
}: Props) {
  const [tab, setTab] = React.useState<"columns" | "custom" | "views">("columns");
  const [filterText, setFilterText] = React.useState("");

  // Local working copy so the dialog can be edited without committing until
  // Save is pressed. We sync when the dialog opens.
  const [local, setLocal] = React.useState<UserViewConfig>(config);
  React.useEffect(() => {
    if (open) {
      setLocal(config);
      setFilterText("");
      setTab("columns");
    }
  }, [open, config]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const colByKey = React.useMemo(() => {
    const m = new Map<string, ColumnMeta>();
    for (const c of columns) m.set(c.key, c);
    return m;
  }, [columns]);

  // Build the full columns list (registry + custom) so the user can reorder/drag custom columns too.
  const fullColumns: ColumnMeta[] = React.useMemo(() => {
    const customCols: ColumnMeta[] = (local.customColumns ?? []).map((c, i) => ({
      key: c.key,
      label: c.label,
      type: c.type,
      visibleByDefault: c.visibleByDefault,
      defaultOrder: 200 + i,
      defaultWidth: c.defaultWidth,
      sortable: true,
      filterable: c.type !== "bool",
      pinSide: c.pinSide,
      custom: true,
    }));
    return [...columns, ...customCols];
  }, [columns, local.customColumns]);

  // ordered list of column keys, including hidden ones (they appear at the
  // end so users can drag them back).
  const orderedKeys = React.useMemo(() => {
    const known = new Set(fullColumns.map((c) => c.key));
    const ord = local.order.filter((k) => known.has(k));
    for (const k of fullColumns.map((c) => c.key)) if (!ord.includes(k)) ord.push(k);
    return ord;
  }, [local.order, fullColumns]);

  const visibleSet = React.useMemo(() => new Set(local.visible), [local.visible]);

  // Filter the displayed rows by search text (matches label or key or type).
  const filteredOrderedKeys = React.useMemo(() => {
    if (!filterText.trim()) return orderedKeys;
    const q = filterText.toLowerCase();
    return orderedKeys.filter((k) => {
      const c = colByKey.get(k);
      if (!c) return false;
      return c.label.toLowerCase().includes(q) || c.key.toLowerCase().includes(q) || c.type.toLowerCase().includes(q);
    });
  }, [orderedKeys, filterText, colByKey]);

  function commit(next: Partial<UserViewConfig>) {
    const merged = { ...local, ...next };
    setLocal(merged);
    onApply(next); // optimistic apply to the live table
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIndex = orderedKeys.indexOf(active.id as string);
    const newIndex = orderedKeys.indexOf(over.id as string);
    const next = arrayMove(orderedKeys, oldIndex, newIndex);
    commit({ order: next });
  }

  function toggleVisible(key: string) {
    const set = new Set(visibleSet);
    if (set.has(key)) set.delete(key);
    else set.add(key);
    commit({ visible: Array.from(set) });
  }

  function setVisible(key: string, visible: boolean) {
    const set = new Set(visibleSet);
    if (visible) set.add(key); else set.delete(key);
    commit({ visible: Array.from(set) });
  }

  function setWidth(key: string, w: number) {
    commit({ widths: { ...local.widths, [key]: w } });
  }

  function cyclePin(key: string) {
    const cur = local.pinned[key] ?? colByKey.get(key)?.pinSide ?? "none";
    const next = cur === "none" ? "left" : cur === "left" ? "right" : "none";
    const pinned = { ...local.pinned };
    if (next === "none") delete pinned[key];
    else pinned[key] = next;
    commit({ pinned });
  }

  function resetDensity(d: "comfortable" | "compact") {
    commit({ density: d });
  }

  // ---- Bulk actions ----
  function showAll() {
    commit({ visible: Array.from(new Set(fullColumns.map((c) => c.key))) });
  }
  function hideAll() {
    commit({ visible: [] });
  }
  function showDefaultsOnly() {
    const def = fullColumns.filter((c) => c.visibleByDefault).map((c) => c.key);
    commit({ visible: def });
  }
  function resetWidths() {
    const widths: Record<string, number> = {};
    for (const c of fullColumns) widths[c.key] = c.defaultWidth;
    commit({ widths });
  }
  function resetOrder() {
    const ord = [...fullColumns].sort((a, b) => a.defaultOrder - b.defaultOrder).map((c) => c.key);
    commit({ order: ord });
  }

  // ---- Custom column handlers ----
  function onCustomColumnsChange(next: CustomColumnDef[]) {
    commit({ customColumns: next });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[640px] max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="h-4 w-4" /> Customize columns
          </DialogTitle>
          <DialogDescription>
            Everything is saved per user, per module. Switch between standard columns, your own custom columns, and saved view presets.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="columns" className="text-xs">
              <Layers className="h-3.5 w-3.5 mr-1.5" /> Columns
            </TabsTrigger>
            <TabsTrigger value="custom" className="text-xs">
              <FunctionSquare className="h-3.5 w-3.5 mr-1.5" /> Custom
              {((local.customColumns ?? []).length > 0) && (
                <Badge variant="secondary" className="ml-1.5 text-[9px] h-4 px-1.5">{(local.customColumns ?? []).length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="views" className="text-xs">
              <Bookmark className="h-3.5 w-3.5 mr-1.5" /> Views
              {presets.length > 0 && (
                <Badge variant="secondary" className="ml-1.5 text-[9px] h-4 px-1.5">{presets.length}</Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="columns" className="flex flex-col gap-3 mt-2">
            {/* Toolbar: density + bulk actions */}
            <div className="flex items-center justify-between gap-2 text-sm flex-wrap">
              <span className="text-muted-foreground text-xs">
                Visible: <strong className="text-foreground">{visibleSet.size}</strong> / {fullColumns.length}
              </span>
              <div className="flex items-center gap-1">
                <span className="text-xs text-muted-foreground mr-1">Density</span>
                <Button size="sm" variant={local.density === "comfortable" ? "default" : "outline"} onClick={() => resetDensity("comfortable")} className="h-7 px-2 text-xs">
                  Comfortable
                </Button>
                <Button size="sm" variant={local.density === "compact" ? "default" : "outline"} onClick={() => resetDensity("compact")} className="h-7 px-2 text-xs">
                  Compact
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="h-3.5 w-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search columns…"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  className="h-7 pl-7 text-xs"
                />
              </div>
              <Button size="sm" variant="outline" onClick={showAll} className="h-7 text-xs">
                <Eye className="h-3 w-3 mr-1" /> All
              </Button>
              <Button size="sm" variant="outline" onClick={hideAll} className="h-7 text-xs">
                <EyeOff className="h-3 w-3 mr-1" /> None
              </Button>
              <Button size="sm" variant="outline" onClick={showDefaultsOnly} className="h-7 text-xs">
                Defaults only
              </Button>
              <Button size="sm" variant="outline" onClick={resetWidths} className="h-7 text-xs" title="Reset all column widths">
                <RotateCcw className="h-3 w-3 mr-1" /> Widths
              </Button>
              <Button size="sm" variant="outline" onClick={resetOrder} className="h-7 text-xs" title="Reset column order">
                <RotateCcw className="h-3 w-3 mr-1" /> Order
              </Button>
            </div>

            <ScrollArea className="flex-1 min-h-[260px] max-h-[52vh] -mx-1 px-1">
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext items={filteredOrderedKeys} strategy={verticalListSortingStrategy}>
                  <div className="flex flex-col gap-2 pr-2">
                    {filteredOrderedKeys.length === 0 && (
                      <div className="text-xs text-muted-foreground p-4 text-center">No columns match "{filterText}".</div>
                    )}
                    {filteredOrderedKeys.map((key, i) => {
                      const col = colByKey.get(key) ?? fullColumns.find((c) => c.key === key);
                      if (!col) return null;
                      return (
                        <SortableRow
                          key={key}
                          col={col}
                          index={orderedKeys.indexOf(key)}
                          visible={visibleSet.has(key)}
                          width={local.widths[key] ?? col.defaultWidth}
                          pinned={local.pinned[key] ?? "none"}
                          onToggleVisible={() => toggleVisible(key)}
                          onWidthChange={(w) => setWidth(key, w)}
                          onPinToggle={() => cyclePin(key)}
                        />
                      );
                    })}
                  </div>
                </SortableContext>
              </DndContext>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="custom" className="mt-2 max-h-[60vh] overflow-y-auto">
            <CustomColumnsEditor
              columns={columns}
              customColumns={local.customColumns ?? []}
              sampleRows={sampleRows}
              onChange={onCustomColumnsChange}
            />
          </TabsContent>

          <TabsContent value="views" className="mt-2 max-h-[60vh] overflow-y-auto">
            <SavedViewsTab
              presets={presets}
              currentConfig={local}
              onSavePreset={onSavePreset}
              onApplyPreset={onApplyPreset}
              onDeletePreset={onDeletePreset}
              onSetDefaultPreset={onSetDefaultPreset}
            />
          </TabsContent>
        </Tabs>

        <DialogFooter className="gap-2 mt-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onReset();
              onOpenChange(false);
            }}
            className="text-destructive hover:text-destructive"
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
            Reset to defaults
          </Button>
          <Button size="sm" onClick={() => { onSave(); onOpenChange(false); }}>
            <Save className="h-3.5 w-3.5 mr-1.5" />
            Save layout
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
