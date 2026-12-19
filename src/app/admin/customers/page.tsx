"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/client";
import { usePagedQuery } from "@/lib/use-paged-query";

type Customer = { id: string; name: string; email: string; mobile?: string | null; status: string; orders: { id: string }[] };

export default function CustomersPage() {
  const paging = usePagedQuery();
  const [rows, setRows] = useState<Customer[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("all");
  const query = useMemo(() => {
    const search = new URLSearchParams(paging.params);
    if (status !== "all") search.set("status", status);
    return search.toString();
  }, [paging.params, status]);

  useEffect(() => {
    setLoading(true);
    api<{ customers: Customer[]; total: number }>(`/api/v1/admin/customers?${query}`)
      .then((data) => { setRows(data.customers); setTotal(data.total); })
      .catch((error: Error) => toast.error(error.message))
      .finally(() => setLoading(false));
  }, [query]);

  return (
    <div className="space-y-4">
      <PageHeader title="Customers" description="Find customer accounts, order history and contact details." />
      <SearchFilterBar query={paging.q} onQueryChange={(value) => { paging.setQ(value); paging.setPage(1); }} placeholder="Search customers">
        <Select value={status} onValueChange={(value) => { setStatus(value); paging.setPage(1); }}>
          <SelectTrigger aria-label="Customer status"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="ACTIVE">Active</SelectItem><SelectItem value="SUSPENDED">Suspended</SelectItem></SelectContent>
        </Select>
      </SearchFilterBar>
      <DataTable
        loading={loading}
        rows={rows}
        emptyTitle="No customers"
        columns={[
          { id: "name", header: "Customer", sortValue: (row) => row.name, cell: (row) => row.name },
          { id: "email", header: "Email", sortValue: (row) => row.email, cell: (row) => row.email },
          { id: "orders", header: "Orders", sortValue: (row) => row.orders.length, cell: (row) => row.orders.length },
          { id: "status", header: "Status", sortValue: (row) => row.status, cell: (row) => <StatusBadge value={row.status} /> },
          { id: "actions", header: "Actions", cell: (row) => <Button size="sm" variant="outline" asChild><Link href={`/admin/customers/${row.id}`}>Open</Link></Button> },
        ]}
      />
      <Pagination page={paging.page} pageSize={paging.pageSize} total={total} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
    </div>
  );
}
