"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CustomerOrders } from "./CustomerOrders";
import { ArrowUpRight, ClipboardList, Clock, CircleCheck, ListChecks, Files, MessagesSquare, ChevronRight, Headset } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { api } from "@/lib/client";

import { DashboardChat } from "./DashboardChat";

type Dashboard = Record<"totalOrders" | "activeServices" | "completedServices" | "pendingCustomerActions" | "pendingDocuments" | "openQueries", number> & { chatStatus: "disabled" | "unavailable" | "ready"; cartItems: number };

export default function CustomerDashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Dashboard>("/api/v1/customer/dashboard").then(setData).catch((err) => setError(err.message));
  }, []);
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!data) return <LoadingSkeleton rows={3} />;
  const cards = [
    ["Total orders", data.totalOrders, ClipboardList, "orders"],
    ["Active services", data.activeServices, Clock, "orders"],
    ["Completed services", data.completedServices, CircleCheck, "orders"],
    ["Actions needed", data.pendingCustomerActions, ListChecks, "orders"],
    ["Pending documents", data.pendingDocuments, Files, "documents"],
    ["Open queries", data.openQueries, MessagesSquare, "queries"],
  ] as const;
  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="Track your services and see what needs your attention."
        actions={<Button asChild><Link href="/services">Explore services <ArrowUpRight /></Link></Button>} />
      <div className="customer-stats">
        {cards.map(([label, value, Icon, path]) => (
          <Link key={label} href={`/customer/${path}`}>
            <Icon aria-hidden="true" />
            <span>{label}</span>
            <strong>{value}</strong>
          </Link>
        ))}
      </div>
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2>Recent orders</h2>
          <Link className="font-medium text-primary hover:underline" href="/customer/orders">View all orders →</Link>
        </div>
        {data.totalOrders === 0 && data.cartItems > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-5">
            <div>
              <p className="font-semibold">{data.cartItems} {data.cartItems === 1 ? "item" : "items"} in your cart</p>
              <p className="text-sm text-muted-foreground">No order has been placed yet. Review your cart to continue checkout.</p>
            </div>
            <Button asChild><Link href="/cart">Review cart <ArrowUpRight /></Link></Button>
          </div>
        ) : <CustomerOrders recent />}
      </section>
      <section aria-label="Get help" className="dashboard-help">
        {data.chatStatus !== "disabled" && <DashboardChat ready={data.chatStatus === "ready"} />}
        <Link href="/customer/queries" className="help-action">
          <span className="help-icon"><Headset aria-hidden="true" /></span>
          <span>
            <strong>Contact support</strong>
            <span>Ask a question or track a ticket</span>
          </span>
          <ChevronRight aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
