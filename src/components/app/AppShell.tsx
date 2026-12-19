"use client";

import { useEffect, useState } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { CollapsibleSidebar } from "@/components/app/CollapsibleSidebar";
import { Topbar } from "@/components/app/Topbar";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { api } from "@/lib/client";
import type { NavItem } from "@/lib/nav";

type SessionUser = {
  name: string;
  email: string;
  kind: string;
  roles: string[];
  permissions: { code: string }[];
};

export function AppShell({
  title,
  items,
  children,
}: {
  title: string;
  items: NavItem[];
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [open, setOpen] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem("ag_sidebar_collapsed");
    if (stored === "true") setOpen(false);
    api<{ user: SessionUser | null }>("/api/v1/auth/me")
      .then((data) => setUser(data.user))
      .finally(() => setReady(true));
  }, []);

  function onOpenChange(next: boolean) {
    setOpen(next);
    window.localStorage.setItem("ag_sidebar_collapsed", next ? "false" : "true");
    document.cookie = `sidebar_state=${next}; path=/; max-age=${60 * 60 * 24 * 7}`;
  }

  return (
    <SidebarProvider open={open} onOpenChange={onOpenChange}>
      <CollapsibleSidebar title={title} items={items} permissions={user?.permissions || []} roles={user?.roles || []} />
      <SidebarInset className="min-w-0 bg-background">
        <Topbar user={user} />
        <div className="mx-auto w-full max-w-[1440px] p-4 md:p-6">
          {ready ? children : <LoadingSkeleton rows={4} />}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
