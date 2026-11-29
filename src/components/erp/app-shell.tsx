"use client";

import * as React from "react";
import {
  Handshake, KanbanSquare, Users, Clock, Wallet, UserCog, Bug, Laptop, FolderLock, ShieldCheck,
  ChevronDown, ChevronRight, Search, LayoutGrid, Building2, Command, Crown, type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  useModules, useUsers, useMe, usePermissionsMatrix,
} from "@/hooks/use-erp";
import { ModuleListPage } from "@/components/erp/module-list-page";
import { AuditLogView } from "@/components/erp/audit-log-view";
import { Dashboard } from "@/components/erp/dashboard";
import { CommandPalette } from "@/components/erp/command-palette";
import type { DomainMeta, ModuleMeta, UserMeta } from "@/lib/types";

// Domain icons — keyed by `index` so we can look up regardless of icon string.
const DOMAIN_ICONS: Record<number, LucideIcon> = {
  1: Handshake, 2: KanbanSquare, 3: Users, 4: Clock, 5: Wallet,
  6: UserCog, 7: Bug, 8: Laptop, 9: FolderLock, 10: ShieldCheck,
};

interface Props {
  selected: string | null;
  onSelect: (key: string) => void;
  userId: string | null;
  onUserChange: (id: string) => void;
}

const roleTone: Record<string, string> = {
  SUPER_ADMIN: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  FINANCE:     "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  HR:          "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  PM:          "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  DEVELOPER:   "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
  GUEST:       "bg-muted text-muted-foreground",
};

export function AppShell({ selected, onSelect, userId, onUserChange }: Props) {
  const { data: modData, isLoading } = useModules();
  const { data: usersData } = useUsers();
  const { data: meData } = useMe(userId);
  // Permissions matrix — used to filter the sidebar to modules the user can read.
  const permsQ = usePermissionsMatrix(userId);

  const [filter, setFilter] = React.useState("");
  const [openDomains, setOpenDomains] = React.useState<Set<number>>(new Set([1]));
  const [paletteOpen, setPaletteOpen] = React.useState(false);

  const domains: DomainMeta[] = modData?.domains ?? [];
  const modules: ModuleMeta[] = modData?.modules ?? [];
  const perms = permsQ.data?.matrix ?? {};

  // Filter modules to those the current user can read. Modules with no
  // permission row (e.g. server hasn't responded yet) are hidden to be safe —
  // the API would 403 anyway.
  const visibleModules = React.useMemo(() => {
    if (!permsQ.data) return modules;
    return modules.filter((m) => perms[m.key]?.read === true);
  }, [modules, perms, permsQ.data]);

  // Open the domain that contains the selected module.
  React.useEffect(() => {
    if (!selected) return;
    const m = visibleModules.find((m) => m.key === selected);
    if (m && !openDomains.has(m.domainIndex)) {
      setOpenDomains((prev) => new Set(prev).add(m.domainIndex));
    }
  }, [selected, visibleModules, openDomains]);

  // Global Cmd+K / Ctrl+K shortcut to open the command palette.
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filtered = visibleModules.filter((m) =>
    !filter.trim() ||
    m.name.toLowerCase().includes(filter.toLowerCase()) ||
    m.domain.toLowerCase().includes(filter.toLowerCase()) ||
    m.key.toLowerCase().includes(filter.toLowerCase()),
  );
  const filteredKeys = new Set(filtered.map((m) => m.key));

  const users: UserMeta[] = usersData?.users ?? [];

  // Number of accessible modules for the role badge in the sidebar header.
  const accessibleCount = visibleModules.length;

  return (
    <div className="min-h-screen flex flex-col bg-muted/30">
      {/* Top bar */}
      <header className="sticky top-0 z-30 flex items-center gap-3 px-4 h-14 border-b bg-background/90 backdrop-blur">
        <button
          type="button"
          className="flex items-center gap-2 hover:opacity-80 transition"
          onClick={() => onSelect("")}
          title="Back to Dashboard"
        >
          <Building2 className="h-5 w-5 text-primary" />
          <span className="font-semibold hidden sm:inline">Office ERP</span>
        </button>
        <Badge variant="secondary" className="text-[10px] hidden md:inline-flex">User-Based Dynamic Columns</Badge>

        {/* Centered: Quick-nav (Cmd+K) */}
        <div className="ml-4 hidden md:flex flex-1 max-w-md">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="w-full h-8 px-3 rounded-md border bg-muted/40 hover:bg-muted text-xs text-muted-foreground flex items-center gap-2 transition"
            title="Open command palette (Ctrl+K / Cmd+K)"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="flex-1 text-left">Jump to a module…</span>
            <kbd className="inline-flex items-center gap-0.5 text-[10px] font-mono bg-background border rounded px-1.5 py-0.5">
              <Command className="h-2.5 w-2.5" /> K
            </kbd>
          </button>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {/* Mobile quick-nav trigger */}
          <Button
            variant="outline"
            size="sm"
            className="h-8 px-2 md:hidden"
            onClick={() => setPaletteOpen(true)}
            title="Open command palette"
          >
            <Command className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2"
            onClick={() => onSelect("")}
            title="Go to Dashboard"
          >
            <Crown className="h-3.5 w-3.5 text-amber-500" />
            <span className="ml-1 text-xs hidden lg:inline">Dashboard</span>
          </Button>
          <span className="text-xs text-muted-foreground hidden sm:inline">Viewing as</span>
          <Select value={userId ?? ""} onValueChange={onUserChange}>
            <SelectTrigger className="w-[220px] h-8 text-xs">
              <SelectValue placeholder="Pick a user" />
            </SelectTrigger>
            <SelectContent>
              {users.map((u) => (
                <SelectItem key={u.id} value={u.id} className="text-xs">
                  <span className="flex items-center gap-2">
                    <span className={cn("inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-medium", roleTone[u.role])}>
                      {u.role}
                    </span>
                    {u.name}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {meData?.user && (
            <Badge variant="outline" className="hidden md:inline-flex">
              {meData.user.email}
            </Badge>
          )}
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <aside className="w-[280px] shrink-0 border-r bg-background hidden lg:flex lg:flex-col">
          <div className="p-3 border-b">
            <div className="flex items-center gap-2 mb-2">
              <LayoutGrid className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-semibold">Modules</span>
              <Badge variant="outline" className="ml-auto text-[10px]" title={`${accessibleCount} accessible to your role`}>
                {accessibleCount}/{modules.length}
              </Badge>
            </div>
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Find a module…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="h-8 pl-7 text-xs"
              />
            </div>
          </div>
          <ScrollArea className="flex-1">
            <nav className="p-2">
              {isLoading ? (
                <div className="p-4 text-xs text-muted-foreground">Loading modules…</div>
              ) : accessibleCount === 0 ? (
                <div className="p-4 text-xs text-muted-foreground">
                  No modules accessible to this role. Switch users in the top-right to explore.
                </div>
              ) : (
                domains.map((d) => {
                  const Icon = DOMAIN_ICONS[d.index] ?? LayoutGrid;
                  const inDomain = visibleModules.filter((m) => m.domainIndex === d.index);
                  const visibleInDomain = inDomain.filter((m) => filteredKeys.has(m.key));
                  if (inDomain.length === 0) return null;
                  if (filter.trim() && visibleInDomain.length === 0) return null;
                  const open = openDomains.has(d.index);
                  return (
                    <Collapsible
                      key={d.index}
                      open={open}
                      onOpenChange={(o) =>
                        setOpenDomains((prev) => {
                          const next = new Set(prev);
                          if (o) next.add(d.index); else next.delete(d.index);
                          return next;
                        })
                      }
                    >
                      <CollapsibleTrigger asChild>
                        <button
                          type="button"
                          className={cn(
                            "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs font-medium hover:bg-muted/60 transition",
                          )}
                        >
                          <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="flex-1 text-left truncate">{d.name}</span>
                          <Badge variant="outline" className="text-[10px]">{inDomain.length}</Badge>
                          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                        </button>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <ul className="ml-2 my-1 border-l pl-1 flex flex-col gap-0.5">
                          {inDomain.map((m) => {
                            if (filter.trim() && !filteredKeys.has(m.key)) return null;
                            const active = selected === m.key;
                            return (
                              <li key={m.key}>
                                <button
                                  type="button"
                                  onClick={() => onSelect(m.key)}
                                  className={cn(
                                    "w-full text-left px-2 py-1.5 rounded-md text-xs transition flex items-center gap-2",
                                    active
                                      ? "bg-primary text-primary-foreground"
                                      : "hover:bg-muted/60 text-foreground/90",
                                  )}
                                  title={m.description}
                                >
                                  <span className="truncate flex-1">{m.name}</span>
                                  {m.seeded && (
                                    <span className={cn(
                                      "text-[9px] px-1 rounded-full font-medium uppercase",
                                      active ? "bg-primary-foreground/20" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
                                    )}>
                                      seed
                                    </span>
                                  )}
                                  {m.kind === "audit_log" && (
                                    <span className={cn(
                                      "text-[9px] px-1 rounded-full font-medium uppercase",
                                      active ? "bg-primary-foreground/20" : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
                                    )}>
                                      audit
                                    </span>
                                  )}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </CollapsibleContent>
                    </Collapsible>
                  );
                })
              )}
            </nav>
          </ScrollArea>
        </aside>

        {/* Mobile sidebar — horizontal scroll */}
        <div className="lg:hidden flex items-center gap-2 p-2 overflow-x-auto border-b bg-background sticky top-14 z-20">
          <button
            type="button"
            onClick={() => onSelect("")}
            className={cn(
              "shrink-0 px-2.5 py-1.5 rounded-md text-xs border transition flex items-center gap-1.5",
              !selected ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted",
            )}
          >
            <Crown className="h-3 w-3" /> Home
          </button>
          {visibleModules.slice(0, 12).map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => onSelect(m.key)}
              className={cn(
                "shrink-0 px-2.5 py-1.5 rounded-md text-xs border transition",
                selected === m.key ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted",
              )}
            >
              {m.name}
            </button>
          ))}
        </div>

        {/* Content */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 overflow-x-hidden">
          {selected ? (
            (() => {
              const mod = visibleModules.find((m) => m.key === selected) ?? modules.find((m) => m.key === selected);
              if (mod?.kind === "audit_log") {
                return <AuditLogView />;
              }
              return <ModuleListPage key={selected} moduleKey={selected} userId={userId} />;
            })()
          ) : (
            <Dashboard onOpenModule={(k) => onSelect(k)} userId={userId} />
          )}
        </main>
      </div>

      {/* Sticky footer */}
      <footer className="mt-auto px-4 py-2.5 border-t bg-background text-xs text-muted-foreground flex flex-wrap items-center gap-2 justify-between">
        <span>
          Office ERP — per-user, per-module dynamic column layouts. {accessibleCount} accessible modules across {domains.length} domains.
        </span>
        <span className="hidden sm:inline">
          Press <kbd className="font-mono bg-muted border rounded px-1 py-0.5 text-[10px]">⌘K</kbd> to jump to any module.
        </span>
      </footer>

      {/* Command palette (Cmd+K) */}
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        domains={domains}
        modules={visibleModules}
        onPick={(k) => onSelect(k)}
      />
    </div>
  );
}
