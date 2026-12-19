"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { StatusBadge } from "@/components/app/StatusBadge";
import { ActivityFeed } from "@/components/app/ActivityFeed";
import { QueryThread } from "@/components/app/QueryThread";
import { ConfirmationDialog } from "@/components/app/ConfirmationDialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, inr } from "@/lib/client";
import { can, useSessionUser } from "@/lib/session-client";

type CustomerDetail = {
  id: string;
  name: string;
  email: string;
  mobile?: string | null;
  status: string;
  customerProfile?: { businesses?: { id: string; legalName?: string; tradeName?: string; gstin?: string | null }[] } | null;
  orders: {
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    payablePaise: number;
    items: { id: string; nameSnapshot?: string; costPaise?: number }[];
    payments?: { id: string; status: string; amountPaise: number }[];
  }[];
};

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const user = useSessionUser();
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [canSeeCost, setCanSeeCost] = useState(false);
  const [documents, setDocuments] = useState<{ id: string; name: string; status: string; category: string }[]>([]);
  const [tickets, setTickets] = useState<{ id: string; subject: string; status: string; messages: { id: string; body: string; internal?: boolean }[] }[]>([]);
  const [activity, setActivity] = useState<{ id: string; title: string; meta?: string }[]>([]);
  const [confirm, setConfirm] = useState(false);

  async function load() {
    const data = await api<{ customer: CustomerDetail | null; canSeeCost: boolean }>(`/api/v1/admin/customers?id=${params.id}`);
    setCustomer(data.customer);
    setCanSeeCost(data.canSeeCost);
  }

  useEffect(() => { load().catch((error: Error) => toast.error(error.message)); }, [params.id]);
  useEffect(() => {
    if (!can(user, "documents.view")) return;
    api<{ documents: { id: string; name: string; status: string; category: string; order?: { userId?: string } | null }[] }>("/api/v1/documents")
      .then((data) => setDocuments(data.documents.filter((document) => document.order?.userId === params.id)))
      .catch(() => setDocuments([]));
  }, [user, params.id]);
  useEffect(() => {
    if (!can(user, "queries.view")) return;
    api<{ tickets: { id: string; subject: string; status: string; customerId?: string; customer?: { email: string }; messages: { id: string; body: string; internal?: boolean }[] }[] }>("/api/v1/queries")
      .then((data) => setTickets(data.tickets.filter((ticket) => ticket.customerId === params.id || ticket.customer?.email === customer?.email)))
      .catch(() => setTickets([]));
  }, [user, params.id, customer?.email]);
  useEffect(() => {
    if (!can(user, "audit.view")) return;
    api<{ logs: { id: string; action: string; createdAt: string; actor?: { name: string } | null }[] }>(`/api/v1/admin/audit?entityId=${params.id}&page=1&pageSize=50`)
      .then((data) => setActivity(data.logs.map((log) => ({ id: log.id, title: `${log.actor?.name || "System"} · ${log.action}`, meta: new Date(log.createdAt).toLocaleString() }))))
      .catch(() => setActivity([]));
  }, [user, params.id]);

  if (!customer) return <LoadingSkeleton />;
  const payments = customer.orders.flatMap((order) => (order.payments || []).map((payment) => ({ ...payment, orderNumber: order.orderNumber, id: payment.id })));

  return (
    <div className="space-y-4">
      <PageHeader title={customer.name} description={customer.email} actions={
        can(user, "customers.edit") ? <Button variant="outline" onClick={() => setConfirm(true)}>{customer.status === "ACTIVE" ? "Suspend" : "Reactivate"}</Button> : null
      } />
      <Tabs defaultValue="overview">
        <TabsList className="flex h-auto w-full flex-nowrap justify-start overflow-x-auto">
          {["overview", "businesses", "orders", "documents", "payments", "queries", "activity"].map((tab) => <TabsTrigger key={tab} value={tab} className="capitalize">{tab === "activity" ? "Activity History" : tab}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="overview" className="mt-4 space-y-2 text-sm">
          <p>Status: <StatusBadge value={customer.status} /></p>
          <p>Mobile: {customer.mobile || "Not set"}</p>
          <p>Orders: {customer.orders.length}</p>
        </TabsContent>
        <TabsContent value="businesses" className="mt-4 space-y-2">
          {(customer.customerProfile?.businesses || []).length === 0 ? <p className="text-sm text-muted-foreground">No businesses saved.</p> : null}
          {(customer.customerProfile?.businesses || []).map((business) => (
            <div key={business.id} className="rounded-lg border border-border p-3 text-sm">
              <p className="font-medium">{business.legalName || business.tradeName || "Business"}</p>
              <p className="text-muted-foreground">{business.gstin || "GSTIN not set"}</p>
            </div>
          ))}
        </TabsContent>
        <TabsContent value="orders" className="mt-4 space-y-2">
          {customer.orders.map((order) => (
            <div key={order.id} className="rounded-lg border border-border p-3 text-sm">
              <p className="font-medium">{order.orderNumber}</p>
              <p>{order.status} · {order.paymentStatus} · {inr(order.payablePaise)}</p>
              {canSeeCost ? <p>Item cost: {order.items.map((item) => inr(item.costPaise)).join(", ")}</p> : null}
            </div>
          ))}
        </TabsContent>
        <TabsContent value="documents" className="mt-4 space-y-2">
          {!can(user, "documents.view") ? <p className="text-sm text-muted-foreground">Documents are hidden without document access.</p> : documents.map((document) => (
            <div key={document.id} className="rounded-lg border border-border p-3 text-sm">{document.name} · {document.category} · <StatusBadge value={document.status} /></div>
          ))}
        </TabsContent>
        <TabsContent value="payments" className="mt-4 space-y-2">
          {!can(user, "payments.view") ? <p className="text-sm text-muted-foreground">Payments are hidden without payment access.</p> : payments.map((payment) => (
            <div key={payment.id} className="rounded-lg border border-border p-3 text-sm">{payment.orderNumber} · {payment.status} · {inr(payment.amountPaise)}</div>
          ))}
        </TabsContent>
        <TabsContent value="queries" className="mt-4 space-y-3">
          {!can(user, "queries.view") ? <p className="text-sm text-muted-foreground">Queries are hidden without query access.</p> : tickets.map((ticket) => (
            <div key={ticket.id} className="rounded-lg border border-border p-3">
              <p className="mb-2 text-sm font-medium">{ticket.subject} · {ticket.status}</p>
              <QueryThread messages={ticket.messages} />
            </div>
          ))}
        </TabsContent>
        <TabsContent value="activity" className="mt-4">
          {!can(user, "audit.view") ? <p className="text-sm text-muted-foreground">Activity history is hidden without audit access.</p> : <ActivityFeed items={activity} />}
        </TabsContent>
      </Tabs>
      <ConfirmationDialog open={confirm} onOpenChange={setConfirm} title={customer.status === "ACTIVE" ? "Suspend this customer?" : "Reactivate this customer?"} description="Status changes use the existing customer save API and revoke active sessions when a customer is suspended." confirmLabel="Confirm" onConfirm={() => {
        void api("/api/v1/admin/customers", { method: "POST", body: JSON.stringify({ id: customer.id, status: customer.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" }) })
          .then(() => { setConfirm(false); toast.success("Customer updated"); return load(); })
          .catch((error: Error) => toast.error(error.message));
      }} />
    </div>
  );
}
