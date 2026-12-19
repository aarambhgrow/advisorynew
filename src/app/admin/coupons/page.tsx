"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { StatusBadge } from "@/components/app/StatusBadge";
import { SideDrawer } from "@/components/app/SideDrawer";
import { FormField } from "@/components/app/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, inr } from "@/lib/client";
import { usePagedQuery } from "@/lib/use-paged-query";

type Coupon = { id: string; code: string; description: string; percentOffBps: number | null; amountOffPaise: number | null; isActive: boolean };

export default function CouponsPage() {
  const paging = usePagedQuery();
  const [rows, setRows] = useState<Coupon[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [percent, setPercent] = useState("");
  const [amount, setAmount] = useState("");
  const query = useMemo(() => `${paging.params.toString()}&direction=asc`, [paging.params]);

  async function load() {
    setLoading(true);
    const data = await api<{ coupons: Coupon[]; total: number }>(`/api/v1/admin/coupons?${query}`);
    setRows(data.coupons);
    setTotal(data.total);
    setLoading(false);
  }
  useEffect(() => { load().catch((error: Error) => { toast.error(error.message); setLoading(false); }); }, [query]);

  return (
    <div className="space-y-4">
      <PageHeader title="Coupons" description="Coupons apply only when coupons are enabled in Super Admin settings." actions={<Button onClick={() => setCreating(true)}>Create coupon</Button>} />
      <SearchFilterBar query={paging.q} onQueryChange={(value) => { paging.setQ(value); paging.setPage(1); }} placeholder="Search coupons" />
      <DataTable
        loading={loading}
        rows={rows}
        emptyTitle="No coupons"
        columns={[
          { id: "code", header: "Code", sortValue: (row) => row.code, cell: (row) => row.code },
          { id: "description", header: "Description", cell: (row) => row.description },
          { id: "discount", header: "Discount", cell: (row) => row.percentOffBps ? `${row.percentOffBps / 100}%` : inr(row.amountOffPaise) },
          { id: "status", header: "Status", cell: (row) => <StatusBadge value={row.isActive ? "ACTIVE" : "SUSPENDED"} /> },
        ]}
      />
      <Pagination page={paging.page} pageSize={paging.pageSize} total={total} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
      <SideDrawer open={creating} onOpenChange={setCreating} title="Create coupon">
        <div className="space-y-3">
          <FormField label="Code"><Input value={code} onChange={(event) => setCode(event.target.value)} /></FormField>
          <FormField label="Description"><Input value={description} onChange={(event) => setDescription(event.target.value)} /></FormField>
          <FormField label="Percent off"><Input value={percent} onChange={(event) => setPercent(event.target.value)} /></FormField>
          <FormField label="Amount off"><Input value={amount} onChange={(event) => setAmount(event.target.value)} /></FormField>
          <Button onClick={() => {
            void api("/api/v1/admin/coupons", { method: "POST", body: JSON.stringify({ code, description, percentOffBps: percent ? Math.round(Number(percent) * 100) : null, amountOffPaise: amount ? Math.round(Number(amount) * 100) : null }) })
              .then(() => { toast.success("Coupon saved"); setCreating(false); setCode(""); setDescription(""); setPercent(""); setAmount(""); return load(); })
              .catch((error: Error) => toast.error(error.message));
          }}>Save coupon</Button>
        </div>
      </SideDrawer>
    </div>
  );
}
