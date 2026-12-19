"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { EmptyState } from "@/components/app/EmptyState";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, inr } from "@/lib/client";

type Order = {
  id: string;
  orderNumber: string;
  createdAt: string;
  payablePaise: number;
  paymentStatus: string;
  status: string;
  updatedAt: string;
  items: { title: string }[];
  assignee?: { name: string } | null;
  workflows: { stages: { status: string; stage: { name: string; customerVisible: boolean } }[] }[];
};

export function CustomerOrders({ recent = false }: { recent?: boolean }) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ orders: Order[] }>(recent ? "/api/v1/customer/orders?page=1&pageSize=3" : "/api/v1/customer/orders")
      .then(data => setOrders(data.orders))
      .catch(err => setError(err.message));
  }, [recent]);
  if (error) return <p role="alert" className="text-destructive">{error}</p>;
  if (!orders) return <LoadingSkeleton rows={3} />;
  if (!orders.length) return <EmptyState title="No orders yet" description="Purchased services appear here after checkout." />;
  return (
    <div className="customer-orders">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Service</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead>Stage</TableHead>
                <TableHead><span className="sr-only">Details</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((order) => {
                const current = order.workflows.flatMap((workflow) => workflow.stages).find((stage) => stage.stage.customerVisible && (stage.status === "IN_PROGRESS" || stage.status === "WAITING_CUSTOMER"));
                return (
                  <TableRow key={order.id}>
                    <TableCell data-label="Order">{order.orderNumber}</TableCell>
                    <TableCell data-label="Service">{order.items.map((item) => item.title).join(", ")}</TableCell>
                    <TableCell data-label="Amount">{inr(order.payablePaise)}</TableCell>
                    <TableCell data-label="Payment"><StatusBadge value={order.paymentStatus} /></TableCell>
                    <TableCell data-label="Stage">{current?.stage.name || order.status.replaceAll("_", " ")}</TableCell>
                    <TableCell data-label=""><Button asChild size="sm" variant="outline"><Link href={`/customer/orders/${order.id}`}>View details</Link></Button></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
    </div>
  );
}
