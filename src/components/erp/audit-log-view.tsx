"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  History, Filter, RefreshCw, ChevronRight, ChevronDown,
  User, FileEdit, Trash2, Eye, Save, Star, Bookmark,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Action badges + icons
// ---------------------------------------------------------------------------

const ACTION_META: Record<string, { icon: React.ComponentType<{ className?: string }>; tone: string; label: string }> = {
  row_created:        { icon: FileEdit,  tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300", label: "Created row" },
  row_updated:        { icon: FileEdit,  tone: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",        label: "Updated row" },
  row_deleted:        { icon: Trash2,    tone: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",            label: "Deleted row" },
  view_pref_saved:    { icon: Save,      tone: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",            label: "Saved view" },
  view_pref_reset:    { icon: Eye,       tone: "bg-muted text-muted-foreground",                                                 label: "Reset view" },
  view_preset_created:{ icon: Bookmark,  tone: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",     label: "Created preset" },
  view_preset_updated:{ icon: Save,      tone: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",            label: "Updated preset" },
  view_preset_deleted:{ icon: Trash2,    tone: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",             label: "Deleted preset" },
};
function actionMeta(action: string) {
  return ACTION_META[action] ?? { icon: History, tone: "bg-muted text-muted-foreground", label: action };
}

// ---------------------------------------------------------------------------
// Entry component — expandable to show before/after JSON
// ---------------------------------------------------------------------------

interface AuditEntry {
  id: string;
  userId: string;
  userName: string;
  userEmail: string | null;
  userRole: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  createdAt: string;
}

function Entry({ e }: { e: AuditEntry }) {
  const [expanded, setExpanded] = React.useState(false);
  const meta = actionMeta(e.action);
  const Icon = meta.icon;
  const time = new Date(e.createdAt);
  const rel = relativeTime(time);
  const abs = time.toLocaleString();

  const moduleKey = e.entity.startsWith("module:")
    ? e.entity.slice("module:".length)
    : e.entity;

  return (
    <div className="rounded-md border bg-card">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/40 transition"
      >
        <span className={cn("inline-flex items-center justify-center rounded-md p-1.5 shrink-0", meta.tone)}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium">{meta.label}</span>
            <Badge variant="outline" className="text-[10px] uppercase tracking-wider">{moduleKey}</Badge>
            {e.entityId && (
              <span className="text-xs text-muted-foreground font-mono truncate max-w-[200px]">
                #{e.entityId}
              </span>
            )}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1">
              <User className="h-3 w-3" /> {e.userName}
              {e.userRole && <span className="text-[10px] uppercase tracking-wider text-muted-foreground/70">{e.userRole}</span>}
            </span>
            <span>·</span>
            <span title={abs}>{rel}</span>
          </div>
        </div>
        {expanded ? <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" /> : <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />}
      </button>
      {expanded && (e.before !== null || e.after !== null) && (
        <div className="px-3 pb-3 pt-1 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
          {e.before !== null && e.before !== undefined && (
            <div className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Before</span>
              <pre className="bg-muted/40 rounded-md p-2 overflow-x-auto text-[10px] font-mono leading-snug">
                {JSON.stringify(e.before, null, 2)}
              </pre>
            </div>
          )}
          {e.after !== null && e.after !== undefined && (
            <div className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">After</span>
              <pre className="bg-muted/40 rounded-md p-2 overflow-x-auto text-[10px] font-mono leading-snug">
                {JSON.stringify(e.after, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function relativeTime(d: Date): string {
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`;
  return d.toLocaleDateString("en-CA");
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function AuditLogView() {
  const [actionFilter, setActionFilter] = React.useState<string>("all");
  const [moduleFilter, setModuleFilter] = React.useState<string>("");
  const [search, setSearch] = React.useState("");

  const params = new URLSearchParams({ limit: "200" });
  if (actionFilter !== "all") params.set("action", actionFilter);
  if (moduleFilter.trim()) params.set("module", moduleFilter.trim());

  const q = useQuery({
    queryKey: ["audit-log", actionFilter, moduleFilter],
    queryFn: async () => {
      const r = await fetch(`/api/audit-log?${params.toString()}`);
      return (await r.json()) as { entries: AuditEntry[]; total: number };
    },
    staleTime: 5_000,
  });

  const entries = q.data?.entries ?? [];

  // Client-side search across user / entity / action / JSON contents.
  const filtered = React.useMemo(() => {
    if (!search.trim()) return entries;
    const s = search.toLowerCase();
    return entries.filter((e) => {
      const blob = `${e.userName} ${e.action} ${e.entity} ${e.entityId ?? ""} ${JSON.stringify(e.before)} ${JSON.stringify(e.after)}`.toLowerCase();
      return blob.includes(s);
    });
  }, [entries, search]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3 justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-semibold">Immutable System Audit Trail</h1>
            <Badge variant="outline" className="text-xs">Admin, RBAC & Dashboards</Badge>
            <Badge variant="secondary" className="text-xs">
              <History className="h-3 w-3 mr-1" /> {q.data?.total ?? 0} entries
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Every CRUD operation, view-preference change, and view-preset edit
            is recorded here with the full before/after payload.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => q.refetch()} disabled={q.isFetching}>
          <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", q.isFetching && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <Filter className="h-3.5 w-3.5 text-muted-foreground" />
        <Select value={actionFilter} onValueChange={setActionFilter}>
          <SelectTrigger className="w-[180px] h-8 text-xs">
            <SelectValue placeholder="Action" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs">All actions</SelectItem>
            <SelectItem value="row_created" className="text-xs">Created row</SelectItem>
            <SelectItem value="row_updated" className="text-xs">Updated row</SelectItem>
            <SelectItem value="row_deleted" className="text-xs">Deleted row</SelectItem>
            <SelectItem value="view_pref_saved" className="text-xs">Saved view pref</SelectItem>
            <SelectItem value="view_pref_reset" className="text-xs">Reset view pref</SelectItem>
            <SelectItem value="view_preset_created" className="text-xs">Created preset</SelectItem>
            <SelectItem value="view_preset_updated" className="text-xs">Updated preset</SelectItem>
            <SelectItem value="view_preset_deleted" className="text-xs">Deleted preset</SelectItem>
          </SelectContent>
        </Select>
        <Input
          placeholder="Filter by module key…"
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="h-8 w-[180px] text-xs"
        />
        <Input
          placeholder="Search user / entity / payload…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-8 w-[200px] text-xs"
        />
      </div>

      {/* List */}
      {q.isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
          No audit entries match the current filters.
        </div>
      ) : (
        <ScrollArea className="max-h-[70vh]">
          <div className="flex flex-col gap-2 pr-2">
            {filtered.map((e) => <Entry key={e.id} e={e} />)}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}
