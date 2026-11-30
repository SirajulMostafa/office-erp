"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarHeart, Plus, Trash2, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", year: "numeric", month: "long", day: "numeric" });

export function HolidaysView() {
  const qc = useQueryClient();
  const year = new Date().getFullYear();
  const [addOpen, setAddOpen] = React.useState(false);

  const list = useQuery({
    queryKey: ["holidays", year],
    queryFn: async () => { const r = await fetch(`/api/holidays?year=${year}`); return r.json(); },
    staleTime: 60_000,
  });

  const addMut = useMutation({
    mutationFn: async (body: { date: string; name: string; type: string; description?: string }) => {
      const r = await fetch("/api/holidays", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await r.json(); if (!r.ok) throw new Error(data.error ?? "Failed"); return data;
    },
    onSuccess: () => { toast.success("Holiday added."); qc.invalidateQueries({ queryKey: ["holidays", year] }); setAddOpen(false); },
    onError: (e) => toast.error("Add failed", { description: String(e) }),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => { const r = await fetch(`/api/holidays?id=${id}`, { method: "DELETE" }); const data = await r.json(); if (!r.ok) throw new Error(data.error ?? "Failed"); return data; },
    onSuccess: () => { toast.success("Holiday removed."); qc.invalidateQueries({ queryKey: ["holidays", year] }); },
    onError: (e) => toast.error("Delete failed", { description: String(e) }),
  });

  const holidays = list.data?.holidays ?? [];

  return (
    <div className="container mx-auto py-8 max-w-4xl space-y-6">
      <div className="flex items-end justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2"><CalendarHeart className="size-6" /> Public holidays {year}</h1>
          <p className="text-sm text-muted-foreground">Office-wide holidays. These reduce leave consumption and grey-out days on the leave calendar.</p>
        </div>
        <Button onClick={() => setAddOpen(true)}><Plus className="size-4 mr-1.5" /> Add holiday</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Holidays in {year}</CardTitle>
          <CardDescription>{holidays.length} holiday{holidays.length === 1 ? "" : "s"} configured.</CardDescription>
        </CardHeader>
        <CardContent>
          {list.isLoading ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : holidays.length === 0 ? (
            <div className="text-sm text-muted-foreground py-6 text-center">No holidays configured.</div>
          ) : (
            <ul className="space-y-2">
              {holidays.map((h: any) => (
                <li key={h.id} className="rounded-md border p-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium">{h.name}</div>
                    <div className="text-xs text-muted-foreground">{fmtDate(h.date)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] uppercase">{h.type}</Badge>
                    <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive h-7" onClick={() => { if (confirm(`Delete holiday "${h.name}"?`)) deleteMut.mutate(h.id); }}><Trash2 className="size-3.5" /></Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {addOpen && <AddHolidayDialog onClose={() => setAddOpen(false)} submitting={addMut.isPending} onSubmit={(body) => addMut.mutate(body)} />}
    </div>
  );
}

function AddHolidayDialog({ onClose, onSubmit, submitting }: { onClose: () => void; onSubmit: (b: { date: string; name: string; type: string; description?: string }) => void; submitting: boolean }) {
  const [date, setDate] = React.useState("");
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState("PUBLIC");
  const [description, setDescription] = React.useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!date || !name) { toast.error("Date and name required."); return; }
    onSubmit({ date, name, type, description });
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>Add holiday</DialogTitle>
          <DialogDescription>Add a public or office holiday.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="hdate">Date</Label><Input id="hdate" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></div>
          <div className="space-y-1.5"><Label htmlFor="hname">Name</Label><Input id="hname" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. New Year's Day" required /></div>
          <div className="space-y-1.5">
            <Label htmlFor="htype">Type</Label>
            <Select value={type} onValueChange={setType}><SelectTrigger id="htype" className="h-9"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="PUBLIC">Public holiday</SelectItem><SelectItem value="OFFICE">Office holiday</SelectItem><SelectItem value="HALF_DAY">Half day</SelectItem></SelectContent></Select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="hdesc">Description (optional)</Label><Textarea id="hdesc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Additional notes…" className="text-sm min-h-[60px]" /></div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : null}Add holiday</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
