"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SideDrawer } from "@/components/app/SideDrawer";
import { Timeline } from "@/components/app/Timeline";
import { ConfirmationDialog } from "@/components/app/ConfirmationDialog";
import { api } from "@/lib/client";

export type WorkflowStage = {
  id?: string;
  name: string;
  description: string;
  stageType: string;
  customerVisible: boolean;
  queryEnabled: boolean;
  customerApprovalRequired: boolean;
  acknowledgementRequired: boolean;
  documentRequired: boolean;
  notifyCustomer: boolean;
  expectedHours: number | null;
  formId: string | null;
  departmentId?: string | null;
  assigneeUserId?: string | null;
  completionRulesJson?: { requireForm?: boolean; requireDeliverable?: boolean; requireChecklist?: boolean };
  checklistJson?: unknown;
  dependencies?: { dependsOnStageId: string }[];
  documentRequirements?: { name: string; category: string; required: boolean }[];
};

const defaultStages: WorkflowStage[] = [
  "Order Confirmed",
  "Information Collection",
  "Document Review",
  "Application Preparation",
  "Application Submission",
  "Acknowledgement",
  "Certificate Delivery",
].map((name) => ({
  name,
  description: name,
  stageType: "TASK",
  customerVisible: true,
  queryEnabled: true,
  customerApprovalRequired: false,
  acknowledgementRequired: false,
  documentRequired: name === "Document Review",
  notifyCustomer: true,
  expectedHours: null,
  formId: null,
  completionRulesJson: {},
  checklistJson: [],
  documentRequirements: [],
}));

function payload(stages: WorkflowStage[]) {
  return stages.map((stage, index) => ({
    name: stage.name,
    description: stage.description,
    stageType: stage.stageType || "TASK",
    customerVisible: stage.customerVisible,
    queryEnabled: stage.queryEnabled,
    customerApprovalRequired: stage.customerApprovalRequired,
    acknowledgementRequired: stage.acknowledgementRequired,
    documentRequired: stage.documentRequired,
    notifyCustomer: stage.notifyCustomer,
    expectedHours: stage.expectedHours,
    formId: stage.formId,
    departmentId: stage.departmentId || null,
    assigneeUserId: stage.assigneeUserId || null,
    completionRulesJson: stage.completionRulesJson || {},
    checklistJson: Array.isArray(stage.checklistJson) ? stage.checklistJson.map(String) : [],
    dependsOnSequences: (stage.dependencies || []).map((dep) => stages.findIndex((row) => row.id === dep.dependsOnStageId) + 1).filter((value) => value > 0 && value !== index + 1),
    documentRequirements: stage.documentRequirements || [],
  }));
}

export function WorkflowBuilder({
  templateId,
  name,
  stages: initial,
  forms,
  departments,
  staff,
  onSaved,
}: {
  templateId?: string;
  name: string;
  stages: WorkflowStage[];
  forms: { id: string; name: string }[];
  departments: { id: string; name: string }[];
  staff: { id: string; name: string }[];
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(name);
  const [stages, setStages] = useState(initial.length ? initial : defaultStages);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  useEffect(() => { setTitle(name); setStages(initial.length ? initial : defaultStages); }, [name, initial]);
  const stage = openIndex == null ? null : stages[openIndex];

  function patch(index: number, next: Partial<WorkflowStage>) {
    setStages((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...next } : row));
  }

  async function save(action: "save" | "publish") {
    await api("/api/v1/admin/workflows", { method: "POST", body: JSON.stringify({ action, id: templateId, name: title, stages: payload(stages) }) });
    toast.success(action === "publish" ? "Workflow published" : "Workflow saved");
    onSaved();
  }

  return (
    <div className="space-y-4">
      <Input value={title} onChange={(event) => setTitle(event.target.value)} aria-label="Workflow name" />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setStages((current) => [...current, { ...defaultStages[0], name: "New stage", description: "New stage" }])}>Add stage</Button>
        <Button variant="outline" onClick={() => save("save").catch((error: Error) => toast.error(error.message))}>Save draft</Button>
        <Button onClick={() => save("publish").catch((error: Error) => toast.error(error.message))}>Publish</Button>
        {templateId ? <Button variant="outline" onClick={() => api("/api/v1/admin/workflows", { method: "POST", body: JSON.stringify({ action: "duplicate", id: templateId }) }).then(() => { toast.success("Workflow duplicated"); onSaved(); }).catch((error: Error) => toast.error(error.message))}>Duplicate</Button> : null}
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {stages.map((row, index) => (
          <button key={row.id || `${row.name}-${index}`} type="button" className="rounded-xl border border-border bg-card p-3 text-left" onClick={() => setOpenIndex(index)}>
            <p className="text-xs text-muted-foreground">Stage {index + 1}</p>
            <p className="font-medium">{row.name}</p>
            <p className="text-xs text-muted-foreground">{row.customerVisible ? "Customer visible" : "Hidden from customer timeline"}</p>
          </button>
        ))}
      </div>
      <div>
        <h3 className="mb-2 text-sm font-medium">Customer timeline preview</h3>
        <Timeline items={stages.filter((row) => row.customerVisible).map((row, index) => ({ id: row.id || `${row.name}-${index}`, title: row.name, detail: row.description }))} />
      </div>
      <SideDrawer open={openIndex != null} onOpenChange={(open) => { if (!open) setOpenIndex(null); }} title={stage?.name || "Stage"}>
        {stage && openIndex != null ? (
          <Tabs defaultValue="info">
            <TabsList className="flex h-auto w-full flex-nowrap justify-start overflow-x-auto">
              {["info", "requirements", "documents", "tasks", "assignment", "notifications", "completion"].map((tab) => <TabsTrigger key={tab} value={tab} className="capitalize">{tab}</TabsTrigger>)}
            </TabsList>
            <TabsContent value="info" className="mt-3 space-y-3">
              <Input value={stage.name} onChange={(event) => patch(openIndex, { name: event.target.value })} />
              <Textarea value={stage.description} onChange={(event) => patch(openIndex, { description: event.target.value })} />
              <label className="flex items-center justify-between gap-2 text-sm"><span>Customer visible</span><Switch checked={stage.customerVisible} onCheckedChange={(checked) => patch(openIndex, { customerVisible: checked })} /></label>
              <p className="text-xs text-muted-foreground">Hiding a stage only removes it from the customer timeline. Internal processing still follows sequence.</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={openIndex === 0} onClick={() => setStages((current) => { const next = [...current]; [next[openIndex - 1], next[openIndex]] = [next[openIndex], next[openIndex - 1]]; setOpenIndex(openIndex - 1); return next; })}>Move up</Button>
                <Button size="sm" variant="outline" disabled={openIndex === stages.length - 1} onClick={() => setStages((current) => { const next = [...current]; [next[openIndex + 1], next[openIndex]] = [next[openIndex], next[openIndex + 1]]; setOpenIndex(openIndex + 1); return next; })}>Move down</Button>
                <Button size="sm" variant="outline" onClick={() => setStages((current) => [...current.slice(0, openIndex + 1), { ...stage, id: undefined, name: `${stage.name} copy` }, ...current.slice(openIndex + 1)])}>Duplicate stage</Button>
                <Button size="sm" variant="destructive" onClick={() => setConfirmDelete(openIndex)}>Delete</Button>
              </div>
            </TabsContent>
            <TabsContent value="requirements" className="mt-3 space-y-3">
              <label className="flex items-center justify-between gap-2 text-sm"><span>Customer approval</span><Switch checked={stage.customerApprovalRequired} onCheckedChange={(checked) => patch(openIndex, { customerApprovalRequired: checked })} /></label>
              <label className="flex items-center justify-between gap-2 text-sm"><span>Query enabled</span><Switch checked={stage.queryEnabled} onCheckedChange={(checked) => patch(openIndex, { queryEnabled: checked })} /></label>
              <Select value={stage.formId || "none"} onValueChange={(value) => patch(openIndex, { formId: value === "none" ? null : value })}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="none">No linked form</SelectItem>{forms.map((form) => <SelectItem key={form.id} value={form.id}>{form.name}</SelectItem>)}</SelectContent>
              </Select>
            </TabsContent>
            <TabsContent value="documents" className="mt-3 space-y-3">
              <label className="flex items-center justify-between gap-2 text-sm"><span>Documents required</span><Switch checked={stage.documentRequired} onCheckedChange={(checked) => patch(openIndex, { documentRequired: checked })} /></label>
              <Input value={(stage.documentRequirements || []).map((row) => row.name).join(", ")} onChange={(event) => patch(openIndex, { documentRequirements: event.target.value.split(",").map((name) => name.trim()).filter(Boolean).map((name) => ({ name, category: "GENERAL", required: true })) })} placeholder="Required document names" />
            </TabsContent>
            <TabsContent value="tasks" className="mt-3">
              <Input value={Array.isArray(stage.checklistJson) ? stage.checklistJson.join(", ") : ""} onChange={(event) => patch(openIndex, { checklistJson: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} placeholder="Checklist items" />
            </TabsContent>
            <TabsContent value="assignment" className="mt-3 space-y-3">
              <Select value={stage.departmentId || "none"} onValueChange={(value) => patch(openIndex, { departmentId: value === "none" ? null : value })}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Department" /></SelectTrigger>
                <SelectContent><SelectItem value="none">No department</SelectItem>{departments.map((department) => <SelectItem key={department.id} value={department.id}>{department.name}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={stage.assigneeUserId || "none"} onValueChange={(value) => patch(openIndex, { assigneeUserId: value === "none" ? null : value })}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Assignee" /></SelectTrigger>
                <SelectContent><SelectItem value="none">Unassigned</SelectItem>{staff.map((person) => <SelectItem key={person.id} value={person.id}>{person.name}</SelectItem>)}</SelectContent>
              </Select>
              <Input type="number" value={stage.expectedHours ?? ""} onChange={(event) => patch(openIndex, { expectedHours: event.target.value ? Number(event.target.value) : null })} placeholder="Expected hours" />
            </TabsContent>
            <TabsContent value="notifications" className="mt-3">
              <label className="flex items-center justify-between gap-2 text-sm"><span>Notify customer</span><Switch checked={stage.notifyCustomer} onCheckedChange={(checked) => patch(openIndex, { notifyCustomer: checked })} /></label>
            </TabsContent>
            <TabsContent value="completion" className="mt-3 space-y-3">
              <label className="flex items-center justify-between gap-2 text-sm"><span>Require submitted form</span><Switch checked={Boolean(stage.completionRulesJson?.requireForm)} onCheckedChange={(checked) => patch(openIndex, { completionRulesJson: { ...stage.completionRulesJson, requireForm: checked } })} /></label>
              <label className="flex items-center justify-between gap-2 text-sm"><span>Require deliverable</span><Switch checked={Boolean(stage.completionRulesJson?.requireDeliverable)} onCheckedChange={(checked) => patch(openIndex, { completionRulesJson: { ...stage.completionRulesJson, requireDeliverable: checked } })} /></label>
              <label className="flex items-center justify-between gap-2 text-sm"><span>Require checklist</span><Switch checked={Boolean(stage.completionRulesJson?.requireChecklist)} onCheckedChange={(checked) => patch(openIndex, { completionRulesJson: { ...stage.completionRulesJson, requireChecklist: checked } })} /></label>
            </TabsContent>
          </Tabs>
        ) : null}
      </SideDrawer>
      <ConfirmationDialog open={confirmDelete != null} onOpenChange={(open) => { if (!open) setConfirmDelete(null); }} title="Delete this stage?" description="The stage is removed from this draft. Publish or save to persist the new sequence." confirmLabel="Delete stage" destructive onConfirm={() => {
        if (confirmDelete == null) return;
        setStages((current) => current.filter((_, index) => index !== confirmDelete));
        setOpenIndex(null);
        setConfirmDelete(null);
      }} />
    </div>
  );
}
