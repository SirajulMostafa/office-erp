"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  LogIn, LogOut, Calendar, Loader2, MapPin, AlertTriangle, Coffee,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle,
} from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const fmtTime = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
};
const fmtDate = (iso: string | null) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-CA");
};

type Mode = "OFFICE" | "WFH" | "WEEKEND";

interface TodayData {
  attendance: {
    id: string;
    checkInAt: string | null;
    checkOutAt: string | null;
    mode: Mode;
    status: string;
    workHours: number;
    lateMinutes: number;
    earlyMinutes: number;
    overtimeMinutes: number;
  } | null;
  hasCheckedIn: boolean;
  hasCheckedOut: boolean;
}

export function AttendanceView() {
  const qc = useQueryClient();
  const today = useQuery<TodayData>({
    queryKey: ["attendance", "today"],
    queryFn: async () => {
      const r = await fetch("/api/attendance/today");
      return r.json();
    },
    staleTime: 30_000,
  });
  const [mode, setMode] = React.useState<Mode>("OFFICE");
  const [clockingIn, setClockingIn] = React.useState(false);
  const [clockingOut, setClockingOut] = React.useState(false);

  const checkInMut = useMutation({
    mutationFn: async (m: Mode) => {
      const r = await fetch("/api/attendance/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: m }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Failed to check in");
      return data;
    },
    onMutate: () => setClockingIn(true),
    onSettled: () => setClockingIn(false),
    onSuccess: (data) => {
      toast.success(data.message ?? "Checked in.");
      qc.invalidateQueries({ queryKey: ["attendance", "today"] });
    },
    onError: (e) => toast.error("Failed to check in", { description: String(e) }),
  });

  const checkOutMut = useMutation({
    mutationFn: async (breakMinutes: number) => {
      const r = await fetch("/api/attendance/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ breakMinutes }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Failed to check out");
      return data;
    },
    onMutate: () => setClockingOut(true),
    onSettled: () => setClockingOut(false),
    onSuccess: (data) => {
      toast.success(data.message ?? "Checked out.");
      qc.invalidateQueries({ queryKey: ["attendance", "today"] });
    },
    onError: (e) => toast.error("Failed to check out", { description: String(e) }),
  });

  const [breakMinutes, setBreakMinutes] = React.useState(60);

  const att = today.data?.attendance;
  const hasCheckedIn = today.data?.hasCheckedIn ?? false;
  const hasCheckedOut = today.data?.hasCheckedOut ?? false;
  const now = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="container mx-auto py-8 max-w-3xl">
      <h1 className="text-2xl font-semibold mb-1">Daily attendance</h1>
      <p className="text-sm text-muted-foreground mb-6">
        Today is {new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}.
        The office day starts at <strong>09:30</strong>. Any check-in after 09:45 is flagged as <strong>late</strong>.
      </p>

      {/* Today's check-in / check-out card */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Today&apos;s clock</span>
            {att && (
              <Badge variant={att.status === "LATE" ? "destructive" : att.status === "EARLY_DEPARTURE" ? "secondary" : "default"}>
                {att.status.replace(/_/g, " ")}
              </Badge>
            )}
          </CardTitle>
          <CardDescription>
            {hasCheckedIn && hasCheckedOut
              ? `You worked ${att?.workHours ?? 0}h today.`
              : hasCheckedIn
              ? `Checked in at ${fmtTime(att?.checkInAt ?? null)}. Don't forget to check out before leaving.`
              : "Not yet checked in today."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-md border p-3 bg-muted/30">
              <div className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <LogIn className="size-3" /> Check-in
              </div>
              <div className="text-xl font-semibold tabular-nums mt-1">
                {fmtTime(att?.checkInAt ?? null)}
              </div>
              {att && att.lateMinutes > 0 && (
                <div className="text-xs text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-1">
                  <AlertTriangle className="size-3" /> {att.lateMinutes} min late
                </div>
              )}
            </div>
            <div className="rounded-md border p-3 bg-muted/30">
              <div className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <LogOut className="size-3" /> Check-out
              </div>
              <div className="text-xl font-semibold tabular-nums mt-1">
                {fmtTime(att?.checkOutAt ?? null)}
              </div>
              {att && att.earlyMinutes > 0 && (
                <div className="text-xs text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-1">
                  <AlertTriangle className="size-3" /> {att.earlyMinutes} min early
                </div>
              )}
              {att && att.overtimeMinutes > 0 && (
                <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
                  + {att.overtimeMinutes} min OT
                </div>
              )}
            </div>
          </div>

          {!hasCheckedIn && (
            <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-end">
              <div className="space-y-1.5 flex-1">
                <Label htmlFor="mode">Work mode</Label>
                <Select value={mode} onValueChange={(v) => setMode(v as Mode)}>
                  <SelectTrigger id="mode" className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="OFFICE">Office</SelectItem>
                    <SelectItem value="WFH">Work-from-home</SelectItem>
                    <SelectItem value="WEEKEND">Weekend / holiday work</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                size="lg"
                disabled={clockingIn}
                onClick={() => checkInMut.mutate(mode)}
                className="w-full sm:w-auto"
              >
                {clockingIn ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <LogIn className="size-4 mr-1.5" />}
                Check in
              </Button>
            </div>
          )}

          {hasCheckedIn && !hasCheckedOut && (
            <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-end">
              <div className="space-y-1.5 flex-1">
                <Label htmlFor="break">Break taken (minutes)</Label>
                <Input
                  id="break"
                  type="number"
                  min={0}
                  max={240}
                  value={breakMinutes}
                  onChange={(e) => setBreakMinutes(parseInt(e.target.value, 10) || 0)}
                  className="h-9"
                />
                <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Coffee className="size-3" /> Lunch + breaks. The 8-hour shift is computed as (out − in) − breaks.
                </p>
              </div>
              <Button
                size="lg"
                variant="default"
                disabled={clockingOut}
                onClick={() => checkOutMut.mutate(breakMinutes)}
                className="w-full sm:w-auto"
              >
                {clockingOut ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <LogOut className="size-4 mr-1.5" />}
                Check out
              </Button>
            </div>
          )}
        </CardContent>
        <CardFooter>
          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
            <MapPin className="size-3" /> Geo-location is optional — the mobile check-in flow captures it but the desktop flow doesn&apos;t.
            Local time: {now}
          </p>
        </CardFooter>
      </Card>

      {/* Monthly summary */}
      <MonthlySummaryCard employeeCode={undefined} />
    </div>
  );
}

/// Renders the user's own monthly summary for the current month. Pass an
/// employeeCode to render someone else's summary (only managers can —
/// server enforces).
function MonthlySummaryCard({ employeeCode }: { employeeCode?: string }) {
  const now = new Date();
  const [y, setY] = React.useState(now.getFullYear());
  const [m, setM] = React.useState(now.getMonth() + 1);

  const summary = useQuery({
    queryKey: ["attendance", "month", employeeCode, y, m],
    queryFn: async () => {
      const p = new URLSearchParams({ y: String(y), m: String(m) });
      if (employeeCode) p.set("employeeCode", employeeCode);
      const r = await fetch(`/api/attendance/month?${p.toString()}`);
      return r.json();
    },
    staleTime: 60_000,
  });

  const s = summary.data?.summary ?? {};

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span className="flex items-center gap-2"><Calendar className="size-4" /> Monthly summary</span>
          <div className="flex gap-2">
            <Select value={String(m)} onValueChange={(v) => setM(parseInt(v, 10))}>
              <SelectTrigger className="w-[120px] h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((mm) => (
                  <SelectItem key={mm} value={String(mm)}>
                    {new Date(2000, mm - 1, 1).toLocaleDateString("en-US", { month: "long" })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={String(y)} onValueChange={(v) => setY(parseInt(v, 10))}>
              <SelectTrigger className="w-[100px] h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i).map((yy) => (
                  <SelectItem key={yy} value={String(yy)}>{yy}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {summary.isLoading ? (
          <div className="text-sm text-muted-foreground">Loading summary…</div>
        ) : summary.data?.rows?.length === 0 ? (
          <div className="text-sm text-muted-foreground">No attendance records for this month.</div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
              <SummaryStat label="Present days" value={s.present ?? 0} tone="emerald" />
              <SummaryStat label="Late arrivals" value={s.late ?? 0} tone="amber" />
              <SummaryStat label="Early departures" value={s.early ?? 0} tone="amber" />
              <SummaryStat label="WFH days" value={s.wfh ?? 0} tone="blue" />
              <SummaryStat label="Weekend work" value={s.weekend ?? 0} tone="violet" />
              <SummaryStat label="Holidays" value={s.holiday ?? 0} tone="slate" />
              <SummaryStat label="On leave" value={s.leave ?? 0} tone="rose" />
              <SummaryStat label="Absent" value={s.absent ?? 0} tone="destructive" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-2 gap-2 text-sm border-t pt-3">
              <SummaryStat label="Total work hours" value={`${s.totalWorkHours ?? 0} h`} tone="default" />
              <SummaryStat label="Overtime minutes" value={`${s.totalOvertimeMinutes ?? 0} min`} tone="emerald" />
              <SummaryStat label="Late minutes total" value={`${s.totalLateMinutes ?? 0} min`} tone="amber" />
              <SummaryStat label="Early minutes total" value={`${s.totalEarlyMinutes ?? 0} min`} tone="amber" />
            </div>

            <details className="text-sm">
              <summary className="cursor-pointer text-xs uppercase tracking-wider text-muted-foreground mt-2">Per-day records</summary>
              <div className="mt-2 border rounded-md overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="text-left p-2">Date</th>
                      <th className="text-left p-2">Mode</th>
                      <th className="text-left p-2">In</th>
                      <th className="text-left p-2">Out</th>
                      <th className="text-right p-2">Hours</th>
                      <th className="text-right p-2">Late</th>
                      <th className="text-right p-2">Early</th>
                      <th className="text-right p-2">OT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(summary.data?.rows ?? []).map((r: any) => (
                      <tr key={r.id} className="border-t hover:bg-muted/40">
                        <td className="p-2 tabular-nums">{fmtDate(r.entryDate)}</td>
                        <td className="p-2">{r.mode}</td>
                        <td className="p-2 tabular-nums">{fmtTime(r.checkInAt)}</td>
                        <td className="p-2 tabular-nums">{fmtTime(r.checkOutAt)}</td>
                        <td className="p-2 text-right tabular-nums">{r.workHours}</td>
                        <td className="p-2 text-right tabular-nums">{r.lateMinutes || "—"}</td>
                        <td className="p-2 text-right tabular-nums">{r.earlyMinutes || "—"}</td>
                        <td className="p-2 text-right tabular-nums">{r.overtimeMinutes || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const TONE_CLASSES: Record<string, string> = {
  emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  amber: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  blue: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  violet: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
  slate: "bg-muted text-muted-foreground",
  rose: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  destructive: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  default: "bg-muted text-foreground",
};

function SummaryStat({ label, value, tone }: { label: string; value: React.ReactNode; tone: string }) {
  return (
    <div className="rounded-md border p-2 flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className={`text-base font-semibold tabular-nums inline-flex w-fit px-1.5 rounded ${TONE_CLASSES[tone] ?? TONE_CLASSES.default}`}>
        {value}
      </span>
    </div>
  );
}
