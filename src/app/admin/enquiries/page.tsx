"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { SideDrawer } from "@/components/app/SideDrawer";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client";
import { usePagedQuery } from "@/lib/use-paged-query";

type Enquiry = { id:string; name:string; email:string; mobile:string; serviceName:string | null; message:string; createdAt:string; readAt:string | null };
type Inbox = { rows:Enquiry[]; total:number; unread:number; canEdit:boolean };

export default function EnquiriesPage() {
  const paging = usePagedQuery();
  const [inbox,setInbox] = useState<Inbox | null>(null);
  const [selected,setSelected] = useState<Enquiry | null>(null);
  const [unread,setUnread] = useState(false);
  const [version,refresh] = useState(0);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const [updateError,setUpdateError] = useState("");
  const query = paging.params.toString() + (unread ? "&unread=1" : "");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      api<Inbox>("/api/v1/admin/enquiries?" + query, { signal:controller.signal })
        .then(data => { if (!controller.signal.aborted) setInbox(data); })
        .catch(err => { if (!controller.signal.aborted) setError(err.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, version]);

  async function changeStatus(row: Enquiry) {
    setSaving(true);
    setUpdateError("");
    try {
      await api("/api/v1/admin/enquiries",{method:"PATCH",body:JSON.stringify({id:row.id,read:!row.readAt})});
      if (unread && inbox?.rows.length === 1 && paging.page > 1) paging.setPage(paging.page - 1);
      setSelected(null);
      refresh(value => value + 1);
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : "Could not update status.");
    } finally { setSaving(false); }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Enquiries" description="Messages submitted through the Contact page."
        actions={<Button variant="outline" onClick={() => refresh(value=>value+1)}>Refresh</Button>} />
      <SearchFilterBar query={paging.q} onQueryChange={q=>{paging.setQ(q);paging.setPage(1);}} placeholder="Search by name, email, mobile or service">
        <Button variant={unread ? "default" : "outline"} aria-pressed={unread}
          onClick={() => { setUnread(!unread); paging.setPage(1); }}>Unread ({inbox?.unread ?? 0})</Button>
      </SearchFilterBar>
      {error ? <p role="alert" className="text-destructive">{error}</p> : <>
        <DataTable rows={inbox?.rows ?? []} loading={loading} emptyTitle={unread ? "No unread enquiries" : "No enquiries found"}
          columns={[
            {id:"name",header:"Name",cell:row=>row.name},
            {id:"service",header:"Service",cell:row=>row.serviceName || "General enquiry"},
            {id:"time",header:"Received",cell:row=>new Date(row.createdAt).toLocaleString("en-IN")},
            {id:"status",header:"Status",cell:row=>row.readAt ? "Read" : <b className="rounded bg-secondary px-2 py-1">Unread</b>},
            {id:"open",header:"Message",cell:row=><Button variant="outline" onClick={()=>{setSelected(row);setUpdateError("");}}>View enquiry</Button>},
          ]} />
        <Pagination page={paging.page} pageSize={paging.pageSize} total={inbox?.total ?? 0}
          onPageChange={paging.setPage} onPageSizeChange={size=>{paging.setPageSize(size);paging.setPage(1);}} />
      </>}
      <SideDrawer open={!!selected} onOpenChange={open=>{if(!open) setSelected(null);}} title={selected?.name || "Enquiry"}
        description={selected?.serviceName || "General enquiry"}>
        {selected && <div className="space-y-4 [overflow-wrap:anywhere]">
          <a className="block text-primary underline" href={"tel:"+selected.mobile.replace(/[^+\d]/g,"")}>{selected.mobile}</a>
          <a className="block text-primary underline" href={"mailto:"+selected.email}>{selected.email}</a>
          <p className="rounded-xl bg-secondary p-4 whitespace-pre-wrap">{selected.message}</p>
          {updateError && <p role="alert" className="text-destructive">{updateError}</p>}
          {inbox?.canEdit && <Button disabled={saving} onClick={()=>changeStatus(selected)}>Mark as {selected.readAt ? "unread" : "read"}</Button>}
        </div>}
      </SideDrawer>
    </div>
  );
}
