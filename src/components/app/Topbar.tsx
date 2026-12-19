"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bell, CircleHelp, LogOut, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Breadcrumbs } from "@/components/app/Breadcrumbs";
import { api } from "@/lib/client";

type SessionUser = {
  name: string;
  email: string;
  kind: string;
  roles: string[];
  permissions: { code: string }[];
};

export function Topbar({ user }: { user: SessionUser | null }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ id: string; name: string; href: string }[]>([]);
  const canSearchCustomers = user?.kind === "STAFF" && (user.roles.includes("Super Admin") || user.permissions.some((item) => item.code === "customers.view"));
  const canCreateService = user?.roles.includes("Super Admin") || user?.permissions.some((item) => item.code === "services.create");
  const canNotify = user?.kind === "STAFF" && (user.roles.includes("Super Admin") || user.permissions.some((item) => item.code === "notifications.view"));

  async function search(value: string) {
    setQuery(value);
    if (!canSearchCustomers || value.trim().length < 2) {
      setResults([]);
      return;
    }
    try {
      const data = await api<{ customers: { id: string; name: string; email: string }[] }>(`/api/v1/admin/customers?q=${encodeURIComponent(value.trim())}`);
      setResults(data.customers.slice(0, 6).map((customer) => ({ id: customer.id, name: `${customer.name} · ${customer.email}`, href: `/admin/customers/${customer.id}` })));
    } catch {
      setResults([]);
    }
  }

  async function logout() {
    await api("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-card px-2 md:px-4">
      <SidebarTrigger aria-label="Toggle navigation" />
      <Breadcrumbs />
      <div className="ml-auto flex min-w-0 shrink items-center gap-1">
        {canSearchCustomers ? (
          <div className="relative hidden xl:block">
            <Search className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search customers" value={query} onChange={(event) => void search(event.target.value)} placeholder="Search customers" className="w-48 pl-8" />
            {results.length > 0 ? (
              <div className="absolute top-10 right-0 z-40 w-72 rounded-lg border border-border bg-popover p-1 shadow-sm">
                {results.map((result) => (
                  <Link key={result.id} href={result.href} className="block rounded-md px-2 py-1.5 text-sm hover:bg-muted" onClick={() => setResults([])}>{result.name}</Link>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        {canNotify ? (
          <Button variant="ghost" size="icon" asChild>
            <Link href="/admin/notifications" aria-label="Notifications"><Bell /></Link>
          </Button>
        ) : null}
        <Button variant="ghost" size="icon" asChild>
          <Link href="/contact" aria-label="Help and support"><CircleHelp /></Link>
        </Button>
        {canCreateService ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" aria-label="Quick create"><Plus /> <span className="hidden sm:inline">Create</span></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild><Link href="/admin/services?new=1">Service</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link href="/admin/packages?new=1">Package</Link></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" aria-label="Account menu" className="min-w-0 shrink max-w-10 truncate sm:max-w-28">{user?.name || "Account"}</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => void logout()}><LogOut /> Log out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
