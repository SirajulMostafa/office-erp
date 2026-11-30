"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  SlidersHorizontal, RotateCcw, Save, AlertCircle, Layers, Plus, Pencil, Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  useColumns,
  useModuleData,
  useResetPreferences,
  useSavePreferences,
  useUserPreferences,
  usePresets,
  useSavePreset,
  useDeletePreset,
  useSetDefaultPreset,
  useCreateRow,
  useUpdateRow,
  useDeleteRow,
  usePermissions,
} from "@/hooks/use-erp";
import { DynamicDataTable } from "@/components/erp/dynamic-data-table";
import { ColumnCustomizer } from "@/components/erp/column-customizer";
import { DynamicForm, type FormMode } from "@/components/erp/dynamic-form";
import { getColumnsForModuleWithCustom } from "@/lib/columns-registry";
import { getRowId } from "@/lib/crud";
import type { UserViewConfig, ColumnMeta, ViewPresetMeta } from "@/lib/types";

interface Props {
  moduleKey: string;
  userId: string | null;
}

function buildEmptyConfig(): UserViewConfig {
  return {
    visible: [],
    order: [],
    widths: {},
    pinned: {},
    sortBy: null,
    filters: {},
    density: "comfortable",
    customColumns: [],
  };
}

export function ModuleListPage({ moduleKey, userId }: Props) {
  // ---- Data ----
  const cols = useColumns(moduleKey);
  const permsQ = usePermissions(moduleKey, userId);
  const perms = permsQ.data?.perms;
  const prefs = useUserPreferences(moduleKey, userId);
  const presetsQ = usePresets(moduleKey, userId);
  const [search, setSearch] = React.useState("");
  const data = useModuleData(moduleKey, search, userId);

  // ---- Local config (working copy synced to server prefs) ----
  const [config, setConfig] = React.useState<UserViewConfig | null>(null);
  React.useEffect(() => {
    if (prefs.data?.config) setConfig(prefs.data.config);
  }, [prefs.data]);
  // Reset search when module changes
  React.useEffect(() => { setSearch(""); }, [moduleKey]);

  // ---- CRUD mutations ----
  const createMut = useCreateRow(moduleKey, userId);
  const updateMut = useUpdateRow(moduleKey, userId);
  const deleteMut = useDeleteRow(moduleKey, userId);

  // ---- Per-row actions dropdown state ----
  const [formOpen, setFormOpen] = React.useState(false);
  const [formMode, setFormMode] = React.useState<FormMode>("create");
  const [editingRow, setEditingRow] = React.useState<Record<string, unknown> | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<{ rowId: string; label: string } | null>(null);

  // ---- Debounced save ----
  const saveMut = useSavePreferences(moduleKey, userId);
  const resetMut = useResetPreferences(moduleKey, userId);
  const savePresetMut = useSavePreset(moduleKey, userId);
  const deletePresetMut = useDeletePreset(moduleKey, userId);
  const setDefaultPresetMut = useSetDefaultPreset(moduleKey, userId);
  const saveTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const persist = React.useCallback(
    (next: UserViewConfig) => {
      if (!userId) return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        saveMut.mutate(next, {
          onError: (e) => toast.error("Failed to save layout", { description: String(e) }),
        });
      }, 600);
    },
    [saveMut, userId],
  );

  function applyPatch(patch: Partial<UserViewConfig>) {
    setConfig((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      persist(next);
      return next;
    });
  }

  function handleSort(s: { id: string; desc: boolean } | null) {
    applyPatch({ sortBy: s });
  }
  function handleFilters(f: Record<string, string>) {
    applyPatch({ filters: f });
  }
  function handleResize(key: string, w: number) {
    setConfig((prev) => {
      if (!prev) return prev;
      const next = { ...prev, widths: { ...prev.widths, [key]: w } };
      persist(next);
      return next;
    });
  }
  function handleToggleVisible(key: string, visible: boolean) {
    setConfig((prev) => {
      if (!prev) return prev;
      const set = new Set(prev.visible);
      if (visible) set.add(key); else set.delete(key);
      const next = { ...prev, visible: Array.from(set) };
      persist(next);
      return next;
    });
  }
  function handleCyclePin(key: string) {
    setConfig((prev) => {
      if (!prev) return prev;
      const col = fullColumns.find((c) => c.key === key);
      const cur = prev.pinned[key] ?? col?.pinSide ?? "none";
      const nextPin = cur === "none" ? "left" : cur === "left" ? "right" : "none";
      const pinned = { ...prev.pinned };
      if (nextPin === "none") delete pinned[key];
      else pinned[key] = nextPin;
      const next = { ...prev, pinned };
      persist(next);
      return next;
    });
  }
  function handleResetColumnWidth(key: string) {
    setConfig((prev) => {
      if (!prev) return prev;
      const col = fullColumns.find((c) => c.key === key);
      const w = col?.defaultWidth ?? 160;
      const next = { ...prev, widths: { ...prev.widths, [key]: w } };
      persist(next);
      return next;
    });
  }

  async function handleReset() {
    if (!userId) return;
    await resetMut.mutateAsync();
    toast.success("Layout reset to defaults for this module.");
    prefs.refetch();
    presetsQ.refetch();
  }
  async function handleSave() {
    if (!config || !userId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveMut.mutate(config, {
      onSuccess: () => toast.success("Layout saved for your user."),
      onError: (e) => toast.error("Failed to save layout", { description: String(e) }),
    });
  }

  // ---- Preset handlers ----
  function handleSavePreset(name: string, makeDefault?: boolean) {
    if (!config || !userId) return;
    savePresetMut.mutate(
      { name, config, makeDefault },
      {
        onSuccess: () => toast.success(`Saved view "${name}"${makeDefault ? " (default)" : ""}.`),
        onError: (e) => toast.error("Failed to save view", { description: String(e) }),
      },
    );
  }
  function handleApplyPreset(preset: ViewPresetMeta) {
    if (!preset.config) return;
    setConfig(preset.config);
    persist(preset.config);
    toast.success(`Applied view "${preset.name}".`);
  }
  function handleDeletePreset(id: string) {
    deletePresetMut.mutate(id, {
      onSuccess: () => toast.success("View deleted."),
      onError: (e) => toast.error("Failed to delete view", { description: String(e) }),
    });
  }
  function handleSetDefaultPreset(id: string, makeDefault: boolean) {
    setDefaultPresetMut.mutate(
      { presetId: id, makeDefault },
      {
        onSuccess: () => toast.success(makeDefault ? "Set as default view." : "Removed default."),
        onError: (e) => toast.error("Failed to update default", { description: String(e) }),
      },
    );
  }

  const [openCustomizer, setOpenCustomizer] = React.useState(false);

  // ---- CRUD handlers ----
  function openCreate() {
    setEditingRow(null);
    setFormMode("create");
    setFormOpen(true);
  }
  function openEdit(row: Record<string, unknown>) {
    setEditingRow(row);
    setFormMode("edit");
    setFormOpen(true);
  }
  async function handleSubmitForm(values: Record<string, unknown>) {
    if (!userId) return;
    try {
      if (formMode === "create") {
        await createMut.mutateAsync(values);
        toast.success("Row created.");
      } else {
        const rowId = editingRow ? getRowId(editingRow, moduleKey) : null;
        if (!rowId) {
          toast.error("Could not resolve the row identifier for update.");
          return;
        }
        await updateMut.mutateAsync({ rowId, row: values });
        toast.success("Row updated.");
      }
      setFormOpen(false);
      setEditingRow(null);
    } catch (e) {
      const err = e as Error & { reason?: string; status?: number };
      if (err.status === 403 && err.reason) {
        toast.error("Access denied", { description: err.reason });
      } else {
        toast.error("Failed to save row", { description: String(e) });
      }
    }
  }
  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await deleteMut.mutateAsync(deleteTarget.rowId);
      toast.success(`Deleted "${deleteTarget.label}".`);
    } catch (e) {
      const err = e as Error & { reason?: string; status?: number };
      if (err.status === 403 && err.reason) {
        toast.error("Access denied", { description: err.reason });
      } else {
        toast.error("Failed to delete row", { description: String(e) });
      }
    } finally {
      setDeleteTarget(null);
    }
  }

  // ---- Render ----
  const baseColumns: ColumnMeta[] = cols.data?.columns ?? [];
  const moduleMeta = cols.data?.module;
  const isDefault = prefs.data?.isDefault;
  const loading = cols.isLoading || prefs.isLoading || !config;
  const rows = data.data?.rows ?? [];
  const presets: ViewPresetMeta[] = presetsQ.data?.presets ?? [];

  // Merge registry columns + custom columns from the user's prefs. React
  // Compiler memoizes this for us, so we keep it as a plain expression.
  const fullColumns: ColumnMeta[] = getColumnsForModuleWithCustom(
    moduleKey,
    config?.customColumns ?? [],
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Module header */}
      <div className="flex flex-wrap items-start gap-3 justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-semibold truncate">{moduleMeta?.name ?? moduleKey}</h1>
            <Badge variant="outline" className="text-xs">{moduleMeta?.domain}</Badge>
            {moduleMeta?.seeded ? (
              <Badge variant="secondary" className="text-xs">Seeded data</Badge>
            ) : (
              <Badge variant="outline" className="text-xs">Sample rows</Badge>
            )}
            {config && (config.customColumns ?? []).length > 0 && (
              <Badge variant="outline" className="text-xs text-violet-700 dark:text-violet-300 border-violet-300 dark:border-violet-700">
                <Layers className="h-3 w-3 mr-1" /> {config.customColumns.length} custom
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            {moduleMeta?.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="text-xs text-muted-foreground">
            {isDefault ? (
              <span className="flex items-center gap-1"><AlertCircle className="h-3 w-3" /> Default layout</span>
            ) : (
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Save className="h-3 w-3" /> Your saved layout
              </span>
            )}
          </div>
          <Button
            size="sm"
            onClick={openCreate}
            disabled={loading || createMut.isPending || (perms ? !perms.create : false)}
            title={perms && !perms.create ? "Your role cannot create rows in this module" : "Create a new row in this module"}
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            New
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={handleReset}
            disabled={resetMut.isPending || loading}
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
            Reset
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setOpenCustomizer(true)}
            disabled={loading}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 mr-1.5" />
            Customize columns
          </Button>
        </div>
      </div>

      {/* Table or skeleton */}
      {loading || !config ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-7 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : (
        <>
          <DynamicDataTable
            columns={fullColumns}
            config={config}
            rows={rows}
            loading={data.isLoading}
            onSortingChange={handleSort}
            onFiltersChange={handleFilters}
            onColumnResize={handleResize}
            onToggleVisible={handleToggleVisible}
            onCyclePin={handleCyclePin}
            onResetColumnWidth={handleResetColumnWidth}
            search={search}
            onSearchChange={setSearch}
            onEditRow={perms?.update ? openEdit : undefined}
            onDeleteRow={perms?.delete ? ((row) => {
              const id = getRowId(row, moduleKey);
              if (!id) {
                toast.error("This row cannot be edited (no row identifier).");
                return;
              }
              const label = String(
                row.fullName ?? row.companyName ?? row.projectName ?? row.title ?? row.recordId ?? id,
              );
              setDeleteTarget({ rowId: id, label });
            }) : undefined}
          />
          <RowActionsHint canEdit={!!perms?.update} canDelete={!!perms?.delete} />
        </>
      )}

      <ColumnCustomizer
        open={openCustomizer}
        onOpenChange={setOpenCustomizer}
        columns={fullColumns}
        config={config ?? buildEmptyConfig()}
        presets={presets}
        sampleRows={rows.slice(0, 1)}
        onApply={(patch) => applyPatch(patch)}
        onSave={handleSave}
        onReset={handleReset}
        onSavePreset={handleSavePreset}
        onApplyPreset={handleApplyPreset}
        onDeletePreset={handleDeletePreset}
        onSetDefaultPreset={handleSetDefaultPreset}
      />

      {/* Create / edit form */}
      <DynamicForm
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditingRow(null);
        }}
        mode={formMode}
        moduleKey={moduleKey}
        moduleName={moduleMeta?.name ?? moduleKey}
        columns={fullColumns}
        row={editingRow}
        onSubmit={handleSubmitForm}
        submitting={createMut.isPending || updateMut.isPending}
      />

      {/* Delete confirmation */}
      <Dialog open={deleteTarget !== null} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-4 w-4 text-destructive" /> Delete row?
            </DialogTitle>
            <DialogDescription>
              You are about to delete <strong className="text-foreground">{deleteTarget?.label}</strong>.
              The row will be soft-deleted (audit trail preserved). This action can be undone only by a database restore.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setDeleteTarget(null)} disabled={deleteMut.isPending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleteMut.isPending}>
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              {deleteMut.isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RowActionsHint({ canEdit, canDelete }: { canEdit: boolean; canDelete: boolean }) {
  if (!canEdit && !canDelete) {
    return (
      <div className="text-xs text-muted-foreground">
        Your role has read-only access to this module. Use <strong>Customize columns</strong> to change your personal view — view preferences are always saved per user regardless of role.
      </div>
    );
  }
  if (!canDelete) {
    return (
      <div className="text-xs text-muted-foreground">
        Hover any row and click the <strong>⋯</strong> button at the right edge to edit it. Use <strong>New</strong> to create a row. (Your role can't delete rows in this module.)
      </div>
    );
  }
  if (!canEdit) {
    return (
      <div className="text-xs text-muted-foreground">
        Hover any row and click the <strong>⋯</strong> button at the right edge to delete it. (Your role can't edit rows in this module.)
      </div>
    );
  }
  return (
    <div className="text-xs text-muted-foreground">
      Hover any row and click the <strong>⋯</strong> button at the right edge to edit or delete that row. Use <strong>New</strong> to create a row, and <strong>Customize columns</strong> to change the layout — all changes are saved per user, per module, with a full audit trail.
    </div>
  );
}
