"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SummaryStatCard } from "@/components/app/SummaryStatCard";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { StatusBadge } from "@/components/app/StatusBadge";
import { SideDrawer } from "@/components/app/SideDrawer";
import { ConfirmationDialog } from "@/components/app/ConfirmationDialog";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { ServiceEditor, type ServiceDraft } from "@/components/admin/ServiceEditor";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, inr } from "@/lib/client";
import { can, useSessionUser } from "@/lib/session-client";
import { usePagedQuery } from "@/lib/use-paged-query";

type AdminService = ServiceDraft & { id: string; category?: { name: string } };

function AdminServicesView() {
  const user = useSessionUser();
  const canCreate = can(user, "services.create");
  const canEdit = can(user, "services.edit");
  const params = useSearchParams();
  const paging = usePagedQuery();
  const [rows, setRows] = useState<AdminService[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [summary, setSummary] = useState({ total: 0, published: 0, draft: 0, archived: 0 });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [canSeeCost, setCanSeeCost] = useState(false);
  const [canExport, setCanExport] = useState(false);
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [pricing, setPricing] = useState("all");
  const [editing, setEditing] = useState<ServiceDraft | null>(null);
  const [markupBps, setMarkupBps] = useState(3000);
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<ServiceDraft[]>([]);

  const query = useMemo(() => {
    const search = new URLSearchParams(paging.params);
    if (category !== "all") search.set("category", category);
    if (status !== "all") search.set("status", status);
    if (pricing !== "all") search.set("pricing", pricing);
    search.set("direction", "asc");
    return search.toString();
  }, [paging.params, category, status, pricing]);

  async function load() {
    setLoading(true);
    const data = await api<{ services: AdminService[]; categories: { id: string; name: string }[]; summary: typeof summary; total: number; canSeeCost: boolean; canExport: boolean }>(`/api/v1/admin/services?${query}`);
    setRows(data.services);
    setCategories(data.categories);
    setSummary(data.summary);
    setTotal(data.total);
    setCanSeeCost(data.canSeeCost);
    setCanExport(data.canExport);
    setLoading(false);
  }

  useEffect(() => { load().catch((error: Error) => { toast.error(error.message); setLoading(false); }); }, [query]);
  useEffect(() => {
    if (!can(user, "settings.view")) return;
    api<{ markupBps: string }>("/api/v1/admin/settings").then((data) => setMarkupBps(Number(data.markupBps || 3000))).catch(() => undefined);
  }, [user]);
  useEffect(() => {
    if (canCreate && params.get("new") === "1") setEditing(blankService(categories[0]?.id || ""));
  }, [params, categories, canCreate]);

  function blankService(categoryId: string): ServiceDraft {
    return { categoryId, name: "", slug: "", shortDescription: "", fullDescription: "", governmentFeeMode: "NOT_ENTERED", governmentFeePaise: null, governmentFeeMinPaise: null, governmentFeeMaxPaise: null, salePricePaise: null, discountedPricePaise: null, gstRateBps: 1800, gstTreatment: "EXCLUSIVE", status: "DRAFT", costPaise: 0 };
  }

  async function exportCsv() {
    const data = await api<{ services: AdminService[] }>("/api/v1/admin/services");
    const header = "name,slug,categoryId,status,salePricePaise,governmentFeePaise";
    const lines = data.services.map((service) => [service.name, service.slug, service.categoryId, service.status, service.salePricePaise ?? "", service.governmentFeePaise ?? ""].join(","));
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "services.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Services" description="Search, filter, and edit catalogue services without leaving the list." actions={
        <>
          {canCreate ? <Button onClick={() => setEditing(blankService(categories[0]?.id || ""))}>Add service</Button> : null}
          {canCreate ? <Button variant="outline" onClick={() => setImportOpen(true)}>Import</Button> : null}
          {canExport ? <Button variant="outline" onClick={() => exportCsv().catch((error: Error) => toast.error(error.message))}>Export</Button> : null}
        </>
      } />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryStatCard label="Total" value={summary.total} />
        <SummaryStatCard label="Published" value={summary.published} />
        <SummaryStatCard label="Draft" value={summary.draft} />
        <SummaryStatCard label="Archived" value={summary.archived} />
      </div>
      <SearchFilterBar query={paging.q} onQueryChange={(value) => { paging.setQ(value); paging.setPage(1); }} placeholder="Search services">
        <Select value={category} onValueChange={(value) => { setCategory(value); paging.setPage(1); }}><SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All categories</SelectItem>{categories.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select>
        <Select value={status} onValueChange={(value) => { setStatus(value); paging.setPage(1); }}><SelectTrigger aria-label="Publication status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="PUBLISHED">Published</SelectItem><SelectItem value="DRAFT">Draft</SelectItem><SelectItem value="ARCHIVED">Archived</SelectItem></SelectContent></Select>
        <Select value={pricing} onValueChange={(value) => { setPricing(value); paging.setPage(1); }}><SelectTrigger aria-label="Pricing status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All pricing</SelectItem><SelectItem value="priced">Priced</SelectItem><SelectItem value="unpriced">Unpriced</SelectItem></SelectContent></Select>
      </SearchFilterBar>
      <DataTable
        loading={loading}
        rows={rows}
        emptyTitle="No services"
        columns={[
          { id: "name", header: "Service", sortValue: (row) => row.name, cell: (row) => row.name },
          { id: "category", header: "Category", cell: (row) => row.category?.name || "" },
          ...(canSeeCost ? [{ id: "cost", header: "B2B cost", sortValue: (row: AdminService) => row.costPaise ?? 0, cell: (row: AdminService) => inr(row.costPaise) }] : []),
          { id: "gov", header: "Govt fee", cell: (row) => row.governmentFeePaise != null ? inr(row.governmentFeePaise) : row.governmentFeeMode },
          { id: "gst", header: "GST", cell: (row) => `${(row.gstRateBps || 0) / 100}%` },
          { id: "sale", header: "Selling price", sortValue: (row) => row.salePricePaise ?? 0, cell: (row) => inr(row.salePricePaise) },
          { id: "status", header: "Status", sortValue: (row) => row.status, cell: (row) => <StatusBadge value={row.status} /> },
          { id: "actions", header: "Actions", cell: (row) => (
            <span className="flex flex-wrap gap-2">
              {canEdit ? <Button size="sm" variant="outline" onClick={(event) => { event.stopPropagation(); setEditing(row); }}>Edit</Button> : null}
              <Button size="sm" variant="ghost" asChild><a href={`/admin/services/${row.id}`}>Open</a></Button>
            </span>
          ) },
        ]}
      />
      <Pagination page={paging.page} pageSize={paging.pageSize} total={total} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
      <SideDrawer open={Boolean(editing)} onOpenChange={(open) => { if (!open) setEditing(null); }} title={editing?.id ? "Edit service" : "Add service"}>
        {editing ? <ServiceEditor service={editing} categories={categories} canSeeCost={canSeeCost} markupBps={markupBps} readOnly={editing.id ? !canEdit : !canCreate} onSaved={() => { setEditing(null); void load(); }} /> : null}
      </SideDrawer>
      <ConfirmationDialog open={importOpen} onOpenChange={setImportOpen} title="Import services from CSV" description="Choose a CSV with name, slug, categoryId, shortDescription, and costPaise columns. Valid rows are saved through the existing service API." confirmLabel="Choose file" onConfirm={() => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".csv,text/csv";
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) return;
          const text = await file.text();
          const [, ...lines] = text.split(/\r?\n/).filter(Boolean);
          const parsed = lines.map((line) => {
            const [name, slug, categoryId, shortDescription, costPaise] = line.split(",");
            return { ...blankService(categoryId || categories[0]?.id || ""), name, slug, shortDescription: shortDescription || name, fullDescription: shortDescription || name, costPaise: Number(costPaise || 0) };
          }).filter((row) => row.name && row.slug && row.categoryId);
          setImportRows(parsed);
        };
        input.click();
      }} />
      <ConfirmationDialog open={importRows.length > 0} onOpenChange={(open) => { if (!open) setImportRows([]); }} title={`Import ${importRows.length} services?`} description="Each row will be created with the current service save rules." confirmLabel="Import" onConfirm={() => {
        void (async () => {
          for (const row of importRows) {
            await api("/api/v1/admin/services", { method: "POST", body: JSON.stringify(row) });
          }
          setImportRows([]);
          setImportOpen(false);
          toast.success("Import finished");
          await load();
        })().catch((error: Error) => toast.error(error.message));
      }} />
    </div>
  );
}

export default function AdminServicesPage() {
  return <Suspense fallback={<LoadingSkeleton />}><AdminServicesView /></Suspense>;
}
