"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { StatusBadge } from "@/components/app/StatusBadge";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { ConfirmationDialog } from "@/components/app/ConfirmationDialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/client";
import { usePagedQuery } from "@/lib/use-paged-query";
import { useSessionUser } from "@/lib/session-client";

type OrderRow = {
  id: string;
  orderNumber: string;
  status: string;
  assignedEmployeeId?: string | null;
  user: { name: string };
  items: { title: string }[];
  applications?: { id: string }[];
  assignee?: { name: string } | null;
  workflows: { stages: { id: string; status: string; dueAt: string | null; stage: { name: string } }[] }[];
};

const presets = ["My Assigned Work", "Department Queue", "Pending Review", "Documents Waiting", "Customer Responses", "Applications in Process", "Overdue Tasks"] as const;

export default function QueuePage() {
  const paging = usePagedQuery();
  const user = useSessionUser();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [staff, setStaff] = useState<{ id: string; name: string }[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("all");
  const [assignee, setAssignee] = useState("all");
  const [preset, setPreset] = useState<(typeof presets)[number]>("Department Queue");
  const [view, setView] = useState<"table" | "kanban">("table");
  const [documents, setDocuments] = useState<{ id: string; name: string; status: string; orderId?: string | null }[]>([]);
  const [tickets, setTickets] = useState<{ id: string; subject: string; status: string; orderId?: string | null }[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkAssignee, setBulkAssignee] = useState("");
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [confirmMove, setConfirmMove] = useState<OrderRow | null>(null);

  const query = useMemo(() => {
    const search = new URLSearchParams(paging.params);
    if (status !== "all") search.set("status", status);
    if (preset === "My Assigned Work" && user?.id) search.set("assignee", user.id);
    else if (assignee !== "all") search.set("assignee", assignee);
    if (preset === "Overdue Tasks") search.set("overdue", "true");
    if (preset === "Applications in Process") search.set("status", "IN_PROGRESS");
    return search.toString();
  }, [paging.params, status, assignee, preset, user?.id]);

  const load = useCallback(async () => {
    setLoading(true);
    const data = await api<{ orders: OrderRow[]; staff: { id: string; name: string }[]; total: number }>(`/api/v1/ops/orders?${query}`);
    let next = data.orders;
    if (preset === "Applications in Process") next = next.filter((order) => (order.applications || []).length > 0 || order.status === "IN_PROGRESS");
    setOrders(next);
    setStaff(data.staff || []);
    setTotal(data.total ?? next.length);
    setLoading(false);
  }, [query, preset]);

  useEffect(() => { load().catch((error: Error) => { toast.error(error.message); setLoading(false); }); }, [load]);
  useEffect(() => {
    api<{ documents: { id: string; name: string; status: string; orderId?: string | null }[] }>("/api/v1/documents").then((data) => setDocuments(data.documents)).catch(() => setDocuments([]));
    api<{ tickets: { id: string; subject: string; status: string; orderId?: string | null }[] }>("/api/v1/queries").then((data) => setTickets(data.tickets)).catch(() => setTickets([]));
  }, []);

  const visibleOrders = preset === "Pending Review"
    ? orders.filter((order) => documents.some((document) => document.orderId === order.id && ["UPLOADED", "UNDER_REVIEW"].includes(document.status)))
    : preset === "Documents Waiting"
      ? orders.filter((order) => documents.some((document) => document.orderId === order.id && ["REQUESTED", "REPLACEMENT_REQUIRED", "REJECTED"].includes(document.status)))
      : preset === "Customer Responses"
        ? orders.filter((order) => tickets.some((ticket) => ticket.orderId === order.id && ticket.status === "WAITING_FOR_AARAMBHGROW"))
        : orders;

  const columns = ["DRAFT", "PENDING_PAYMENT", "PAID", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"];
  const boardColumns = columns.filter(column => column === "COMPLETED" || visibleOrders.some(order => order.status === column));

  return (
    <div className="space-y-4">
      <PageHeader title="Work queue" description="Find orders by status, customer or service, then open an order to review the work." />
      <div className="ops-presets" role="group" aria-label="Queue filters">
        {presets.map((item) => <Button key={item} aria-pressed={preset === item} size="sm" variant={preset === item ? "default" : "outline"} onClick={() => { setPreset(item); paging.setPage(1); }}>{item}</Button>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl label="Queue view" value={view} onChange={setView} options={[{ value: "table", label: "Table" }, { value: "kanban", label: "Kanban" }]} />
        <Button variant="outline" disabled={selected.length === 0} onClick={() => setConfirmBulk(true)}>Assign selected ({selected.length})</Button>
      </div>
      <SearchFilterBar query={paging.q} onQueryChange={(value) => { paging.setQ(value); paging.setPage(1); }} placeholder="Search queue">
        <Select value={status} onValueChange={value => { setStatus(value); paging.setPage(1); }}><SelectTrigger aria-label="Order status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{columns.map((item) => <SelectItem key={item} value={item}>{item.replaceAll("_", " ")}</SelectItem>)}</SelectContent></Select>
        <Select value={assignee} onValueChange={value => { setAssignee(value); paging.setPage(1); }}><SelectTrigger aria-label="Assignee"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All assignees</SelectItem><SelectItem value="unassigned">Unassigned</SelectItem>{staff.map((person) => <SelectItem key={person.id} value={person.id}>{person.name}</SelectItem>)}</SelectContent></Select>
        <Select value={bulkAssignee || "none"} onValueChange={(value) => setBulkAssignee(value === "none" ? "" : value)}><SelectTrigger aria-label="Bulk assignee"><SelectValue placeholder="Bulk assignee" /></SelectTrigger><SelectContent><SelectItem value="none">Choose assignee</SelectItem>{staff.map((person) => <SelectItem key={person.id} value={person.id}>{person.name}</SelectItem>)}</SelectContent></Select>
      </SearchFilterBar>
      {view === "table" ? (
        <DataTable
          loading={loading}
          rows={visibleOrders}
          emptyTitle="No work in this queue"
          columns={[
            { id: "pick", header: "Select", cell: (row) => <input type="checkbox" aria-label={`Select ${row.orderNumber}`} checked={selected.includes(row.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id))} onClick={(event) => event.stopPropagation()} /> },
            { id: "order", header: "Order", sortValue: (row) => row.orderNumber, cell: (row) => row.orderNumber },
            { id: "customer", header: "Customer", cell: (row) => row.user.name },
            { id: "items", header: "Work", cell: (row) => row.items.map((item) => item.title).join(", ") },
            { id: "status", header: "Status", sortValue: (row) => row.status, cell: (row) => <StatusBadge value={row.status} /> },
            { id: "assignee", header: "Assignee", cell: (row) => row.assignee?.name || "Unassigned" },
            { id: "actions", header: "Actions", cell: (row) => <Button size="sm" variant="outline" asChild><Link href={`/ops/orders/${row.id}`}>Open</Link></Button> },
          ]}
        />
      ) : (
        <div className="ops-board">
          {!visibleOrders.length && <p role="status">{loading ? "Loading orders…" : "No work in this queue"}</p>}
          {visibleOrders.length > 0 && boardColumns.map((column) => (
            <section data-status={column} key={column} className="rounded-xl border border-border bg-card p-3" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
              const id = event.dataTransfer.getData("text/plain");
              const order = visibleOrders.find((row) => row.id === id);
              if (order && column === "COMPLETED") setConfirmMove(order);
            }}>
              <h2 className="mb-2 text-sm font-semibold">{column.replaceAll("_", " ")} <span>{visibleOrders.filter(order => order.status === column).length}</span></h2>
              {visibleOrders.filter((order) => order.status === column).map((order) => (
                <Link key={order.id} href={`/ops/orders/${order.id}`} draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", order.id)} className="mb-2 block rounded-lg border border-border p-2 text-sm">
                  <p className="font-medium">{order.orderNumber}</p>
                  <p>{order.user.name}</p>
                  <p className="mt-2 text-muted-foreground">{order.items.map(item => item.title).join(", ")}</p>
                  <p className="mt-3 border-t pt-2 text-xs">{order.assignee?.name || "Unassigned"}</p>
                </Link>
              ))}
            </section>
          ))}
        </div>
      )}
      {(preset === "Pending Review" || preset === "Documents Waiting") ? (
        <div className="space-y-2">
          {documents.filter((document) => preset === "Pending Review" ? ["UPLOADED", "UNDER_REVIEW"].includes(document.status) : ["REQUESTED", "REPLACEMENT_REQUIRED", "REJECTED"].includes(document.status)).map((document) => (
            <div key={document.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
              <span>{document.name} · {document.status}</span>
              <span className="flex gap-2">
                <Button size="sm" onClick={() => api(`/api/v1/documents/${document.id}/review`, { method: "POST", body: JSON.stringify({ status: "APPROVED" }) }).then(() => load()).catch((error: Error) => toast.error(error.message))}>Approve</Button>
                <Button size="sm" variant="outline" onClick={() => api(`/api/v1/documents/${document.id}/review`, { method: "POST", body: JSON.stringify({ status: "REJECTED", remarks: "Please upload a clearer copy" }) }).then(() => load()).catch((error: Error) => toast.error(error.message))}>Reject</Button>
              </span>
            </div>
          ))}
        </div>
      ) : null}
      <Pagination page={paging.page} pageSize={paging.pageSize} total={total} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
      <ConfirmationDialog open={confirmBulk} onOpenChange={setConfirmBulk} title="Assign the selected orders?" description="The chosen staff member will be assigned to the selected orders you can edit." confirmLabel="Assign" onConfirm={() => {
        void (async () => {
          if (!bulkAssignee) throw new Error("Choose an assignee");
          for (const id of selected) await api(`/api/v1/ops/orders/${id}`, { method: "POST", body: JSON.stringify({ assignedEmployeeId: bulkAssignee }) });
          setConfirmBulk(false);
          setSelected([]);
          toast.success("Orders assigned");
          await load();
        })().catch((error: Error) => toast.error(error.message));
      }} />
      <ConfirmationDialog open={Boolean(confirmMove)} onOpenChange={(open) => { if (!open) setConfirmMove(null); }} title="Complete the current stage?" description="This completes the current stage. The order may still have more stages." confirmLabel="Complete stage" onConfirm={() => {
        const order = confirmMove;
        const stage = order?.workflows.flatMap((workflow) => workflow.stages).find((row) => row.status === "IN_PROGRESS");
        if (!order || !stage) { toast.error("No in-progress stage can be completed"); setConfirmMove(null); return; }
        void api(`/api/v1/ops/orders/${order.id}`, { method: "POST", body: JSON.stringify({ completeStageId: stage.id }) }).then(() => { toast.success("Stage updated"); setConfirmMove(null); return load(); }).catch((error: Error) => { toast.error(error.message); setConfirmMove(null); });
      }} />
    </div>
  );
}
