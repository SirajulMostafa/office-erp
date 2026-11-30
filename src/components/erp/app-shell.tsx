"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Handshake, KanbanSquare, Users, Clock, Wallet, UserCog, Bug, Laptop, FolderLock, ShieldCheck,
  ChevronDown, ChevronRight, Search, LayoutGrid, Building2, Command, Crown,
  LogOut, User as UserIcon, ShieldCheck as ShieldIcon,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  useModules, useMe, usePermissionsMatrix,
} from "@/hooks/use-erp";
import { ModuleListPage } from "@/components/erp/module-list-page";
import { AuditLogView } from "@/components/erp/audit-log-view";
import { Dashboard } from "@/components/erp/dashboard";
import { CommandPalette } from "@/components/erp/command-palette";
import { AttendanceView } from "@/components/erp/attendance-view";
import { LeaveView } from "@/components/erp/leave-view";
import { HolidaysView } from "@/components/erp/holidays-view";
import { PermissionsView } from "@/components/erp/permissions-view";
import type { DomainMeta, ModuleMeta } from "@/lib/types";

const DOMAIN_ICONS: Record<number, LucideIcon> = {
  1: Handshake, 2: KanbanSquare, 3: Users, 4: Clock, 5: Wallet,
  6: UserCog, 7: Bug, 8: Laptop, 9: FolderLock, 10: ShieldCheck,
};

const roleTone: Record<string, string> = {
  SUPER_ADMIN: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  FINANCE:     "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  HR:          "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  PM:          "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  DEVELOPER:   "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
  GUEST:       "bg-muted text-muted-foreground",
};

interface Props {
  selected: string | null;
  onSelect: (key: string) => void;
}

export function AppShell({ selected, onSelect }: Props) {
  const router = useRouter();
  const { data: modData, isLoading } = useModules();
  const { data: meData } = useMe();
  const permsQ = usePermissionsMatrix();

  const [filter, setFilter] = React.useState("");
  const [openDomains, setOpenDomains] = React.useState<Set<number>>(new Set([1]));
  const [paletteOpen, setPaletteOpen] = React.useState(false);

  const domains: DomainMeta[] = modData?.domains ?? [];
  const modules: ModuleMeta[] = modData?.modules ?? [];
  const perms = permsQ.data?.matrix ?? {};

  const visibleModules = React.useMemo(() => {
    if (!permsQ.data) return modules;
    return modules.filter((m) => perms[m.key]?.read === true);
  }, [modules, perms, permsQ.data]);

  React.useEffect(() => {
    if (!selected) return;
    const m = visibleModules.find((m) => m.key === selected);
    if (m && !openDomains.has(m.domainIndex)) {
      setOpenDomains((prev) => new Set(prev).add(m.domainIndex));
    }
  }, [selected, visibleModules, openDomains]);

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

  const accessibleCount = visibleModules.length;

  const meUser = meData?.user;
  const userRole = meUser?.role ?? "DEVELOPER";
  const userInitials = (meUser?.name ?? "?")
    .split(" ")
    .map((p) => p[0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen flex flex-col bg-muted/30">
      <header className="sticky top-0 z-30 flex items-center gap-3 px-4 h-14 border-b bg-background/90 backdrop-blur">
        <button type="button" className="flex items-center gap-2 hover:opacity-80 transition" onClick={() => onSelect("")} title="Back to Dashboard">
          <Building2 className="h-5 w-5 text-primary" />
          <span className="font-semibold hidden sm:inline">Office ERP</span>
        </button>
        <Badge variant="secondary" className="text-[10px] hidden md:inline-flex">User-Based Dynamic Columns</Badge>

        <div className="ml-4 hidden md:flex flex-1 max-w-md">
          <button type="button" onClick={() => setPaletteOpen(true)} className="w-full h-8 px-3 rounded-md border bg-muted/40 hover:bg-muted text-xs text-muted-foreground flex items-center gap-2 transition" title="Open command palette (Ctrl+K / Cmd+K)">
            <Search className="h-3.5 w-3.5" />
            <span className="flex-1 text-left">Jump to a module…</span>
            <kbd className="inline-flex items-center gap-0.5 text-[10px] font-mono bg-background border rounded px-1.5 py-0.5"><Command className="h-2.5 w-2.5" /> K</kbd>
          </button>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-8 px-2 md:hidden" onClick={() => setPaletteOpen(true)} title="Open command palette"><Command className="h-3.5 w-3.5" /></Button>
          <Button variant="ghost" size="sm" className="h-8 px-2" onClick={() => onSelect("")} title="Go to Dashboard"><Crown className="h-3.5 w-3.5 text-amber-500" /><span className="ml-1 text-xs hidden lg:inline">Dashboard</span></Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="h-8 px-1.5 rounded-md hover:bg-muted/60 text-xs flex items-center gap-2 transition" title="Account">
                <span className="size-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-[10px] font-semibold">{userInitials}</span>
                <span className="hidden sm:flex flex-col items-start leading-tight">
                  <span className="font-medium text-foreground">{meUser?.name ?? "Guest"}</span>
                  <span className="text-[10px] text-muted-foreground">{userRole}</span>
                </span>
                {meUser?.twoFactorEnabled && <ShieldIcon className="h-3 w-3 text-emerald-600" title="2FA enabled" />}
                <ChevronDown className="h-3 w-3 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="text-xs">
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium text-foreground">{meUser?.name}</span>
                  <span className="text-muted-foreground">{meUser?.email}</span>
                  <span className="flex items-center gap-1.5 mt-1">
                    <span className={cn("inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-medium", roleTone[userRole])}>{userRole}</span>
                    {meUser?.twoFactorEnabled && <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-600 dark:text-emerald-400"><ShieldIcon className="size-2.5" /> 2FA</span>}
                  </span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild><Link href="/profile"><UserIcon className="size-3.5 mr-2" /> My profile & 2FA</Link></DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); router.push("/login"); router.refresh(); }} className="text-destructive focus:text-destructive"><LogOut className="size-3.5 mr-2" /> Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        <aside className="w-[280px] shrink-0 border-r bg-background hidden lg:flex lg:flex-col">
          <div className="p-3 border-b">
            <div className="flex items-center gap-2 mb-2">
              <LayoutGrid className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-semibold">Modules</span>
              <Badge variant="outline" className="ml-auto text-[10px]" title={`${accessibleCount} accessible to your role`}>{accessibleCount}/{modules.length}</Badge>
            </div>
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Find a module…" value={filter} onChange={(e) => setFilter(e.target.value)} className="h-8 pl-7 text-xs" />
            </div>
            {/* My Permissions quick link — visible to all users */}
            <button type="button" onClick={() => onSelect("permission_matrix")} className="mt-2 w-full flex items-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] text-muted-foreground hover:bg-muted/60 hover:text-foreground transition">
              <ShieldCheck className="size-3" />
              <span className="flex-1 text-left">My role: {userRole}</span>
              <span className="text-[9px] uppercase">View permissions →</span>
            </button>
          </div>
          <ScrollArea className="flex-1">
            <nav className="p-2">
              {isLoading ? (
                <div className="p-4 text-xs text-muted-foreground">Loading modules…</div>
              ) : accessibleCount === 0 ? (
                <div className="p-4 text-xs text-muted-foreground">No modules accessible to this role. Ask an admin to grant you a higher-privilege role.</div>
              ) : (
                domains.map((d) => {
                  const Icon = DOMAIN_ICONS[d.index] ?? LayoutGrid;
                  const inDomain = visibleModules.filter((m) => m.domainIndex === d.index);
                  const visibleInDomain = inDomain.filter((m) => filteredKeys.has(m.key));
                  if (inDomain.length === 0) return null;
                  if (filter.trim() && visibleInDomain.length === 0) return null;
                  const open = openDomains.has(d.index);
                  return (
                    <Collapsible key={d.index} open={open} onOpenChange={(o) => setOpenDomains((prev) => { const next = new Set(prev); if (o) next.add(d.index); else next.delete(d.index); return next; })}>
                      <CollapsibleTrigger asChild>
                        <button type="button" className={cn("w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs font-medium hover:bg-muted/60 transition")}>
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
                                <button type="button" onClick={() => onSelect(m.key)} className={cn("w-full text-left px-2 py-1.5 rounded-md text-xs transition flex items-center gap-2", active ? "bg-primary text-primary-foreground" : "hover:bg-muted/60 text-foreground/90")} title={m.description}>
                                  <span className="truncate flex-1">{m.name}</span>
                                  {m.seeded && <span className={cn("text-[9px] px-1 rounded-full font-medium uppercase", active ? "bg-primary-foreground/20" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300")}>seed</span>}
                                  {m.kind === "audit_log" && <span className={cn("text-[9px] px-1 rounded-full font-medium uppercase", active ? "bg-primary-foreground/20" : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300")}>audit</span>}
                                  {m.kind === "permission_matrix" && <span className={cn("text-[9px] px-1 rounded-full font-medium uppercase", active ? "bg-primary-foreground/20" : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300")}>rbac</span>}
                                  {(m.key === "leave_requests" || m.key === "timesheet_approval" || m.key === "expense_approval") && perms[m.key]?.update === true && <span className={cn("text-[9px] px-1 rounded-full font-medium uppercase", active ? "bg-primary-foreground/20" : "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300")}>approve</span>}
                                  {m.key === "bulk_io" && <span className={cn("text-[9px] px-1 rounded-full font-medium uppercase", active ? "bg-primary-foreground/20" : "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300")}>io</span>}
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

        <div className="lg:hidden flex items-center gap-2 p-2 overflow-x-auto border-b bg-background sticky top-14 z-20">
          <button type="button" onClick={() => onSelect("")} className={cn("shrink-0 px-2.5 py-1.5 rounded-md text-xs border transition flex items-center gap-1.5", !selected ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted")}><Crown className="h-3 w-3" /> Home</button>
          {visibleModules.slice(0, 12).map((m) => (
            <button key={m.key} type="button" onClick={() => onSelect(m.key)} className={cn("shrink-0 px-2.5 py-1.5 rounded-md text-xs border transition", selected === m.key ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted")}>{m.name}</button>
          ))}
        </div>

        <main className="flex-1 min-w-0 p-4 sm:p-6 overflow-x-hidden">
          {selected ? (
            (() => {
              const mod = visibleModules.find((m) => m.key === selected) ?? modules.find((m) => m.key === selected);
              if (mod?.kind === "audit_log") return <AuditLogView />;
              if (mod?.kind === "attendance") return <AttendanceView />;
              if (mod?.kind === "attendance_summary") return <AttendanceView />;
              if (mod?.kind === "leave") return <LeaveView showQueue={mod.key === "leave_requests"} />;
              if (mod?.kind === "leave_balance") return <LeaveView showQueue={false} />;
              if (mod?.kind === "holidays") return <HolidaysView />;
              if (mod?.kind === "permission_matrix") return <PermissionsView showFullMatrix={true} />;
              return <ModuleListPage key={selected} moduleKey={selected} />;
            })()
          ) : (
            <Dashboard onOpenModule={(k) => onSelect(k)} />
          )}
        </main>
      </div>

      <footer className="mt-auto px-4 py-2.5 border-t bg-background text-xs text-muted-foreground flex flex-wrap items-center gap-2 justify-between">
        <span>Office ERP — per-user, per-module dynamic column layouts. {accessibleCount} accessible modules across {domains.length} domains.</span>
        <span className="hidden sm:inline">Press <kbd className="font-mono bg-muted border rounded px-1 py-0.5 text-[10px]">⌘K</kbd> to jump to any module.</span>
      </footer>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} domains={domains} modules={visibleModules} onPick={(k) => onSelect(k)} />
    </div>
  );
}
