"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { SideDrawer } from "@/components/app/SideDrawer";
import { api } from "@/lib/client";
import { usePagedQuery } from "@/lib/use-paged-query";

type AuditLog = { id: string; createdAt: string; action: string; entityType: string; entityId?: string | null; beforeJson?: unknown; afterJson?: unknown; actor?: { name: string } | null };

export default function AuditPage() {
  const paging = usePagedQuery();
  const [rows, setRows] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<AuditLog | null>(null);
  const query = useMemo(() => paging.params.toString(), [paging.params]);

  useEffect(() => {
    setLoading(true);
    api<{ logs: AuditLog[]; total: number }>(`/api/v1/admin/audit?${query}`)
      .then((data) => { setRows(data.logs); setTotal(data.total); })
      .catch((error: Error) => toast.error(error.message))
      .finally(() => setLoading(false));
  }, [query]);

  return (
    <div className="space-y-4">
      <PageHeader title="Audit log" description="Search recent staff actions and open a record for the before and after values." />
      <SearchFilterBar query={paging.q} onQueryChange={(value) => { paging.setQ(value); paging.setPage(1); }} placeholder="Search audit" />
      <DataTable
        loading={loading}
        rows={rows}
        emptyTitle="No audit rows"
        onRowClick={setOpen}
        columns={[
          { id: "time", header: "Time", sortValue: (row) => row.createdAt, cell: (row) => new Date(row.createdAt).toLocaleString() },
          { id: "actor", header: "Actor", cell: (row) => row.actor?.name || "System" },
          { id: "action", header: "Action", sortValue: (row) => row.action, cell: (row) => row.action },
          { id: "entity", header: "Entity", cell: (row) => row.entityType },
        ]}
      />
      <Pagination page={paging.page} pageSize={paging.pageSize} total={total} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
      <SideDrawer open={Boolean(open)} onOpenChange={(next) => { if (!next) setOpen(null); }} title={open?.action || "Audit record"}>
        {open ? (
          <div className="space-y-3 text-sm">
            <p>{new Date(open.createdAt).toLocaleString()} · {open.actor?.name || "System"} · {open.entityType}</p>
            {open.beforeJson ? <pre className="overflow-auto rounded-lg border border-border p-3 text-xs">Before: {JSON.stringify(open.beforeJson, null, 2)}</pre> : null}
            {open.afterJson ? <pre className="overflow-auto rounded-lg border border-border p-3 text-xs">After: {JSON.stringify(open.afterJson, null, 2)}</pre> : null}
          </div>
        ) : null}
      </SideDrawer>
    </div>
  );
}
