"use client";
/* eslint-disable react-hooks/incompatible-library -- TanStack Table is a stateless, reference-stable API; the React Compiler warning is a known false-positive for this library. */

import * as React from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnPinningState,
  type SortingState,
  type VisibilityState,
  type ColumnSizingState,
} from "@tanstack/react-table";
import { ChevronUp, ChevronDown, ChevronsUpDown, ArrowLeft, ArrowRight, MoreVertical, Eye, EyeOff, Pin, PinOff, RotateCcw, Pencil, Trash2 } from "lucide-react";

import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { evalFormula, FormulaError } from "@/lib/formula";
import type { ColumnMeta, CustomColumnDef, UserViewConfig, PinSide } from "@/lib/types";

interface Props {
  columns: ColumnMeta[];
  config: UserViewConfig;
  rows: Record<string, unknown>[];
  loading: boolean;
  onSortingChange: (s: { id: string; desc: boolean } | null) => void;
  onFiltersChange: (f: Record<string, string>) => void;
  onColumnResize: (key: string, width: number) => void;
  onToggleVisible: (key: string, visible: boolean) => void;
  onCyclePin: (key: string) => void;
  onResetColumnWidth: (key: string) => void;
  search: string;
  onSearchChange: (s: string) => void;
  onEditRow?: (row: Record<string, unknown>) => void;
  onDeleteRow?: (row: Record<string, unknown>) => void;
}

const currencyFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const numFmt = new Intl.NumberFormat("en-US");
const dateFmt = (s: string) => {
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString("en-CA");
};

function Cell({ col, value }: { col: ColumnMeta; value: unknown }) {
  if (value === null || value === undefined || value === "") {
    return <span className="text-muted-foreground/50">—</span>;
  }
  switch (col.type) {
    case "currency":
      return <span className="tabular-nums">{currencyFmt.format(Number(value))}</span>;
    case "number":
      return <span className="tabular-nums">{numFmt.format(Number(value))}</span>;
    case "date":
      return <span className="tabular-nums">{dateFmt(String(value))}</span>;
    case "bool":
      return (
        <span
          className={cn(
            "inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase",
            value ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" : "bg-muted text-muted-foreground",
          )}
        >
          {value ? "Yes" : "No"}
        </span>
      );
    case "enum": {
      const v = String(value);
      const tone: Record<string, string> = {
        ACTIVE: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
        DONE: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
        COMPLETED: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
        APPROVED: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
        YES: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
        IN_PROGRESS: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
        REVIEW: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
        SUBMITTED: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
        QA: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
        ON_HOLD: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
        ON_LEAVE: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
        PROBATION: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
        TODO: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
        DRAFT: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
        CANCELLED: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
        REJECTED: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
        CRITICAL: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
      };
      return (
        <span
          className={cn(
            "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
            tone[v] ?? "bg-muted text-muted-foreground",
          )}
        >
          {v.replace(/_/g, " ")}
        </span>
      );
    }
    default:
      return <span className="truncate">{String(value)}</span>;
  }
}

/** Per-row ⋯ dropdown — Edit / Delete. Rendered as a pinned-right column. */
function RowActions({
  row,
  onEdit,
  onDelete,
}: {
  row: Record<string, unknown>;
  onEdit?: (row: Record<string, unknown>) => void;
  onDelete?: (row: Record<string, unknown>) => void;
}) {
  const [open, setOpen] = React.useState(false);
  // Only render the dropdown if at least one action is available — otherwise
  // the cell is empty but still occupies its pinned width to keep alignment.
  if (!onEdit && !onDelete) return <span className="text-muted-foreground/30">—</span>;
  const isSample = row._isSample === true;
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center justify-center rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition"
          title="Row actions"
        >
          <MoreVertical className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
          {isSample ? "Sample row" : "Row actions"}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {onEdit && (
          <DropdownMenuItem className="text-xs" onClick={() => onEdit(row)}>
            <Pencil className="h-3.5 w-3.5 mr-2" /> Edit row
          </DropdownMenuItem>
        )}
        {onDelete && (
          <DropdownMenuItem
            className="text-xs text-destructive focus:text-destructive"
            onClick={() => onDelete(row)}
            disabled={isSample}
            title={isSample ? "Sample rows can't be deleted — create your own row first" : "Delete this row"}
          >
            <Trash2 className="h-3.5 w-3.5 mr-2" /> Delete row
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Compute the cell value for a custom column. If the formula throws, we
 * render a faint "formula error" hint instead of crashing the table. */
function useCustomColumnValues(
  rows: Record<string, unknown>[],
  customColumns: CustomColumnDef[],
): Record<string, unknown>[] {
  return React.useMemo(() => {
    if (customColumns.length === 0) return rows;
    return rows.map((row) => {
      const augmented = { ...row };
      for (const cc of customColumns) {
        if (!cc.formula || !cc.formula.trim()) {
          augmented[cc.key] = null;
          continue;
        }
        try {
          augmented[cc.key] = evalFormula(cc.formula, row);
        } catch (e) {
          // Surface a tiny inline error so the user can see which column blew up.
          augmented[cc.key] = e instanceof FormulaError ? `#ERR: ${e.message}` : "#ERR";
        }
      }
      return augmented;
    });
  }, [rows, customColumns]);
}

export function DynamicDataTable({
  columns,
  config,
  rows,
  loading,
  onSortingChange,
  onFiltersChange,
  onColumnResize,
  onToggleVisible,
  onCyclePin,
  onResetColumnWidth,
  search,
  onSearchChange,
  onEditRow,
  onDeleteRow,
}: Props) {
  const visibleSet = React.useMemo(() => new Set(config.visible), [config.visible]);
  const colByKey = React.useMemo(() => {
    const m = new Map<string, ColumnMeta>();
    for (const c of columns) m.set(c.key, c);
    return m;
  }, [columns]);

  // ordered keys: visible first (in user order), then hidden ones omitted.
  const orderedVisibleKeys = React.useMemo(() => {
    const known = new Set(columns.map((c) => c.key));
    const ord = config.order.filter((k) => known.has(k) && visibleSet.has(k));
    for (const c of columns) {
      if (visibleSet.has(c.key) && !ord.includes(c.key)) ord.push(c.key);
    }
    return ord;
  }, [config.order, visibleSet, columns]);

  // Compute custom column values for every row up-front so sorting/filtering
  // on those columns works correctly.
  const augmentedRows = useCustomColumnValues(rows, config.customColumns ?? []);

  const [sorting, setSorting] = React.useState<SortingState>(
    config.sortBy ? [config.sortBy] : [],
  );
  const [colSizing, setColSizing] = React.useState<ColumnSizingState>(() => {
    const s: Record<string, number> = {};
    for (const k of orderedVisibleKeys) s[k] = config.widths[k] ?? colByKey.get(k)?.defaultWidth ?? 160;
    return s;
  });
  const [filterValues, setFilterValues] = React.useState<Record<string, string>>(config.filters ?? {});

  // Sync external config changes (e.g. customizer edits, reset).
  React.useEffect(() => {
    setSorting(config.sortBy ? [config.sortBy] : []);
  }, [config.sortBy]);
  React.useEffect(() => {
    setFilterValues(config.filters ?? {});
  }, [config.filters]);
  React.useEffect(() => {
    setColSizing((prev) => {
      const next: Record<string, number> = {};
      for (const k of orderedVisibleKeys) next[k] = config.widths[k] ?? prev[k] ?? colByKey.get(k)?.defaultWidth ?? 160;
      return next;
    });
  }, [orderedVisibleKeys, config.widths, colByKey]);

  const colVisibility: VisibilityState = React.useMemo(() => {
    const v: Record<string, boolean> = {};
    for (const c of columns) v[c.key] = visibleSet.has(c.key);
    // The row-actions column is always visible (it's not a "data" column).
    v.__row_actions__ = true;
    return v;
  }, [columns, visibleSet]);

  const tableColumns: ColumnDef<Record<string, unknown>>[] = React.useMemo(() => {
    const base = orderedVisibleKeys.map((key) => {
      const col = colByKey.get(key);
      if (!col) return {} as ColumnDef<Record<string, unknown>>;
      return {
        id: key,
        accessorKey: key,
        enableSorting: col.sortable,
        enableColumnFilter: col.filterable,
        enableResizing: true,
        size: colSizing[key] ?? col.defaultWidth,
        minSize: 60,
        maxSize: 600,
        header: () => (
          <div className="flex items-center gap-1 select-none">
            <span className="truncate">{col.label}</span>
            {col.custom && (
              <span className="inline-flex items-center rounded-full bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300 px-1 py-0 text-[9px] font-medium uppercase tracking-wider">
                custom
              </span>
            )}
          </div>
        ),
        cell: ({ row }) => {
          const v = row.original[key];
          return <Cell col={col} value={v} />;
        },
      };
    });
    // Pinned-right row-actions column — Edit / Delete via dropdown.
    if (onEditRow || onDeleteRow) {
      base.push({
        id: "__row_actions__",
        enableSorting: false,
        enableColumnFilter: false,
        enableResizing: false,
        enableHiding: false,
        size: 56,
        minSize: 56,
        maxSize: 80,
        header: () => <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Actions</span>,
        cell: ({ row }) => (
          <RowActions
            row={row.original}
            onEdit={onEditRow}
            onDelete={onDeleteRow}
          />
        ),
      });
    }
    return base;
  }, [orderedVisibleKeys, colByKey, colSizing, onEditRow, onDeleteRow]);

  const colPinningWithActions: ColumnPinningState = React.useMemo(() => {
    const left: string[] = [];
    const right: string[] = [];
    for (const k of orderedVisibleKeys) {
      const p = config.pinned[k] ?? colByKey.get(k)?.pinSide ?? "none";
      if (p === "left") left.push(k);
      else if (p === "right") right.push(k);
    }
    // The row-actions column is always pinned to the right edge.
    if ((onEditRow || onDeleteRow) && !right.includes("__row_actions__")) {
      right.push("__row_actions__");
    }
    return { left, right };
  }, [orderedVisibleKeys, config.pinned, colByKey, onEditRow, onDeleteRow]);

  const table = useReactTable({
    data: augmentedRows,
    columns: tableColumns,
    state: { sorting, columnVisibility: colVisibility, columnPinning: colPinningWithActions, columnSizing: colSizing },
    onSortingChange: (updater) => {
      setSorting((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        const s = next[0] ?? null;
        onSortingChange(s);
        return next;
      });
    },
    onColumnSizingChange: (updater) => {
      setColSizing((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        for (const k of Object.keys(next)) onColumnResize(k, next[k]);
        return next;
      });
    },
    columnResizeMode: "onChange",
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  // ---- Bulk column-toggle dropdown ----
  const toggleAllVisible = (visible: boolean) => {
    for (const c of columns) onToggleVisible(c.key, visible);
  };
  const [bulkOpen, setBulkOpen] = React.useState(false);

  return (
    <div className="flex flex-col gap-3">
      {/* Top toolbar: search + row count + bulk toggle */}
      <div className="flex items-center gap-2 flex-wrap">
        <Input
          placeholder="Search across all visible columns…"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="max-w-sm h-9"
        />
        <span className="text-xs text-muted-foreground">
          {loading ? "Loading…" : `${augmentedRows.length} row${augmentedRows.length === 1 ? "" : "s"}`}
        </span>
        <span className="text-xs text-muted-foreground hidden sm:inline">
          • Visible: <strong className="text-foreground">{orderedVisibleKeys.length}</strong> / {columns.length} cols
        </span>
        {config.customColumns && config.customColumns.length > 0 && (
          <span className="text-xs text-violet-600 dark:text-violet-400 hidden sm:inline">
            • {config.customColumns.length} custom
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          {/* Bulk quick-toggle dropdown */}
          <DropdownMenu open={bulkOpen} onOpenChange={setBulkOpen}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 px-2" title="Quick column toggle">
                <MoreVertical className="h-3.5 w-3.5" />
                <span className="ml-1 text-xs">Columns</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel className="text-xs">
                Toggle columns ({visibleSet.size}/{columns.length})
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <div className="max-h-[280px] overflow-y-auto py-1">
                {columns.map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c.key}
                    checked={visibleSet.has(c.key)}
                    onCheckedChange={(v) => onToggleVisible(c.key, v === true)}
                    className="text-xs"
                    onSelect={(e) => e.preventDefault()}
                  >
                    <span className="flex-1 truncate">{c.label}</span>
                    {c.custom && (
                      <span className="ml-1 text-[9px] uppercase text-violet-600 dark:text-violet-400">custom</span>
                    )}
                  </DropdownMenuCheckboxItem>
                ))}
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-xs" onClick={() => toggleAllVisible(true)}>
                <Eye className="h-3.5 w-3.5 mr-2" /> Show all
              </DropdownMenuItem>
              <DropdownMenuItem className="text-xs" onClick={() => toggleAllVisible(false)}>
                <EyeOff className="h-3.5 w-3.5 mr-2" /> Hide all
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="outline"
            size="sm"
            className="h-8 px-2"
            onClick={() => table.setColumnPinning({ left: [], right: [] })}
            title="Reset pinning"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Filter row — one input per visible, filterable column */}
      <div className="flex flex-wrap gap-2">
        {orderedVisibleKeys
          .filter((k) => colByKey.get(k)?.filterable)
          .map((k) => {
            const col = colByKey.get(k)!;
            return (
              <div key={`f-${k}`} className="flex flex-col gap-1">
                <label className="text-[10px] uppercase tracking-wider text-muted-foreground">{col.label}</label>
                <Input
                  value={filterValues[k] ?? ""}
                  onChange={(e) => {
                    const next = { ...filterValues, [k]: e.target.value };
                    setFilterValues(next);
                    onFiltersChange(next);
                  }}
                  placeholder="Filter…"
                  className="h-7 w-[150px] text-xs"
                />
              </div>
            );
          })}
      </div>

      {/* The table */}
      <div className="rounded-md border overflow-x-auto">
        <Table style={{ width: "max-content", minWidth: "100%" }}>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id} className="bg-muted/40 hover:bg-muted/40">
                {hg.headers.map((h) => {
                  const sortDir = h.column.getIsSorted();
                  const col = colByKey.get(h.column.id);
                  return (
                    <TableHead
                      key={h.id}
                      style={{ width: h.getSize(), minWidth: h.getSize() }}
                      className={cn(
                        "relative font-semibold text-xs uppercase tracking-wider group",
                        h.column.getIsPinned() === "left" && "sticky left-0 bg-muted/60 backdrop-blur z-20",
                        h.column.getIsPinned() === "right" && "sticky right-0 bg-muted/60 backdrop-blur z-20",
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        {h.isPlaceholder ? null : h.column.id === "__row_actions__" ? (
                          // The actions column just renders its header label;
                          // no sort, no per-column dropdown, no resize handle.
                          flexRender(h.column.columnDef.header, h.getContext())
                        ) : (
                          <>
                            <button
                              type="button"
                              className={cn(
                                "flex items-center gap-1 select-none",
                                h.column.getCanSort() && "cursor-pointer hover:text-foreground",
                              )}
                              onClick={h.column.getToggleSortingHandler()}
                            >
                              {flexRender(h.column.columnDef.header, h.getContext())}
                              {h.column.getCanSort() && (
                                sortDir === "asc" ? <ChevronUp className="h-3 w-3" />
                                : sortDir === "desc" ? <ChevronDown className="h-3 w-3" />
                                : <ChevronsUpDown className="h-3 w-3 text-muted-foreground/50" />
                              )}
                            </button>
                            {/* Per-column dropdown for quick pin/hide/reset width */}
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  className="opacity-0 group-hover:opacity-100 transition rounded p-0.5 hover:bg-muted"
                                  title="Column options"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <MoreVertical className="h-3 w-3 text-muted-foreground" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuLabel className="text-xs flex items-center gap-1.5">
                                  {col?.custom && (
                                    <span className="inline-flex rounded-full bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300 px-1.5 py-0 text-[9px] uppercase">
                                      custom
                                    </span>
                                  )}
                                  {col?.label ?? h.column.id}
                                </DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-xs"
                                  onClick={() => onCyclePin(h.column.id)}
                                >
                                  {(() => {
                                    const p = config.pinned[h.column.id] ?? col?.pinSide ?? "none";
                                    return p !== "none"
                                      ? <><PinOff className="h-3.5 w-3.5 mr-2" /> Unpin (now {p})</>
                                      : <><Pin className="h-3.5 w-3.5 mr-2" /> Pin to left</>;
                                  })()}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-xs"
                                  onClick={() => onResetColumnWidth(h.column.id)}
                                >
                                  <RotateCcw className="h-3.5 w-3.5 mr-2" /> Reset width
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-xs text-destructive focus:text-destructive"
                                  onClick={() => onToggleVisible(h.column.id, false)}
                                >
                                  <EyeOff className="h-3.5 w-3.5 mr-2" /> Hide column
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </>
                        )}
                      </div>
                      {/* Resize handle — hidden for the actions column */}
                      {h.column.id !== "__row_actions__" && (
                        <div
                          onPointerDown={h.getResizeHandler()}
                          onDoubleClick={() => {
                            const w = colByKey.get(h.column.id)?.defaultWidth ?? 160;
                            table.setColumnSizing((prev) => ({ ...prev, [h.column.id]: w }));
                            onColumnResize(h.column.id, w);
                          }}
                          className="absolute right-0 top-0 h-full w-1 cursor-col-resize bg-transparent hover:bg-primary/40 active:bg-primary"
                        />
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <TableRow key={`sk-${i}`}>
                  {orderedVisibleKeys.map((k) => (
                    <TableCell key={k} style={{ width: colSizing[k] ?? colByKey.get(k)?.defaultWidth }}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={orderedVisibleKeys.length + (onEditRow || onDeleteRow ? 1 : 0)} className="text-center text-muted-foreground py-12">
                  No rows match the current filters.
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} className={cn("hover:bg-muted/40", config.density === "compact" && "py-1")}>
                  {row.getVisibleCells().map((cell) => {
                    const col = colByKey.get(cell.column.id)!;
                    return (
                      <TableCell
                        key={cell.id}
                        style={{ width: cell.column.getSize(), minWidth: cell.column.getSize() }}
                        className={cn(
                          config.density === "compact" && "py-1.5",
                          cell.column.getIsPinned() === "left" && "sticky left-0 bg-background z-10",
                          cell.column.getIsPinned() === "right" && "sticky right-0 bg-background z-10",
                          col?.custom && "bg-violet-50/40 dark:bg-violet-950/10",
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="text-xs text-muted-foreground">
        Drag the right edge of any column header to resize. Double-click to reset to default width. Click a header to sort. Hover a header and click the ⋮ icon for quick pin/hide/reset. Toggle visibility and reorder via the “Customize columns” dialog.
      </div>
    </div>
  );
}
