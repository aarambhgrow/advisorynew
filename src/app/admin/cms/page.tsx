"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { StatusBadge } from "@/components/app/StatusBadge";
import { SideDrawer } from "@/components/app/SideDrawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/client";
import { usePagedQuery } from "@/lib/use-paged-query";

type Page = { id: string; slug: string; title: string; body: string; status: string; imageAssetId?: string | null; seoTitle?: string; seoDescription?: string; seoEditable?: boolean; updatedAt?: string };

export default function CmsPage() {
  const paging = usePagedQuery();
  const [rows, setRows] = useState<Page[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Page | null>(null);
  const [revisions, setRevisions] = useState<{ id: string; createdAt: string; actor?: { name: string } | null }[]>([]);
  const query = useMemo(() => paging.params.toString(), [paging.params]);

  async function load() {
    setLoading(true);
    const data = await api<{ pages: Page[]; total: number }>(`/api/v1/admin/cms?${query}`);
    setRows(data.pages);
    setTotal(data.total);
    setLoading(false);
  }
  useEffect(() => { load().catch((error: Error) => { toast.error(error.message); setLoading(false); }); }, [query]);

  async function open(page: Page) {
    const data = await api<{ pages: Page[]; revisions: { id: string; createdAt: string; actor?: { name: string } | null }[] }>(`/api/v1/admin/cms?id=${page.id}`);
    setEditing(data.pages[0] || page);
    setRevisions(data.revisions || []);
  }

  return (
    <div className="space-y-4">
      <PageHeader title="CMS" description="Edit page content, publication status, and SEO when Super Admin settings access is available." />
      <SearchFilterBar query={paging.q} onQueryChange={(value) => { paging.setQ(value); paging.setPage(1); }} placeholder="Search pages" />
      <DataTable
        loading={loading}
        rows={rows}
        emptyTitle="No CMS pages"
        columns={[
          { id: "title", header: "Title", sortValue: (row) => row.title, cell: (row) => row.title },
          { id: "slug", header: "Slug", cell: (row) => row.slug },
          { id: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
          { id: "actions", header: "Actions", cell: (row) => <Button size="sm" variant="outline" onClick={() => open(row).catch((error: Error) => toast.error(error.message))}>Edit</Button> },
        ]}
      />
      <Pagination page={paging.page} pageSize={paging.pageSize} total={total} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
      <SideDrawer open={Boolean(editing)} onOpenChange={(next) => { if (!next) setEditing(null); }} title={editing?.title || "CMS page"}>
        {editing ? (
          <form className="space-y-3" onSubmit={(event) => {
            event.preventDefault();
            void api("/api/v1/admin/cms", { method: "POST", body: JSON.stringify(editing) }).then(() => { toast.success("Page saved"); setEditing(null); return load(); }).catch((error: Error) => toast.error(error.message));
          }}>
            <Input value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} aria-label="Page title" />
            <Textarea value={editing.body} onChange={(event) => setEditing({ ...editing, body: event.target.value })} aria-label="Page body" />
            <Input value={editing.imageAssetId || ""} onChange={(event) => setEditing({ ...editing, imageAssetId: event.target.value || null })} placeholder="Image asset id" />
            <Select value={editing.status} onValueChange={(value) => setEditing({ ...editing, status: value })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="DRAFT">Draft</SelectItem><SelectItem value="PUBLISHED">Published</SelectItem><SelectItem value="ARCHIVED">Archived</SelectItem></SelectContent>
            </Select>
            <Input value={editing.seoTitle || ""} disabled={!editing.seoEditable} onChange={(event) => setEditing({ ...editing, seoTitle: event.target.value })} placeholder="SEO title" />
            <Textarea value={editing.seoDescription || ""} disabled={!editing.seoEditable} onChange={(event) => setEditing({ ...editing, seoDescription: event.target.value })} placeholder="SEO description" />
            {!editing.seoEditable ? <p className="text-xs text-muted-foreground">SEO fields are saved by Super Admin.</p> : null}
            <div className="rounded-lg border border-border p-3 text-sm">
              <p className="font-medium">Preview</p>
              <p>{editing.title}</p>
              <p className="text-muted-foreground">{editing.body}</p>
            </div>
            <div className="space-y-1 text-xs text-muted-foreground">
              <p>Updated {editing.updatedAt ? new Date(editing.updatedAt).toLocaleString() : "recently"}</p>
              {revisions.map((row) => <p key={row.id}>{new Date(row.createdAt).toLocaleString()} · {row.actor?.name || "System"}</p>)}
            </div>
            <Button>Save page</Button>
          </form>
        ) : null}
      </SideDrawer>
    </div>
  );
}
