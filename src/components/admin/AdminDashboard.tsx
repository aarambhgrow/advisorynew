"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Layers, Package, ShoppingBag, Users } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { api, inr } from "@/lib/client";
import { can, useSessionUser } from "@/lib/session-client";

const sections = [
  { key: "orders", title: "Orders", icon: ShoppingBag, endpoint: "ops/orders" },
  { key: "customers", title: "Customers", icon: Users, endpoint: "admin/customers" },
  { key: "services", title: "Services", icon: Layers, endpoint: "admin/services" },
  { key: "packages", title: "Packages", icon: Package, endpoint: "admin/packages" },
] as const;

type Order = { id: string; orderNumber: string; user: { name: string }; status: string; payablePaise: number };
type Overview = {
  total: number;
  orders?: Order[];
  summary?: { new: number; inProgress: number; customerAction: number; government: number; completed: number; overdue: number };
};

export function AdminDashboard() {
  const user = useSessionUser();
  const [results, setResults] = useState<Record<string, Overview | null> | null>(null);
  useEffect(() => {
    if (!user) return;
    let active = true;
    const visible = sections.filter(({key}) => can(user, key + ".view"));
    Promise.all(visible.map(async ({key, endpoint}) => {
      const size = key === "orders" ? 5 : 1;
      const data = await api<Overview>(`/api/v1/${endpoint}?page=1&pageSize=${size}`).catch(() => null);
      return [key, data] as const;
    })).then(entries => { if (active) setResults(Object.fromEntries(entries)); });
    return () => { active = false; };
  }, [user]);

  if (!results) return <LoadingSkeleton rows={3} />;
  const summary = results.orders?.summary;
  const orders = results.orders?.orders;
  return (
    <div className="space-y-6">
      <PageHeader title="Admin dashboard" description="Overview of your assigned work and catalogue." />
      <div className="admin-metrics">
        {sections.filter(({key}) => key in results).map(({key, title, icon: Icon}) => (
          <Link key={key} href={`/admin/${key}`}>
            <Icon aria-hidden />
            <span>{title}</span>
            <strong>{results[key]?.total ?? "Unavailable"}</strong>
            <ArrowUpRight aria-hidden size={17} />
          </Link>
        ))}
      </div>
      {orders && (
        <div className="admin-overview">
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2>Recent orders</h2>
              <Link href="/admin/orders" className="font-medium text-primary hover:underline">View all orders →</Link>
            </div>
            {!orders.length && <p className="mt-6 text-muted-foreground">No orders yet.</p>}
            {orders.map(order => (
              <Link className="admin-order" key={order.id} href={`/admin/orders/${order.id}`}>
                <span><b>{order.orderNumber}</b><small>{order.user.name}</small></span>
                <StatusBadge value={order.status} />
                <strong>{inr(order.payablePaise)}</strong>
              </Link>
            ))}
          </section>
          {summary && <section>
            <h2>Order status</h2>
            <dl>
              {([["New",summary.new],["In progress",summary.inProgress],["Awaiting customer",summary.customerAction],
                ["Government processing",summary.government],["Completed",summary.completed],["Overdue",summary.overdue]] as const)
                .map(([title,count]) => <div key={title}><dt>{title}</dt><dd>{count}</dd></div>)}
            </dl>
          </section>}
        </div>
      )}
      {("services" in results || "packages" in results) && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-secondary p-5">
          <div><h2>Catalogue pricing</h2><p>Set a sale price for each service and a final price for each package before publishing.</p></div>
          <div className="flex flex-wrap gap-4 font-semibold text-primary">
            {"services" in results && <Link href="/admin/services">Service pricing →</Link>}
            {"packages" in results && <Link href="/admin/packages">Package builder →</Link>}
          </div>
        </section>
      )}
      {!Object.keys(results).length && <p>Use the navigation menu to open the sections available to your role.</p>}
    </div>
  );
}

