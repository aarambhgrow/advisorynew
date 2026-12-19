"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { Pagination } from "@/components/app/Pagination";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { EmptyState } from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/client";
import { usePagedQuery } from "@/lib/use-paged-query";

type Asset = { id: string; originalName: string; storageState: string; mimeType: string };
type Named = { id: string; name?: string; title?: string };

export default function MediaPage() {
  const paging = usePagedQuery();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [services, setServices] = useState<Named[]>([]);
  const [packages, setPackages] = useState<Named[]>([]);
  const [pages, setPages] = useState<Named[]>([]);
  const query = useMemo(() => paging.params.toString(), [paging.params]);

  async function load() {
    setLoading(true);
    const data = await api<{ assets: Asset[]; total: number }>(`/api/v1/media/library?${query}`);
    setAssets(data.assets);
    setTotal(data.total);
    setLoading(false);
  }
  useEffect(() => { load().catch((error: Error) => { toast.error(error.message); setLoading(false); }); }, [query]);
  useEffect(() => {
    api<{ services: Named[] }>("/api/v1/admin/services").then((data) => setServices(data.services)).catch(() => setServices([]));
    api<{ packages: Named[] }>("/api/v1/admin/packages").then((data) => setPackages(data.packages)).catch(() => setPackages([]));
    api<{ pages: Named[] }>("/api/v1/admin/cms").then((data) => setPages(data.pages)).catch(() => setPages([]));
  }, []);

  async function preview(id: string) {
    const signed = await api<{ url: string }>(`/api/v1/media/${id}/token`);
    window.open(signed.url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Media library" description="Upload files, preview them and attach them to your catalogue or pages." />
      <form className="flex flex-wrap items-end gap-2" onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const csrf = document.cookie.split("; ").find((row) => row.startsWith("ag_csrf="))?.split("=")[1] || "";
        const response = await fetch("/api/v1/media/library", { method: "POST", body: form, credentials: "include", headers: { "x-csrf-token": decodeURIComponent(csrf) } });
        const data = await response.json();
        if (!response.ok) toast.error(data.error || "Upload failed");
        else { toast.success("File stored"); await load(); }
      }}>
        <Input type="file" name="file" required aria-label="Upload media" />
        <select name="visibility" className="h-8 rounded-lg border border-border px-2 text-sm" defaultValue="PRIVATE"><option>PRIVATE</option><option>CMS</option></select>
        <Button>Upload</Button>
      </form>
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl label="Media view" value={view} onChange={setView} options={[{ value: "grid", label: "Grid" }, { value: "list", label: "List" }]} />
      </div>
      <SearchFilterBar query={paging.q} onQueryChange={(value) => { paging.setQ(value); paging.setPage(1); }} placeholder="Search media" />
      {loading ? <LoadingSkeleton /> : assets.length === 0 ? <EmptyState title="No media" description="Upload a file to start the library." /> : (
        <div className={view === "grid" ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-3" : "space-y-2"}>
          {assets.map((asset) => (
            <form key={asset.id} className="rounded-xl border border-border bg-card p-3 text-sm" onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void api("/api/v1/media/library", { method: "PATCH", body: JSON.stringify({ assetId: asset.id, usageType: form.get("usageType"), refId: form.get("refId") }) }).then(() => toast.success("File attached")).catch((error: Error) => toast.error(error.message));
            }}>
              <p className="font-medium">{asset.originalName}</p>
              <p className="text-muted-foreground">{asset.mimeType} · {asset.storageState}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => preview(asset.id).catch((error: Error) => toast.error(error.message))}>Preview</Button>
                <select name="usageType" className="h-7 rounded-lg border border-border px-2 text-xs" defaultValue="SERVICE_IMAGE">
                  <option value="SERVICE_IMAGE">Service image</option>
                  <option value="PACKAGE_IMAGE">Package image</option>
                  <option value="CMS_FILE">CMS file</option>
                </select>
                <select name="refId" className="h-7 max-w-40 rounded-lg border border-border px-2 text-xs">
                  {services.map((row) => <option key={`s-${row.id}`} value={row.id}>{row.name}</option>)}
                  {packages.map((row) => <option key={`p-${row.id}`} value={row.id}>{row.name}</option>)}
                  {pages.map((row) => <option key={`c-${row.id}`} value={row.id}>{row.title}</option>)}
                </select>
                <Button size="sm">Attach</Button>
              </div>
              <label className="mt-2 block text-xs">Replace by uploading a new file, then attach it.
                <Input className="mt-1" type="file" onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  const form = new FormData();
                  form.set("file", file);
                  form.set("visibility", "PRIVATE");
                  const csrf = document.cookie.split("; ").find((row) => row.startsWith("ag_csrf="))?.split("=")[1] || "";
                  const response = await fetch("/api/v1/media/library", { method: "POST", body: form, credentials: "include", headers: { "x-csrf-token": decodeURIComponent(csrf) } });
                  if (!response.ok) toast.error("Replace upload failed");
                  else { toast.success("Replacement uploaded. Attach the new file to the same record."); await load(); }
                }} />
              </label>
            </form>
          ))}
        </div>
      )}
      <Pagination page={paging.page} pageSize={paging.pageSize} total={total} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
    </div>
  );
}
