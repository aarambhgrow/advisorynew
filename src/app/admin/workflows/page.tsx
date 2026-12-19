"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { WorkflowBuilder, type WorkflowStage } from "@/components/admin/WorkflowBuilder";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/client";

type Template = { id: string; name: string; versions: { id: string; versionNumber: number; isPublished: boolean; stages: WorkflowStage[] }[] };
type OrderWorkflow = { id: string; order: { orderNumber: string }; version: { versionNumber: number; template: { name: string; id: string } } };

export default function WorkflowsPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [forms, setForms] = useState<{ id: string; name: string }[]>([]);
  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([]);
  const [staff, setStaff] = useState<{ id: string; name: string }[]>([]);
  const [orderWorkflows, setOrderWorkflows] = useState<OrderWorkflow[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  async function load() {
    const data = await api<{ templates: Template[]; forms: { id: string; name: string }[]; departments: { id: string; name: string }[]; staff: { id: string; name: string }[]; orderWorkflows: OrderWorkflow[] }>("/api/v1/admin/workflows");
    setTemplates(data.templates);
    setForms(data.forms);
    setDepartments(data.departments || []);
    setStaff(data.staff || []);
    setOrderWorkflows(data.orderWorkflows);
    setSelected((current) => current || data.templates[0]?.id || "");
    setLoading(false);
  }
  useEffect(() => { load().catch((error: Error) => { toast.error(error.message); setLoading(false); }); }, []);
  if (loading) return <LoadingSkeleton />;
  const template = templates.find((row) => row.id === selected);

  return (
    <div className="space-y-4">
      <PageHeader title="Workflows" description="Edit stages in sequence and preview the customer timeline." actions={<Button onClick={() => setCreating(true)}>New workflow</Button>} />
      <Select value={creating ? "new" : selected} onValueChange={(value) => { if (value === "new") setCreating(true); else { setCreating(false); setSelected(value); } }}>
        <SelectTrigger aria-label="Workflow template" className="w-full max-w-md"><SelectValue placeholder="Choose a workflow" /></SelectTrigger>
        <SelectContent>
          {templates.map((row) => <SelectItem key={row.id} value={row.id}>{row.name}</SelectItem>)}
          <SelectItem value="new">New workflow</SelectItem>
        </SelectContent>
      </Select>
      {creating ? (
        <WorkflowBuilder name="New workflow" stages={[]} forms={forms} departments={departments} staff={staff} onSaved={() => { setCreating(false); void load(); }} />
      ) : template ? (
        <WorkflowBuilder key={template.id} templateId={template.id} name={template.name} stages={template.versions[0]?.stages || []} forms={forms} departments={departments} staff={staff} onSaved={() => { void load(); }} />
      ) : null}
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Migrate live orders</h2>
        <div className="mt-3 space-y-3">
          {orderWorkflows.map((row) => (
            <form key={row.id} className="flex flex-wrap items-center gap-2" onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void api("/api/v1/admin/workflows", { method: "POST", body: JSON.stringify({ action: "migrate", orderWorkflowId: row.id, versionId: form.get("versionId") }) }).then(() => { toast.success("Order workflow migrated"); return load(); }).catch((error: Error) => toast.error(error.message));
            }}>
              <p className="w-full text-sm">{row.order.orderNumber} · {row.version.template.name} v{row.version.versionNumber}</p>
              <select name="versionId" className="h-8 rounded-lg border border-border px-2 text-sm">
                {(templates.find((item) => item.id === row.version.template.id)?.versions || []).filter((version) => version.isPublished).map((version) => <option key={version.id} value={version.id}>Version {version.versionNumber}</option>)}
              </select>
              <Button size="sm">Migrate</Button>
            </form>
          ))}
        </div>
      </section>
    </div>
  );
}
