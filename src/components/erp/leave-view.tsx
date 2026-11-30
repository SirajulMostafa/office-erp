"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CalendarPlus, CalendarCheck, CalendarX, CalendarClock, CalendarOff, Loader2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle,
} from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const fmtDate = (iso: string | null) => iso ? new Date(iso).toISOString().slice(0, 10) : "—";
const fmtStatusTone = (s: string) =>
  s === "APPROVED" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
  : s === "PENDING" ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
  : s === "REJECTED" ? "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
  : s === "WITHDRAWN" ? "bg-muted text-muted-foreground"
  : s === "CANCELLED" ? "bg-muted text-muted-foreground"
  : "bg-muted text-muted-foreground";

export function LeaveView({ showQueue = false }: { showQueue?: boolean }) {
  const qc = useQueryClient();
  const [applyOpen, setApplyOpen] = React.useState(false);

  const leaveTypes = useQuery({
    queryKey: ["leave-types"],
    queryFn: async () => {
      const r = await fetch("/api/leave-types");
      return r.json();
    },
    staleTime: 60_000,
  });

  const balance = useQuery({
    queryKey: ["leave-balance"],
    queryFn: async () => {
      const r = await fetch("/api/leave-balance");
      return r.json();
    },
    staleTime: 60_000,
  });

  const myApplications = useQuery({
    queryKey: ["leave-applications"],
    queryFn: async () => {
      const r = await fetch("/api/leave-applications");
      return r.json();
    },
    staleTime: 30_000,
  });

  const queue = useQuery({
    queryKey: ["leave-applications", "queue"],
    queryFn: async () => {
      const r = await fetch("/api/leave-applications?queue=1");
      return r.json();
    },
    enabled: showQueue,
    staleTime: 30_000,
  });

  const decideMut = useMutation({
    mutationFn: async (args: { id: string; action: "approve" | "reject"; note?: string }) => {
      const r = await fetch(`/api/leave-applications?id=${args.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: args.action, note: args.note }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? data.reason ?? "Failed");
      return data;
    },
    onSuccess: (data) => {
      toast.success(data.message ?? "Decision recorded.");
      qc.invalidateQueries({ queryKey: ["leave-applications"] });
      qc.invalidateQueries({ queryKey: ["leave-balance"] });
    },
    onError: (e) => toast.error("Decision failed", { description: String(e) }),
  });

  const withdrawMut = useMutation({
    mutationFn: async (id: string) => {
      const r = await fetch(`/api/leave-applications?id=${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "withdraw" }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Failed");
      return data;
    },
    onSuccess: () => {
      toast.success("Application withdrawn.");
      qc.invalidateQueries({ queryKey: ["leave-applications"] });
      qc.invalidateQueries({ queryKey: ["leave-balance"] });
    },
    onError: (e) => toast.error("Withdraw failed", { description: String(e) }),
  });

  return (
    <div className="container mx-auto py-8 max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
            <CalendarOff className="size-6" />
            {showQueue ? "Leave approval queue" : "Leave applications"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {showQueue
              ? "Pending applications from your team. Approve or reject with a note — both actions are audit-logged."
              : "Submit, track, and withdraw your own leave applications. Days are computed excluding weekends (Fri/Sat) and public holidays."}
          </p>
        </div>
        {!showQueue && (
          <Button onClick={() => setApplyOpen(true)}>
            <CalendarPlus className="size-4 mr-1.5" />
            Apply for leave
          </Button>
        )}
      </div>

      {!showQueue && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <CalendarClock className="size-4" /> My leave balances for {new Date().getFullYear()}
            </CardTitle>
            <CardDescription>
              Accrual is pro-rated monthly per office policy. Available = accrued + carried − used − pending.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {balance.isLoading ? (
              <div className="text-sm text-muted-foreground">Loading balances…</div>
            ) : balance.data?.balances?.length === 0 ? (
              <div className="text-sm text-muted-foreground">No balances configured yet.</div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(balance.data?.balances ?? []).map((b: any) => (
                  <div key={b.leaveTypeKey} className="rounded-md border p-3 flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{b.leaveTypeName}</span>
                      <Badge variant="outline" className="text-[10px] uppercase">{b.leaveTypeKey}</Badge>
                    </div>
                    <div className="text-2xl font-semibold tabular-nums">
                      {b.availableDays}
                      <span className="text-xs text-muted-foreground font-normal ml-1">day(s) left</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground flex flex-wrap gap-2">
                      <span>accrued {b.accruedDays}</span>
                      <span>·</span>
                      <span>used {b.usedDays}</span>
                      <span>·</span>
                      <span>pending {b.pendingDays}</span>
                      {b.carriedForwardDays > 0 && (
                        <>
                          <span>·</span>
                          <span>carried {b.carriedForwardDays}</span>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            {showQueue ? <CalendarCheck className="size-4" /> : <CalendarX className="size-4" />}
            {showQueue ? "Pending approvals" : "My applications"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(showQueue ? queue.data?.applications : myApplications.data?.applications)?.length === 0 ? (
            <div className="text-sm text-muted-foreground py-6 text-center">
              {showQueue ? "No pending applications 🎉" : "You haven't applied for any leave yet."}
            </div>
          ) : (
            <div className="space-y-2">
              {(showQueue ? queue.data?.applications : myApplications.data?.applications)?.map((a: any) => (
                <div key={a.id} className="rounded-md border p-3 flex flex-wrap items-center gap-3 justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="font-mono text-[10px]">{a.applicationCode}</Badge>
                      <Badge variant="outline" className="text-[10px] uppercase">{a.leaveTypeKey}</Badge>
                      <span className="text-xs text-muted-foreground">
                        {fmtDate(a.startDate)} → {fmtDate(a.endDate)} · {Number(a.days)} day(s)
                      </span>
                      {a.reason && <span className="text-xs text-muted-foreground">· {a.reason}</span>}
                    </div>
                    {showQueue && (
                      <div className="text-[11px] text-muted-foreground mt-1">
                        From <strong>{a.employeeCode}</strong> · applied {fmtDate(a.appliedAt)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${fmtStatusTone(a.status)}`}>
                      {a.status}
                    </span>
                    {showQueue && a.status === "PENDING" && (
                      <>
                        <Button size="sm" variant="default" disabled={decideMut.isPending} onClick={() => decideMut.mutate({ id: a.id, action: "approve" })} className="h-7">Approve</Button>
                        <Button size="sm" variant="ghost" disabled={decideMut.isPending} onClick={() => decideMut.mutate({ id: a.id, action: "reject" })} className="h-7 text-destructive hover:text-destructive">Reject</Button>
                      </>
                    )}
                    {!showQueue && a.status === "PENDING" && (
                      <Button size="sm" variant="ghost" disabled={withdrawMut.isPending} onClick={() => { if (confirm(`Withdraw application ${a.applicationCode}?`)) { withdrawMut.mutate(a.id); } }} className="h-7 text-destructive hover:text-destructive">Withdraw</Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {applyOpen && (
        <ApplyLeaveDialog
          leaveTypes={leaveTypes.data?.leaveTypes ?? []}
          onClose={() => setApplyOpen(false)}
          onApplied={() => {
            setApplyOpen(false);
            qc.invalidateQueries({ queryKey: ["leave-applications"] });
            qc.invalidateQueries({ queryKey: ["leave-balance"] });
          }}
        />
      )}
    </div>
  );
}

function ApplyLeaveDialog({ leaveTypes, onClose, onApplied }: { leaveTypes: any[]; onClose: () => void; onApplied: () => void }) {
  const [leaveTypeKey, setLeaveTypeKey] = React.useState<string>("");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!leaveTypeKey || !startDate || !endDate) {
      toast.error("Pick a leave type and date range.");
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch("/api/leave-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leaveTypeKey, startDate, endDate, reason }),
      });
      const data = await r.json();
      if (!r.ok) {
        toast.error("Failed to apply", { description: data.error ?? "Unknown error" });
        return;
      }
      toast.success(data.message ?? "Application submitted.");
      onApplied();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CalendarPlus className="size-4" /> Apply for leave</DialogTitle>
          <DialogDescription>Days are computed excluding weekends (Friday + Saturday) and public holidays.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="lt">Leave type</Label>
            <Select value={leaveTypeKey} onValueChange={setLeaveTypeKey}>
              <SelectTrigger id="lt" className="h-9"><SelectValue placeholder="Select…" /></SelectTrigger>
              <SelectContent>
                {leaveTypes.map((lt: any) => (
                  <SelectItem key={lt.key} value={lt.key}>{lt.name} ({lt.defaultAnnualAllowance} d/yr)</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="sd">Start date</Label>
              <Input id="sd" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ed">End date</Label>
              <Input id="ed" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rs">Reason</Label>
            <Textarea id="rs" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Briefly describe the reason (optional for casual leave; required for sick)." className="text-sm min-h-[60px]" />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : null}Submit application</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
