"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { StatusBadge } from "@/components/app/StatusBadge";
import { SideDrawer } from "@/components/app/SideDrawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField } from "@/components/app/FormField";
import { api, inr } from "@/lib/client";
import { can, useSessionUser } from "@/lib/session-client";
import { usePagedQuery } from "@/lib/use-paged-query";
import type { BuilderPackage } from "@/components/admin/PackageBuilder";

type AdminPackage = BuilderPackage & {
  industry?: { name: string } | null;
  totals?: { totalCostPaise?: number; totalSalePaise: number; totalGovernmentPaise: number };
};

export default function AdminPackagesPage() {
  const user = useSessionUser();
  const canEdit = can(user, "packages.edit");
  const paging = usePagedQuery();
  const [rows, setRows] = useState<AdminPackage[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [canSeeCost, setCanSeeCost] = useState(false);
  const [status, setStatus] = useState("all");
  const [tier, setTier] = useState("all");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");

  const query = useMemo(() => {
    const search = new URLSearchParams(paging.params);
    if (status !== "all") search.set("status", status);
    if (tier !== "all") search.set("tier", tier);
    search.set("direction", "asc");
    return search.toString();
  }, [paging.params, status, tier]);

  async function load() {
    setLoading(true);
    const data = await api<{ packages: AdminPackage[]; total: number; canSeeCost: boolean }>(`/api/v1/admin/packages?${query}`);
    setRows(data.packages);
    setTotal(data.total);
    setCanSeeCost(data.canSeeCost);
    setLoading(false);
  }

  useEffect(() => { load().catch((error: Error) => { toast.error(error.message); setLoading(false); }); }, [query]);

  return (
    <div className="space-y-4">
      <PageHeader title="Packages" description="Compare package prices and manage the services in each tier." actions={canEdit ? <Button onClick={() => setCreating(true)}>Add package</Button> : null} />
      <SearchFilterBar query={paging.q} onQueryChange={(value) => { paging.setQ(value); paging.setPage(1); }} placeholder="Search packages">
        <Select value={status} onValueChange={(value) => { setStatus(value); paging.setPage(1); }}><SelectTrigger aria-label="Package status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="PUBLISHED">Published</SelectItem><SelectItem value="DRAFT">Draft</SelectItem><SelectItem value="ARCHIVED">Archived</SelectItem></SelectContent></Select>
        <Select value={tier} onValueChange={(value) => { setTier(value); paging.setPage(1); }}><SelectTrigger aria-label="Package tier"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All tiers</SelectItem>{["BASIC", "GROWTH", "ULTIMATE", "ULTIMATE_TECHNO", "CUSTOM", "CS"].map((item) => <SelectItem key={item} value={item}>{item.replaceAll("_", " ")}</SelectItem>)}</SelectContent></Select>
      </SearchFilterBar>
      <DataTable
        loading={loading}
        rows={rows}
        emptyTitle="No packages"
        columns={[
          { id: "name", header: "Package", sortValue: (row) => row.name, cell: (row) => row.name },
          { id: "tier", header: "Tier", sortValue: (row) => row.tier, cell: (row) => row.tier.replaceAll("_", " ") },
          { id: "industry", header: "Industry", cell: (row) => row.industry?.name || "—" },
          { id: "services", header: "Services", cell: (row) => row.items.length },
          ...(canSeeCost ? [{ id: "cost", header: "B2B cost", cell: (row: AdminPackage) => inr(row.totals?.totalCostPaise) }] : []),
          { id: "sale", header: "Service total", cell: (row) => inr(row.totals?.totalSalePaise) },
          { id: "price", header: "Package price", sortValue: (row) => row.finalPricePaise ?? 0, cell: (row) => inr(row.finalPricePaise) },
          { id: "status", header: "Status", sortValue: (row) => row.status, cell: (row) => <StatusBadge value={row.status} /> },
          { id: "actions", header: "Actions", cell: (row) => <Button size="sm" variant="outline" asChild><Link href={`/admin/packages/${row.id}`}>Open builder</Link></Button> },
        ]}
      />
      <Pagination page={paging.page} pageSize={paging.pageSize} total={total} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
      <SideDrawer open={creating} onOpenChange={setCreating} title="Add package">
        <div className="space-y-3">
          <FormField label="Name"><Input value={name} onChange={(event) => setName(event.target.value)} /></FormField>
          <FormField label="Slug"><Input value={slug} onChange={(event) => setSlug(event.target.value)} /></FormField>
          <Button onClick={() => {
            void api<{ package: { id: string } }>("/api/v1/admin/packages", { method: "POST", body: JSON.stringify({ name, slug, kind: "CUSTOM", tier: "CUSTOM", description: name, status: "DRAFT", items: [] }) })
              .then((data) => { toast.success("Draft package created"); setCreating(false); window.location.href = `/admin/packages/${data.package.id}`; })
              .catch((error: Error) => toast.error(error.message));
          }}>Create draft</Button>
        </div>
      </SideDrawer>
    </div>
  );
}
