"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Timeline } from "@/components/app/Timeline";
import { QueryThread } from "@/components/app/QueryThread";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, inr } from "@/lib/client";
import { can, useSessionUser } from "@/lib/session-client";

type StageRow = { id: string; status: string; internalNote?: string | null; customerMessage?: string | null; checklistStateJson?: unknown; stage: { name: string; checklistJson?: unknown } };
type DocumentRow = { id: string; name: string; status: string; versions?: { assetId: string; versionNumber: number; asset?: { storageState?: string } }[] };
type OpsOrder = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  payablePaise: number;
  governmentDuePaise: number;
  governmentConfirmedPaise: number | null;
  gstReturnType?: string | null;
  gstReturnFrequency?: string | null;
  user: { name: string };
  business?: { legalName: string } | null;
  assignee?: { id: string; name: string } | null;
  documents: DocumentRow[];
  applications?: { id: string; authority?: string | null; acknowledgementNumber?: string | null; authorityStatus?: string | null }[];
  tasks: { id: string; title: string; status: string; assignee?: { name: string } | null }[];
  queries: { id: string; ticketNumber: string; subject: string; status: string; messages: { id: string; body: string; internal: boolean; assetId?: string | null }[] }[];
  payments?: { id: string; status: string; amountPaise: number; purpose?: string }[];
  items: { id: string; title: string; costPaise?: number }[];
  workflows: { id: string; stages: StageRow[] }[];
};

export function OrderWorkspace({ orderId, backHref }: { orderId: string; backHref: string }) {
  const user = useSessionUser();
  const canEdit = can(user, "orders.edit");
  const canAssign = can(user, "orders.assign");
  const canApprove = can(user, "documents.approve");
  const canUploadCertificate = can(user, "applications.edit");
  const [order, setOrder] = useState<OpsOrder | null>(null);
  const [staff, setStaff] = useState<{ id: string; name: string }[]>([]);
  const [assignee, setAssignee] = useState("");

  const load = useCallback(async () => {
    const data = await api<{ order: OpsOrder }>(`/api/v1/ops/orders/${orderId}`);
    setOrder(data.order);
    setAssignee(data.order.assignee?.id || "");
    const queue = await api<{ staff: { id: string; name: string }[] }>("/api/v1/ops/orders");
    setStaff(queue.staff || []);
  }, [orderId]);

  useEffect(() => { load().catch((error: Error) => toast.error(error.message)); }, [load]);
  if (!order) return <LoadingSkeleton />;

  const stages = order.workflows.flatMap((workflow) => workflow.stages);
  const current = stages.find((stage) => stage.status === "IN_PROGRESS" || stage.status === "WAITING_CUSTOMER" || stage.status === "WAITING_INTERNAL");

  async function post(body: Record<string, unknown>, message: string) {
    await api(`/api/v1/ops/orders/${order!.id}`, { method: "POST", body: JSON.stringify(body) });
    toast.success(message);
    await load();
  }

  return (
    <div className="space-y-4">
      <PageHeader title={order.orderNumber} description={`${order.user.name}${order.business?.legalName ? ` · ${order.business.legalName}` : ""}`} actions={<Button variant="outline" asChild><a href={backHref}>Back</a></Button>} />
      <dl className="order-facts grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3">
        <div><dt>Order status</dt><dd><StatusBadge value={order.status} /></dd></div>
        <div><dt>Payment status</dt><dd><StatusBadge value={order.paymentStatus} /></dd></div>
        <div><dt>Order amount</dt><dd className="font-semibold text-primary">{inr(order.payablePaise)}</dd></div>
      </dl>
      {current ? <p className="rounded-lg border-l-4 border-l-[var(--brand-orange)] bg-secondary p-4 text-sm">Current stage: <strong>{current.stage.name}</strong>. Next action: {current.status === "WAITING_CUSTOMER" ? "Wait for the customer" : current.status === "IN_PROGRESS" ? "Complete the current stage" : "Review internal work"}.</p> : null}
      <Tabs defaultValue="Overview">
        <TabsList className="flex h-auto w-full flex-nowrap justify-start overflow-x-auto">
          {["Overview", "Progress Timeline", "Documents", "Application Details", "Tasks", "Queries", "Payments", "Final Deliverables"].map((tab) => <TabsTrigger key={tab} value={tab}>{tab}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="Overview" className="mt-4 space-y-3">
          <h2>{order.items.map((item) => item.title).join(", ")}</h2>
          <p className="text-muted-foreground">Assigned to {order.assignee?.name || "no one yet"}</p>
          {canAssign ? (
            <div className="flex flex-wrap gap-2">
              <Select value={assignee || "none"} onValueChange={setAssignee}>
                <SelectTrigger aria-label="Assignee"><SelectValue placeholder="Assignee" /></SelectTrigger>
                <SelectContent><SelectItem value="none">Unassigned</SelectItem>{staff.map((person) => <SelectItem key={person.id} value={person.id}>{person.name}</SelectItem>)}</SelectContent>
              </Select>
              <Button onClick={() => post({ assignedEmployeeId: assignee === "none" ? null : assignee }, "Order assigned").catch((error: Error) => toast.error(error.message))}>Assign</Button>
            </div>
          ) : null}
        </TabsContent>
        <TabsContent value="Progress Timeline" className="mt-4 space-y-4">
          {!stages.length && <p>No stages assigned yet.</p>}
          <Timeline items={stages.map((stage) => ({ id: stage.id, title: stage.stage.name, status: stage.status, detail: stage.customerMessage || undefined, current: stage.id === current?.id }))} />
          {stages.map((stage) => (
            <div key={stage.id} className="space-y-2 rounded-xl border border-border p-3">
              <p className="font-medium">{stage.stage.name}</p>
              {canEdit && Array.isArray(stage.stage.checklistJson) ? stage.stage.checklistJson.map(String).map((item) => (
                <Button key={item} size="sm" variant="outline" className="mr-2" onClick={() => post({ orderStageId: stage.id, checklistItem: item }, "Checklist updated").catch((error: Error) => toast.error(error.message))}>{Array.isArray(stage.checklistStateJson) && stage.checklistStateJson.map(String).includes(item) ? "Done" : "Mark"} {item}</Button>
              )) : null}
              {canEdit ? <Input defaultValue={stage.customerMessage || ""} placeholder="Customer-visible message" onBlur={(event) => event.target.value && post({ orderStageId: stage.id, customerMessage: event.target.value }, "Stage notes saved").catch((error: Error) => toast.error(error.message))} /> : stage.customerMessage ? <p className="text-sm">{stage.customerMessage}</p> : null}
              {canEdit && stage.internalNote !== undefined ? <Input defaultValue={stage.internalNote || ""} placeholder="Internal note" onBlur={(event) => event.target.value && post({ orderStageId: stage.id, internalNote: event.target.value }, "Internal note saved").catch((error: Error) => toast.error(error.message))} /> : null}
              {canEdit && stage.status === "IN_PROGRESS" ? <Button size="sm" onClick={() => post({ completeStageId: stage.id }, "Stage updated").catch((error: Error) => toast.error(error.message))}>Mark stage complete</Button> : null}
            </div>
          ))}
        </TabsContent>
        <TabsContent value="Documents" className="mt-4 space-y-3">
          {!order.documents.length && <p>No documents requested yet.</p>}
          {order.documents.map((document) => (
            <div key={document.id} className="rounded-xl border border-border p-3 text-sm">
              <p>{document.name} · <StatusBadge value={document.status} /></p>
              {(document.versions || []).map((version) => (
                <Button key={version.versionNumber} variant="link" size="sm" onClick={async () => { const signed = await api<{ url: string }>(`/api/v1/media/${version.assetId}/token`); window.location.href = signed.url; }}>Version {version.versionNumber}</Button>
              ))}
              {canApprove ? (
                <div className="mt-2 flex gap-2">
                  <Button size="sm" onClick={() => api(`/api/v1/documents/${document.id}/review`, { method: "POST", body: JSON.stringify({ status: "APPROVED" }) }).then(() => load()).catch((error: Error) => toast.error(error.message))}>Approve</Button>
                  <Button size="sm" variant="outline" onClick={() => api(`/api/v1/documents/${document.id}/review`, { method: "POST", body: JSON.stringify({ status: "REJECTED", remarks: "Please upload a clearer copy" }) }).then(() => load()).catch((error: Error) => toast.error(error.message))}>Reject</Button>
                </div>
              ) : null}
            </div>
          ))}
        </TabsContent>
        <TabsContent value="Application Details" className="mt-4">
          {canEdit ? <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void post({
              gstReturnType: form.get("gstReturnType") || null,
              gstReturnFrequency: form.get("gstReturnFrequency") || null,
              governmentConfirmedPaise: form.get("governmentFee") ? Math.round(Number(form.get("governmentFee")) * 100) : null,
              application: {
                authority: form.get("authority"),
                portalName: form.get("portalName"),
                acknowledgementNumber: form.get("acknowledgementNumber"),
                applicationReference: form.get("applicationReference"),
                arnOrSrn: form.get("arnOrSrn"),
                submittedAt: form.get("submittedAt"),
                authorityStatus: form.get("authorityStatus"),
                governmentQuery: form.get("governmentQuery"),
                finalRegistrationNumber: form.get("finalRegistrationNumber"),
                customerVisible: true,
              },
            }, "Application details saved").catch((error: Error) => toast.error(error.message));
          }}>
            <label className="grid gap-1.5 text-sm font-medium">GST return type<Input name="gstReturnType" defaultValue={order.gstReturnType || ""} placeholder="GST return type" /></label>
            <label className="grid gap-1.5 text-sm font-medium">Filing frequency<Input name="gstReturnFrequency" defaultValue={order.gstReturnFrequency || ""} placeholder="Filing frequency" /></label>
            <label className="grid gap-1.5 text-sm font-medium">Confirmed government fee<Input name="governmentFee" defaultValue={order.governmentConfirmedPaise != null ? order.governmentConfirmedPaise / 100 : order.governmentDuePaise / 100} placeholder="Confirmed government fee" /></label>
            <label className="grid gap-1.5 text-sm font-medium">Authority<Input name="authority" placeholder="Authority" /></label>
            <label className="grid gap-1.5 text-sm font-medium">Portal name<Input name="portalName" placeholder="Portal name" /></label>
            <label className="grid gap-1.5 text-sm font-medium">Acknowledgement number<Input name="acknowledgementNumber" placeholder="Acknowledgement number" /></label>
            <label className="grid gap-1.5 text-sm font-medium">Application reference<Input name="applicationReference" placeholder="Application reference" /></label>
            <label className="grid gap-1.5 text-sm font-medium">ARN or SRN<Input name="arnOrSrn" placeholder="ARN or SRN" /></label>
            <label className="grid gap-1.5 text-sm font-medium">Submission date<Input name="submittedAt" type="date" /></label>
            <label className="grid gap-1.5 text-sm font-medium">Authority status<Input name="authorityStatus" placeholder="Authority status" /></label>
            <label className="grid gap-1.5 text-sm font-medium">Government query<Input name="governmentQuery" placeholder="Government query" /></label>
            <label className="grid gap-1.5 text-sm font-medium">Final registration number<Input name="finalRegistrationNumber" placeholder="Final registration number" /></label>
            <Button className="md:col-span-2">Save application details</Button>
          </form> : <p className="text-sm text-muted-foreground">Application details can be updated by staff with order edit access.</p>}
          {(order.applications || []).map((application) => <p key={application.id} className="mt-2 text-sm">{application.authority || "Authority pending"} · {application.acknowledgementNumber || "No acknowledgement"} · {application.authorityStatus || ""}</p>)}
        </TabsContent>
        <TabsContent value="Tasks" className="mt-4 space-y-3">
          {canEdit ? (
            <form className="flex flex-wrap gap-2" onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void post({ task: { title: form.get("title"), assigneeId: form.get("assigneeId") || undefined } }, "Task created").catch((error: Error) => toast.error(error.message));
            }}>
              <Input name="title" required placeholder="Task title" />
              <select name="assigneeId" className="h-8 rounded-lg border border-border bg-background px-2 text-sm" defaultValue="">
                <option value="">Assign task to</option>
                {staff.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
              <Button>Add task</Button>
            </form>
          ) : null}
          {order.tasks.map((task) => <p key={task.id} className="text-sm">{task.title} · {task.status} · {task.assignee?.name || "Unassigned"}</p>)}
        </TabsContent>
        <TabsContent value="Queries" className="mt-4 space-y-3">
          {!order.queries.length && <p>No queries for this order.</p>}
          {order.queries.map((query) => (
            <form key={query.id} className="space-y-2 rounded-xl border border-border p-3" onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void post({ queryReply: { ticketId: query.id, message: String(form.get("message") || ""), internal: form.get("internal") === "on" } }, "Query updated").catch((error: Error) => toast.error(error.message));
            }}>
              <p className="font-medium">{query.ticketNumber} · {query.subject}</p>
              <QueryThread messages={query.messages.map((message) => ({ id: message.id, body: message.body, internal: message.internal }))} />
              {canEdit ? (
                <>
                  <Textarea name="message" required placeholder="Reply to customer" />
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="internal" /> Internal note</label>
                  <Button size="sm">Send reply</Button>
                </>
              ) : null}
            </form>
          ))}
        </TabsContent>
        <TabsContent value="Payments" className="mt-4 space-y-2">
          {!order.payments?.length && <p>No payments recorded.</p>}
          {(order.payments || []).map((payment) => <p key={payment.id} className="text-sm">{payment.purpose || "Payment"} · {payment.status} · {inr(payment.amountPaise)}</p>)}
        </TabsContent>
        <TabsContent value="Final Deliverables" className="mt-4 space-y-3">
          {canEdit ? <form className="space-y-2" onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            form.set("kind", "acknowledgement");
            const csrf = document.cookie.split("; ").find((row) => row.startsWith("ag_csrf="))?.split("=")[1] || "";
            const response = await fetch(`/api/v1/ops/orders/${order.id}`, { method: "POST", body: form, credentials: "include", headers: { "x-csrf-token": decodeURIComponent(csrf) } });
            const data = await response.json();
            if (!response.ok) toast.error(data.error || "Upload failed");
            else { toast.success("Acknowledgement file uploaded"); await load(); }
          }}>
            <label className="grid gap-2">Acknowledgement<Input type="file" name="file" required /></label>
            <Button>Upload acknowledgement</Button>
          </form> : null}
          {canUploadCertificate ? <form className="space-y-2" onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            form.set("orderId", order.id);
            const csrf = document.cookie.split("; ").find((row) => row.startsWith("ag_csrf="))?.split("=")[1] || "";
            const response = await fetch("/api/v1/ops/certificates", { method: "POST", body: form, credentials: "include", headers: { "x-csrf-token": decodeURIComponent(csrf) } });
            const data = await response.json();
            if (!response.ok) toast.error(data.error || "Certificate upload failed");
            else { toast.success("Certificate uploaded"); await load(); }
          }}>
            <label className="grid gap-2">Certificate<Input type="file" name="file" required /></label>
            <Button>Upload certificate</Button>
          </form> : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
