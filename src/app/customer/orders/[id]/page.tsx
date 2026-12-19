"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/app/PageHeader";
import { QueryThread } from "@/components/app/QueryThread";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Timeline } from "@/components/app/Timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, inr } from "@/lib/client";

const tabs = ["Overview", "Progress", "Documents", "Information Forms", "Application Details", "Queries & Messages", "Payments & Invoices", "Final Deliverables"];
const selectClass = "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm";

type Field = { id: string; fieldKey: string; label: string; required: boolean; fieldType: string; optionsJson?: unknown; conditionJson?: { fieldKey?: string; equals?: string; notEquals?: string } | null };
type Submission = { id: string; status: string; form: { fields: Field[] }; responses: { fieldId: string; valueJson: unknown }[] };
type StageRow = {
  id: string;
  status: string;
  customerMessage?: string | null;
  customerNote?: string | null;
  stage: { name: string; customerVisible: boolean; queryEnabled: boolean; customerApprovalRequired: boolean };
  submissions: Submission[];
};
type OrderDetail = {
  id: string;
  orderNumber: string;
  status: string;
  payablePaise: number;
  governmentDuePaise: number;
  governmentConfirmedPaise: number | null;
  gstReturnType?: string | null;
  gstReturnFrequency?: string | null;
  items: { title: string }[];
  documents: { id: string; name: string; status: string; category: string; expiresAt?: string | null; versions?: { assetId: string; versionNumber: number }[] }[];
  applications: { id: string; acknowledgementNumber: string | null; applicationReference: string | null; arnOrSrn: string | null; certificateAssetId: string | null; acknowledgementAssetId: string | null }[];
  queries: { id: string; ticketNumber: string; subject: string; status: string; messages?: { id: string; body: string; assetId?: string | null; author?: { name: string } }[] }[];
  payments: { id: string; status: string; amountPaise: number; purpose?: string }[];
  invoices: { id: string; kind: string; invoiceNumber: string }[];
  workflows: { stages: StageRow[] }[];
};

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const [tab, setTab] = useState("Overview");
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState("");
  const [library, setLibrary] = useState<{ id: string; originalName: string }[]>([]);
  const [vault, setVault] = useState<{ id: string; name: string; category: string; status: string; expiresAt?: string | null }[]>([]);

  const load = useCallback(async () => {
    const data = await api<{ order: OrderDetail }>(`/api/v1/customer/orders/${params.id}`);
    setOrder(data.order);
    const files = await api<{ assets: { id: string; originalName: string }[] }>("/api/v1/media/library");
    setLibrary(files.assets);
    const documents = await api<{ documents: { id: string; name: string; category: string; status: string; expiresAt?: string | null }[] }>("/api/v1/documents");
    setVault(documents.documents);
  }, [params.id]);

  useEffect(() => { load().catch((err: Error) => setError(err.message)); }, [load]);

  if (!order) return <p>{error || "Loading order..."}</p>;
  const stages = order.workflows.flatMap((workflow) => workflow.stages).filter(stage => stage.stage.customerVisible);
  const current = stages.find((stage) => stage.status === "IN_PROGRESS" || stage.status === "WAITING_CUSTOMER");
  const completed = stages.filter(row => row.status === "COMPLETED").length;
  const due = order.governmentConfirmedPaise ?? 0;
  const govPaid = order.payments.some((payment) => payment.purpose === "GOVERNMENT_FEE" && payment.status === "CAPTURED");

  return (
    <div>
      <PageHeader title={order.orderNumber} description={`Current stage: ${current?.stage.name || order.status}`} />
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
      {order.gstReturnType ? <p className="mt-2 text-sm">GST return: {order.gstReturnType} · {order.gstReturnFrequency || "frequency not set"}</p> : null}
      <section className="order-snapshot">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-sm text-muted-foreground">Order total</p><strong className="text-2xl text-primary">{inr(order.payablePaise)}</strong></div>
          <StatusBadge value={order.status}/>
        </div>
        {stages.length>0 && <div>
          <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm"><strong>Progress</strong><span>{completed} of {stages.length} stages completed</span></div>
          <progress className="w-full accent-primary" aria-label="Completed stages" value={completed} max={stages.length}/>
        </div>}
      </section>
      <div className="mt-5">
        <div className="flex flex-wrap gap-2 rounded-xl border bg-white p-2" role="tablist" aria-label="Order sections">
          {tabs.map((item) => (
            <Button key={item} size="sm" variant={tab === item ? "default" : "outline"} role="tab" aria-selected={tab === item} onClick={() => setTab(item)}>{item}</Button>
          ))}
        </div>
      </div>

      {tab === "Overview" ? (
        <div className="mt-6 rounded-xl border border-border bg-card p-5">
          <h2>{order.items.map((item) => item.title).join(", ")}</h2>
          <dl className="customer-facts">
            <div><dt>Items</dt><dd>{order.items.length}</dd></div>
            <div><dt>Workflows</dt><dd>{order.workflows.length}</dd></div>
            <div><dt>Next stage</dt><dd>{stages.find(stage => stage.status === "PENDING")?.stage.name || "No pending stages"}</dd></div>
          </dl>
          <p className="my-4">Complete any forms or documents requested for this order.</p>
          <div className="flex flex-wrap gap-3"><Button onClick={() => setTab("Progress")}>Track progress</Button>
          <Button variant="outline" onClick={()=>setTab("Documents")}>View documents</Button></div>
        </div>
      ) : null}

      {tab === "Progress" ? (
        <div className="mt-6 space-y-6">
          {!order.workflows.length && <p className="rounded-xl border bg-white p-6">Progress will appear here when work starts.</p>}
          {order.workflows.map((workflow, index) => (
            <section key={index} className="rounded-xl border border-border bg-card p-4">
              <h2 className="font-semibold">Workflow {index + 1}</h2>
              <div className="mt-3">
                <Timeline items={workflow.stages.filter((stage) => stage.stage.customerVisible).map((stage) => ({
                  id: stage.id,
                  title: stage.stage.name,
                  status: stage.status,
                  detail: stage.customerMessage || undefined,
                  current: stage.status === "IN_PROGRESS" || stage.status === "WAITING_CUSTOMER",
                }))} />
              </div>
              {workflow.stages.filter((stage) => stage.stage.customerVisible).map((stage) => (
                <div key={stage.id} className="mt-3 flex flex-wrap gap-2">
                  {stage.stage.customerApprovalRequired && !stage.customerNote ? (
                    <Button size="sm" onClick={async () => {
                      await api(`/api/v1/customer/orders/${order.id}`, { method: "POST", body: JSON.stringify({ approveStageId: stage.id, customerNote: "Customer approved this stage" }) });
                      await load();
                    }}>Approve stage</Button>
                  ) : null}
                  {stage.stage.queryEnabled ? (
                    <Button size="sm" variant="outline" onClick={async () => {
                      await api("/api/v1/queries", { method: "POST", body: JSON.stringify({ orderId: order.id, orderStageId: stage.id, subject: `Query about ${stage.stage.name}`, category: "STAGE", description: `I need help with ${stage.stage.name} on order ${order.orderNumber}.` }) });
                      await load();
                    }}>Raise a Query</Button>
                  ) : null}
                </div>
              ))}
            </section>
          ))}
        </div>
      ) : null}

      {tab === "Documents" ? (
        <div className="mt-6 space-y-4">
          {order.documents.map((document) => (
            <form key={document.id} className="rounded-xl border border-border bg-card p-4" onSubmit={async (event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              form.set("documentId", document.id);
              await fetch("/api/v1/documents", { method: "POST", body: form, credentials: "include", headers: { "x-csrf-token": decodeURIComponent(documentCookie("ag_csrf")) } });
              await load();
            }}>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{document.name}</p>
                <StatusBadge value={document.status} />
              </div>
              {(document.versions || []).map((version) => (
                <Button key={version.versionNumber} type="button" variant="link" onClick={async () => {
                  const signed = await api<{ url: string }>(`/api/v1/media/${version.assetId}/token`);
                  window.location.href = signed.url;
                }}>Version {version.versionNumber}</Button>
              ))}
              <Input type="file" name="file" className="mt-2" />
              <select name="reuseDocumentId" className={`${selectClass} mt-2`} defaultValue="">
                <option value="">Reuse an approved vault document</option>
                {vault.filter((row) => row.status === "APPROVED" && row.category === document.category && (!row.expiresAt || new Date(row.expiresAt) > new Date())).map((row) => (
                  <option key={row.id} value={row.id}>{row.name}</option>
                ))}
              </select>
              <Button className="mt-2" size="sm">Upload</Button>
            </form>
          ))}
        </div>
      ) : null}

      {tab === "Information Forms" ? (
        <div className="mt-6 space-y-4">
          {stages.flatMap((stage) => stage.submissions).map((submission) => (
            <CustomerForm key={submission.id} submission={submission} onSaved={load} onError={setError} />
          ))}
        </div>
      ) : null}

      {tab === "Application Details" ? (
        <div className="mt-6 space-y-3">
          {order.applications.map((application) => (
            <div key={application.id} className="rounded-xl border border-border bg-card p-4">
              <p>Acknowledgement: {application.acknowledgementNumber || "Not available yet"}</p>
              <p>Reference: {application.applicationReference || application.arnOrSrn || "-"}</p>
              {application.acknowledgementAssetId ? (
                <Button variant="link" onClick={async () => {
                  const signed = await api<{ url: string }>(`/api/v1/media/${application.acknowledgementAssetId}/token`);
                  window.location.href = signed.url;
                }}>Download acknowledgement</Button>
              ) : null}
              {application.certificateAssetId ? (
                <Button variant="link" onClick={async () => {
                  const signed = await api<{ url: string }>(`/api/v1/media/${application.certificateAssetId}/token`);
                  window.location.href = signed.url;
                }}>Download certificate</Button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {tab === "Queries & Messages" ? (
        <div className="mt-6 space-y-3">{order.queries.map((query) => (
          <div key={query.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">{query.ticketNumber} · {query.subject}</p>
              <StatusBadge value={query.status} />
            </div>
            <div className="mt-3">
              <QueryThread messages={(query.messages || []).map((message) => ({ id: message.id, body: message.body, author: message.author?.name }))} />
            </div>
            {(query.messages || []).filter((message) => message.assetId).map((message) => (
              <Button key={message.id} type="button" variant="link" onClick={async () => {
                const signed = await api<{ url: string }>(`/api/v1/media/${message.assetId}/token`);
                window.location.href = signed.url;
              }}>Download attachment</Button>
            ))}
            <form className="mt-3 space-y-2" onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const file = form.get("file");
              let assetId = "";
              if (file instanceof File && file.size) {
                const upload = new FormData();
                upload.set("file", file);
                const response = await fetch("/api/v1/documents", { method: "POST", body: upload, credentials: "include", headers: { "x-csrf-token": decodeURIComponent(documentCookie("ag_csrf")) } });
                const data = await response.json();
                assetId = data.document?.versions?.[0]?.assetId || "";
              }
              await api(`/api/v1/queries/${query.id}`, { method: "POST", body: JSON.stringify({ message: form.get("message"), assetId: assetId || undefined }) });
              await load();
            }}>
              <Textarea name="message" required placeholder="Reply" />
              <Input type="file" name="file" />
              <Button size="sm">Send reply</Button>
            </form>
          </div>
        ))}</div>
      ) : null}

      {tab === "Payments & Invoices" ? (
        <div className="mt-6 space-y-3">
          {order.payments.map((payment) => <p key={payment.id}>{payment.purpose || "CHECKOUT"} · {payment.status} · {inr(payment.amountPaise)}</p>)}
          {due > 0 && !govPaid ? (
            <Button variant="secondary" onClick={async () => {
              const started = await api<{
                localTestPayments: boolean;
                razorpayOrderId: string | null;
                keyId: string | null;
                amountPaise: number;
                razorpayMethods?: string[];
              }>(
                "/api/v1/payments/government-fee",
                { method: "POST", body: JSON.stringify({ orderId: order.id }) },
              );
              if (started.razorpayOrderId && started.keyId) {
                await loadRazorpay();
                const razorpay = new window.Razorpay!({
                  key: started.keyId,
                  amount: started.amountPaise,
                  currency: "INR",
                  name: "AarambhGrow Advisory",
                  order_id: started.razorpayOrderId,
                  method: razorpayMethodConfig(started.razorpayMethods),
                  handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
                    try {
              await api("/api/v1/payments/confirm", {
                      method: "POST",
                      body: JSON.stringify({
                        orderId: order.id,
                        purpose: "GOVERNMENT_FEE",
                        razorpayOrderId: response.razorpay_order_id,
                        razorpayPaymentId: response.razorpay_payment_id,
                        razorpaySignature: response.razorpay_signature,
                      }),
                    });
            } catch {
              setError("Payment verification is pending. Check your orders before paying again.");
              return;
            }
                    await load();
                  },
                });
                razorpay.open();
                return;
              }
              if (started.localTestPayments) {
                await api("/api/v1/payments/confirm", { method: "POST", body: JSON.stringify({ orderId: order.id, localTest: true, purpose: "GOVERNMENT_FEE" }) });
                await load();
              }
            }}>Pay government fee {inr(due)}</Button>
          ) : null}
          {order.invoices.map((invoice) => <a key={invoice.id} className="block text-sm text-primary underline-offset-4 hover:underline" href={`/api/v1/invoices/${invoice.id}`}>{invoice.kind} {invoice.invoiceNumber}</a>)}
        </div>
      ) : null}

      {tab === "Final Deliverables" ? (
        <div className="mt-6">{order.applications.filter((application) => application.certificateAssetId).map((application) => (
          <Button key={application.id} variant="secondary" onClick={async () => {
            const signed = await api<{ url: string }>(`/api/v1/media/${application.certificateAssetId}/token`);
            window.location.href = signed.url;
          }}>Download certificate</Button>
        ))}</div>
      ) : null}
      {library.length ? <p className="sr-only">{library.length} files</p> : null}
    </div>
  );
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpay() {
  return new Promise<void>((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Razorpay checkout could not load"));
    document.body.appendChild(script);
  });
}

function razorpayMethodConfig(methods?: string[]) {
  const enabled = new Set((methods || ["card", "upi", "netbanking", "wallet"]).map((item) => item.toLowerCase()));
  return {
    card: enabled.has("card"),
    upi: enabled.has("upi"),
    netbanking: enabled.has("netbanking"),
    wallet: enabled.has("wallet"),
  };
}

function documentCookie(name: string) {
  return document.cookie.split("; ").find((row) => row.startsWith(`${name}=`))?.split("=")[1] || "";
}

function CustomerForm({ submission, onSaved, onError }: { submission: Submission; onSaved: () => Promise<void>; onError: (value: string) => void }) {
  const initial = useMemo(() => {
    const values: Record<string, string> = {};
    for (const field of submission.form.fields) {
      const response = submission.responses.find((row) => row.fieldId === field.id);
      values[field.fieldKey] = response?.valueJson == null ? "" : String(response.valueJson);
    }
    return values;
  }, [submission]);
  const [values, setValues] = useState(initial);
  useEffect(() => { setValues(initial); }, [initial]);

  function visible(field: Field) {
    const condition = field.conditionJson;
    if (!condition?.fieldKey) return true;
    const current = values[condition.fieldKey] || "";
    if (condition.equals !== undefined) return current === condition.equals;
    if (condition.notEquals !== undefined) return current !== condition.notEquals;
    return true;
  }

  async function save(status: "DRAFT" | "SUBMITTED", formEl: HTMLFormElement) {
    const form = new FormData(formEl);
    const next: Record<string, string> = { ...values };
    submission.form.fields.forEach((field) => {
      if (field.fieldType === "FILE") return;
      next[field.fieldKey] = String(form.get(field.fieldKey) || values[field.fieldKey] || "");
    });
    const chosenFile = (field: Field) => {
      const file = form.get(`file:${field.fieldKey}`);
      return file instanceof File && file.size > 0;
    };
    const missing = submission.form.fields.filter((field) => {
      if (!field.required || !visible(field)) return false;
      if (field.fieldType === "FILE") return !next[field.fieldKey] && !chosenFile(field);
      return !next[field.fieldKey];
    });
    if (status === "SUBMITTED" && missing.length) {
      onError(`Missing: ${missing.map((field) => field.label).join(", ")}`);
      return;
    }
    const hasFile = submission.form.fields.some((field) => field.fieldType === "FILE" && chosenFile(field));
    if (hasFile) {
      const payload = new FormData();
      payload.set("status", status);
      payload.set("values", JSON.stringify(next));
      submission.form.fields.forEach((field) => {
        const file = form.get(`file:${field.fieldKey}`);
        if (file instanceof File && file.size) payload.set(`file:${field.fieldKey}`, file);
      });
      const response = await fetch(`/api/v1/forms/submissions/${submission.id}`, {
        method: "POST",
        body: payload,
        credentials: "include",
        headers: { "x-csrf-token": decodeURIComponent(documentCookie("ag_csrf")) },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save form");
    } else {
      await api(`/api/v1/forms/submissions/${submission.id}`, { method: "POST", body: JSON.stringify({ status, values: next }) });
    }
    onError("");
    await onSaved();
  }

  return (
    <form className="space-y-3 rounded-xl border border-border bg-card p-4" onSubmit={async (event) => {
      event.preventDefault();
      try {
        await save("SUBMITTED", event.currentTarget);
      } catch (error) {
        onError(error instanceof Error ? error.message : "Submit failed");
      }
    }}>
      {submission.form.fields.filter(visible).map((field) => (
        <FormFieldInput key={field.id} field={field} value={values[field.fieldKey] || ""} onChange={(value) => setValues((current) => ({ ...current, [field.fieldKey]: value }))} />
      ))}
      <Button type="button" size="sm" variant="outline" onClick={async (event) => {
        const formEl = event.currentTarget.form;
        if (!formEl) return;
        await save("DRAFT", formEl);
      }}>Save draft</Button>
      <Button size="sm">Submit information</Button>
    </form>
  );
}

function FormFieldInput({ field, value, onChange }: { field: Field; value: string; onChange: (value: string) => void }) {
  const options = Array.isArray(field.optionsJson) ? field.optionsJson.map(String) : [];
  if (field.fieldType === "FILE") {
    return <label className="block text-sm">{field.label}<Input type="file" name={`file:${field.fieldKey}`} className="mt-1" />{value ? <span className="block text-xs">Saved file {value}</span> : null}</label>;
  }
  if (field.fieldType === "LONG_TEXT" || field.fieldType === "ADDRESS" || field.fieldType === "REPEATABLE") {
    return <label className="block text-sm">{field.label}<Textarea name={field.fieldKey} value={value} onChange={(event) => onChange(event.target.value)} className="mt-1" /></label>;
  }
  if (field.fieldType === "DROPDOWN" || field.fieldType === "MULTI_SELECT") {
    return (
      <label className="block text-sm">{field.label}
        <select name={field.fieldKey} value={value} onChange={(event) => onChange(event.target.value)} multiple={field.fieldType === "MULTI_SELECT"} className={`${selectClass} mt-1`}>
          <option value="">Select</option>
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
    );
  }
  if (field.fieldType === "RADIO") {
    return (
      <fieldset className="space-y-1 text-sm">
        <legend>{field.label}</legend>
        {options.map((option) => <label key={option} className="flex items-center gap-2"><input type="radio" name={field.fieldKey} value={option} checked={value === option} onChange={() => onChange(option)} />{option}</label>)}
      </fieldset>
    );
  }
  if (field.fieldType === "CHECKBOX") {
    return <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={field.fieldKey} checked={value === "yes"} onChange={(event) => onChange(event.target.checked ? "yes" : "")} />{field.label}</label>;
  }
  const inputType = field.fieldType === "NUMBER" ? "number" : field.fieldType === "EMAIL" ? "email" : field.fieldType === "DATE" ? "date" : field.fieldType === "MOBILE" ? "tel" : "text";
  return <label className="block text-sm">{field.label}<Input name={field.fieldKey} type={inputType} value={value} onChange={(event) => onChange(event.target.value)} className="mt-1" /></label>;
}
