"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SummaryStatCard } from "@/components/app/SummaryStatCard";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { ConfirmationDialog } from "@/components/app/ConfirmationDialog";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, inr } from "@/lib/client";
import { usePagedQuery } from "@/lib/use-paged-query";

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

type Finance = {
  collectionsPaise: number;
  pendingPaise: number;
  refundPaise: number;
  gatewayChargesPaise: number;
  governmentPaise: number;
  revenuePaise: number;
  costPaise?: number;
  grossMarginPaise?: number;
  total?: number;
  orders: { id: string; orderNumber: string; customer: string; revenuePaise: number; marginPaise?: number }[];
  refunds: { id: string; amountPaise: number; status: string; order: { orderNumber: string } }[];
  webhooks: { id: string; eventType: string; signatureOk: boolean; processedAt: string | null }[];
};

export default function FinancePage() {
  const paging = usePagedQuery();
  const [from, setFrom] = useState(isoDate(new Date(Date.now() - 30 * 86400000)));
  const [to, setTo] = useState(isoDate(new Date()));
  const [data, setData] = useState<Finance | null>(null);
  const [orderId, setOrderId] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const query = useMemo(() => {
    const search = new URLSearchParams(paging.params);
    if (from) search.set("from", from);
    if (to) search.set("to", to);
    return search.toString();
  }, [paging.params, from, to]);

  async function load() {
    setData(await api<Finance>(`/api/v1/admin/finance?${query}`));
  }
  useEffect(() => { load().catch((error: Error) => toast.error(error.message)); }, [query]);
  if (!data) return <LoadingSkeleton />;

  return (
    <div className="space-y-4">
      <PageHeader title="Finance" description="Collections load for the last 30 days and stay separate from government fees." />
      <div className="flex flex-wrap gap-2">
        <Input type="date" value={from} onChange={(event) => { setFrom(event.target.value); paging.setPage(1); }} aria-label="From date" />
        <Input type="date" value={to} onChange={(event) => { setTo(event.target.value); paging.setPage(1); }} aria-label="To date" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryStatCard label="Collections" value={inr(data.collectionsPaise)} />
        <SummaryStatCard label="Pending payments" value={inr(data.pendingPaise)} />
        <SummaryStatCard label="Refunds" value={inr(data.refundPaise)} />
        <SummaryStatCard label="Gateway charges" value={inr(data.gatewayChargesPaise)} />
        <SummaryStatCard label="Government fees" value={inr(data.governmentPaise)} />
        <SummaryStatCard label="Service revenue" value={inr(data.revenuePaise)} />
        {data.costPaise != null ? <SummaryStatCard label="B2B cost" value={inr(data.costPaise)} /> : null}
        {data.grossMarginPaise != null ? <SummaryStatCard label="Gross profit" value={inr(data.grossMarginPaise)} /> : null}
      </div>
      <DataTable rows={data.orders} emptyTitle="No captured orders" columns={[
        { id: "order", header: "Order", cell: (row) => row.orderNumber },
        { id: "customer", header: "Customer", cell: (row) => row.customer },
        { id: "revenue", header: "Revenue", cell: (row) => inr(row.revenuePaise) },
        ...(data.costPaise != null ? [{ id: "margin", header: "Margin", cell: (row: Finance["orders"][number]) => inr(row.marginPaise) }] : []),
      ]} />
      <Pagination page={paging.page} pageSize={paging.pageSize} total={data.total || data.orders.length} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
      <h2 className="font-semibold">Refunds</h2>
      <DataTable rows={data.refunds.map((row) => ({ ...row }))} emptyTitle="No refunds" columns={[
        { id: "order", header: "Order", cell: (row) => row.order.orderNumber },
        { id: "amount", header: "Amount", cell: (row) => inr(row.amountPaise) },
        { id: "status", header: "Status", cell: (row) => row.status },
      ]} />
      <h2 className="font-semibold">Webhook logs</h2>
      <DataTable rows={data.webhooks} emptyTitle="No webhooks" columns={[
        { id: "event", header: "Event", cell: (row) => row.eventType },
        { id: "signed", header: "Signature", cell: (row) => row.signatureOk ? "Signed" : "Unsigned" },
        { id: "processed", header: "Processed", cell: (row) => row.processedAt ? "Processed" : "Pending" },
      ]} />
      <div className="grid gap-2 rounded-xl border border-border p-4 md:grid-cols-3">
        <Input value={orderId} onChange={(event) => setOrderId(event.target.value)} placeholder="Order id" aria-label="Refund order id" />
        <Input value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Amount" aria-label="Refund amount" />
        <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason" aria-label="Refund reason" />
        <Button onClick={() => setConfirm(true)}>Record refund</Button>
      </div>
      <ConfirmationDialog open={confirm} onOpenChange={setConfirm} title="Record this refund?" description="The existing finance refund action will run for the selected order." confirmLabel="Record refund" destructive onConfirm={() => {
        void api("/api/v1/admin/finance", { method: "POST", body: JSON.stringify({ orderId, amountPaise: Math.round(Number(amount) * 100), reason }) })
          .then(() => { setConfirm(false); toast.success("Refund recorded"); return load(); })
          .catch((error: Error) => toast.error(error.message));
      }} />
    </div>
  );
}
