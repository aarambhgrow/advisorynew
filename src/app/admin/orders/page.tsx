"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SummaryStatCard } from "@/components/app/SummaryStatCard";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { api, inr } from "@/lib/client";
import { usePagedQuery } from "@/lib/use-paged-query";

type OrderRow = { id: string; orderNumber: string; status: string; payablePaise: number; user: { name: string }; assignee?: { name: string } | null };

export default function AdminOrdersPage() {
  const paging = usePagedQuery();
  const [rows, setRows] = useState<OrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({ new: 0, inProgress: 0, customerAction: 0, government: 0, completed: 0, overdue: 0 });
  const query = useMemo(() => paging.params.toString(), [paging.params]);

  useEffect(() => {
    setLoading(true);
    api<{ orders: OrderRow[]; total: number; summary?: typeof summary }>(`/api/v1/ops/orders?${query}`)
      .then((data) => { setRows(data.orders); setTotal(data.total); if (data.summary) setSummary(data.summary); })
      .catch((error: Error) => toast.error(error.message))
      .finally(() => setLoading(false));
  }, [query]);

  return (
    <div className="space-y-4">
      <PageHeader title="Orders" description="Track order status, amounts and staff assignments." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <SummaryStatCard label="New" value={summary.new} />
        <SummaryStatCard label="In Progress" value={summary.inProgress} />
        <SummaryStatCard label="Customer Action Required" value={summary.customerAction} />
        <SummaryStatCard label="Government Processing" value={summary.government} />
        <SummaryStatCard label="Completed" value={summary.completed} />
        <SummaryStatCard label="Overdue" value={summary.overdue} />
      </div>
      <SearchFilterBar query={paging.q} onQueryChange={(value) => { paging.setQ(value); paging.setPage(1); }} placeholder="Search orders" />
      <DataTable
        loading={loading}
        rows={rows}
        emptyTitle="No orders"
        columns={[
          { id: "order", header: "Order", sortValue: (row) => row.orderNumber, cell: (row) => row.orderNumber },
          { id: "customer", header: "Customer", cell: (row) => row.user.name },
          { id: "status", header: "Status", sortValue: (row) => row.status, cell: (row) => <StatusBadge value={row.status} /> },
          { id: "amount", header: "Payable", sortValue: (row) => row.payablePaise, cell: (row) => inr(row.payablePaise) },
          { id: "assignee", header: "Assignee", cell: (row) => row.assignee?.name || "Unassigned" },
          { id: "actions", header: "Actions", cell: (row) => <Button size="sm" variant="outline" asChild><Link href={`/admin/orders/${row.id}`}>Open</Link></Button> },
        ]}
      />
      <Pagination page={paging.page} pageSize={paging.pageSize} total={total} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
    </div>
  );
}
