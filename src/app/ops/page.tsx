"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/app/PageHeader";
import { CircleCheck, Clock, CreditCard, TriangleAlert } from "lucide-react";
import { StatusBadge } from "@/components/app/StatusBadge";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client";

type OrderRow = {
  id: string;
  status: string;
  orderNumber: string;
  user: { name: string };
  items: { title: string }[];
  paymentStatus: string;
  workflows: { stages: { stage: { name: string }; status: string; dueAt: string | null }[] }[];
};

export default function OpsHomePage() {
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ orders: OrderRow[] }>("/api/v1/ops/orders")
      .then(data => setOrders(data.orders))
      .catch(err => setError(err.message));
  }, []);
  if (error) return <p role="alert" className="text-destructive">{error}</p>;
  if (!orders) return <LoadingSkeleton rows={3} />;

  const now = Date.now();
  const deadlines = orders.flatMap(order => {
    const stage = order.workflows.flatMap(workflow => workflow.stages)
      .filter(stage => stage.dueAt && !["COMPLETED", "CANCELLED", "SKIPPED"].includes(stage.status))
      .sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!))[0];
    return stage?.dueAt ? [{ order, name: stage.stage.name, due: Date.parse(stage.dueAt) }] : [];
  }).sort((a, b) => a.due - b.due);
  const metrics = [
    ["Awaiting payment", orders.filter(order => order.status === "PENDING_PAYMENT").length, Clock],
    ["Payment confirmed", orders.filter(order => order.paymentStatus === "CAPTURED").length, CreditCard],
    ["Overdue orders", deadlines.filter(item => item.due < now).length, TriangleAlert],
    ["Completed orders", orders.filter(order => order.status === "COMPLETED").length, CircleCheck],
  ] as const;
  return (
    <div className="space-y-6">
      <PageHeader title="Operations dashboard" description="Review deadlines and open orders to continue work."
        actions={<Button asChild><Link href="/ops/queue">Open work queue →</Link></Button>} />
      <dl className="ops-stats">
        {metrics.map(([label, count, Icon]) => (
          <div key={label}><dt><Icon aria-hidden />{label}</dt><dd>{count}</dd></div>
        ))}
      </dl>
      <div className="ops-lists">
        <section>
          <h2>Upcoming and overdue stages</h2>
          <p>Earliest open deadline for each order</p>
          {!deadlines.length && <p className="mt-6">No open stages have a due date.</p>}
          {deadlines.slice(0, 6).map(({order, name, due}) => (
            <Link key={order.id} href={`/ops/orders/${order.id}`}>
              <span><b>{name}</b><small>{order.orderNumber} · {order.user.name}</small></span>
              <time dateTime={new Date(due).toISOString()} className={due < now ? "late" : ""}>
                {due < now && "Overdue · "}{new Date(due).toLocaleDateString("en-IN", {day:"numeric",month:"short",year:"numeric"})}
              </time>
            </Link>
          ))}
        </section>
        <section>
          <h2>Recent orders</h2>
          {!orders.length && <p className="mt-6">No orders in your queue.</p>}
          {orders.slice(0, 5).map(order => (
            <Link key={order.id} href={`/ops/orders/${order.id}`}>
              <span><b>{order.orderNumber}</b><small>{order.items.map(item => item.title).join(", ")}</small></span>
              <StatusBadge value={order.status} />
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
