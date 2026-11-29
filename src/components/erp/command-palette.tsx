"use client";

import * as React from "react";
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import type { DomainMeta, ModuleMeta } from "@/lib/types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  domains: DomainMeta[];
  modules: ModuleMeta[];
  onPick: (key: string) => void;
}

const DOMAIN_GROUP_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function CommandPalette({ open, onOpenChange, domains, modules, onPick }: Props) {
  const domainName = (i: number) => domains.find((d) => d.index === i)?.name ?? `Domain ${i}`;

  function handlePick(key: string) {
    onPick(key);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] p-0 gap-0 overflow-hidden">
        <DialogTitle className="sr-only">Quick navigation</DialogTitle>
        <DialogDescription className="sr-only">
          Search any of the {modules.length} modules by name or domain and jump to it.
        </DialogDescription>
        <Command className="rounded-lg">
          <CommandInput placeholder="Type a module name, domain, or key…" />
          <CommandList className="max-h-[420px]">
            <CommandEmpty>No modules match your search.</CommandEmpty>
            {DOMAIN_GROUP_ORDER.map((i) => {
              const inDomain = modules.filter((m) => m.domainIndex === i);
              if (inDomain.length === 0) return null;
              return (
                <React.Fragment key={i}>
                  <CommandGroup heading={domainName(i)}>
                    {inDomain.map((m) => (
                      <CommandItem
                        key={m.key}
                        value={`${m.name} ${m.domain} ${m.key}`}
                        onSelect={() => handlePick(m.key)}
                        className="flex items-center gap-2"
                      >
                        <span className="flex-1 truncate text-sm">{m.name}</span>
                        {m.seeded && (
                          <Badge variant="secondary" className="text-[9px] uppercase tracking-wider">seed</Badge>
                        )}
                        {m.kind === "audit_log" && (
                          <Badge variant="outline" className="text-[9px] uppercase tracking-wider">audit</Badge>
                        )}
                        <span className="text-[10px] text-muted-foreground font-mono">{m.key}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                  <CommandSeparator />
                </React.Fragment>
              );
            })}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
