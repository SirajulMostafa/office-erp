"use client";

import * as React from "react";
import { AppShell } from "@/components/erp/app-shell";
import { useUsers } from "@/hooks/use-erp";

export default function Home() {
  // Selected module + current demo user — persisted across reloads via
  // URL hash (`#employees`) and localStorage (current user id).
  const [selected, setSelected] = React.useState<string | null>(null);
  const [userId, setUserId] = React.useState<string | null>(null);

  const { data: usersData } = useUsers();

  // Restore from URL hash + localStorage on first mount.
  React.useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (hash) setSelected(hash);
    const savedUser = window.localStorage.getItem("erp:userId");
    if (savedUser) setUserId(savedUser);
  }, []);

  // Default to first user once the user list arrives.
  React.useEffect(() => {
    if (!userId && usersData?.users?.length) {
      const savedUser = window.localStorage.getItem("erp:userId");
      const u = usersData.users.find((u) => u.id === savedUser) ?? usersData.users[0];
      setUserId(u.id);
    }
  }, [userId, usersData]);

  // Reflect the selected module in the URL hash for shareable bookmarks.
  // An empty selection (the dashboard home) clears the hash.
  React.useEffect(() => {
    if (selected) {
      window.location.hash = selected;
    } else if (window.location.hash) {
      // Replace state so the dashboard home doesn't leave a stale hash.
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, [selected]);

  // Wrap onSelect so empty string → null (dashboard home).
  const handleSelect = (key: string) => setSelected(key === "" ? null : key);

  const handleUserChange = (id: string) => {
    setUserId(id);
    window.localStorage.setItem("erp:userId", id);
  };

  return (
    <AppShell
      selected={selected}
      onSelect={handleSelect}
      userId={userId}
      onUserChange={handleUserChange}
    />
  );
}
