"use client";

import * as React from "react";
import { AppShell } from "@/components/erp/app-shell";

export default function Home() {
  // Selected module — persisted across reloads via URL hash (`#employees`).
  // The authenticated user is sourced from the session cookie.
  const [selected, setSelected] = React.useState<string | null>(null);

  // Restore from URL hash on first mount.
  React.useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (hash) setSelected(hash);
  }, []);

  // Reflect the selected module in the URL hash for shareable bookmarks.
  // An empty selection (the dashboard home) clears the hash.
  React.useEffect(() => {
    if (selected) {
      window.location.hash = selected;
    } else if (window.location.hash) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, [selected]);

  const handleSelect = (key: string) => setSelected(key === "" ? null : key);

  return <AppShell selected={selected} onSelect={handleSelect} />;
}
