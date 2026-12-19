"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CustomerOrders } from "./CustomerOrders";
import { ArrowUpRight, ClipboardList, Clock, CircleCheck, ListChecks, Files, MessagesSquare } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { api } from "@/lib/client";

export default function CustomerDashboardPage() {
  const [data, setData] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Record<string, number>>("/api/v1/customer/dashboard").then(setData).catch((err) => setError(err.message));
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
        <CustomerOrders recent />
      </section>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-secondary p-5">
        <div><h2>Need help with an order?</h2><p>Send a question or follow up on an existing ticket.</p></div>
        <Button variant="outline" asChild><Link href="/customer/queries">Contact support</Link></Button>
      </div>
    </div>
  );
}
