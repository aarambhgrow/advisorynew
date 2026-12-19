"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField } from "@/components/app/FormField";
import { ConfirmationDialog } from "@/components/app/ConfirmationDialog";
import { api, inr } from "@/lib/client";

export type ServiceDraft = {
  id?: string;
  categoryId: string;
  name: string;
  slug: string;
  shortDescription: string;
  fullDescription: string;
  whoNeeds?: string;
  included?: string;
  requiredDocuments?: string;
  processSteps?: string;
  preparationTime?: string;
  costPaise?: number;
  governmentFeeMode: string;
  governmentFeePaise: number | null;
  governmentFeeMinPaise: number | null;
  governmentFeeMaxPaise: number | null;
  salePricePaise: number | null;
  discountedPricePaise: number | null;
  gstRateBps: number;
  gstTreatment: string;
  imageAssetId?: string | null;
  status: string;
  workflowTemplateId?: string | null;
  formId?: string | null;
  applicability?: string;
  terms?: string;
  faqsJson?: unknown;
};

function parseFaqs(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return value.split("\n").map((line) => line.trim()).filter(Boolean);
  }
}

export function ServiceEditor({
  service,
  categories,
  canSeeCost,
  markupBps,
  onSaved,
  readOnly = false,
}: {
  service: ServiceDraft;
  categories: { id: string; name: string }[];
  canSeeCost: boolean;
  markupBps: number;
  onSaved: () => void;
  readOnly?: boolean;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const [draft, setDraft] = useState(service);
  const [faqText, setFaqText] = useState(typeof service.faqsJson === "string" ? service.faqsJson : JSON.stringify(service.faqsJson ?? [], null, 2));
  const [confirmMarkup, setConfirmMarkup] = useState(false);
  useEffect(() => {
    setFile(null);
    setDraft(service);
    setFaqText(typeof service.faqsJson === "string" ? service.faqsJson : JSON.stringify(service.faqsJson ?? [], null, 2));
  }, [service]);

  function patch(next: Partial<ServiceDraft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  async function save(next = draft) {
    setSaving(true);
    try {
      const payload = JSON.stringify({
        ...next, faqsJson: parseFaqs(faqText), costPaise: next.costPaise ?? 0,
        shortDescription: next.shortDescription || next.name,
        fullDescription: next.fullDescription || next.shortDescription || next.name,
      });
      const form = new FormData();
      if (file) { form.set("image", file); form.set("service", payload); }
      const { service: saved } = await api<{service: ServiceDraft}>("/api/v1/admin/services", {
        method: "POST", body: file ? form : payload,
      });
      patch({imageAssetId: saved.imageAssetId});
      setFile(null);
      toast.success("Service saved");
      onSaved();
    } finally { setSaving(false); }
  }

  const picture = preview || (draft.imageAssetId ? "/api/v1/media/" + draft.imageAssetId : "");
  const suggested = Math.round(((draft.costPaise ?? 0) * (10000 + markupBps)) / 10000);

  return (
    <div className="space-y-4">
      <Tabs defaultValue="basic">
        <TabsList className="flex h-auto w-full flex-nowrap justify-start overflow-x-auto">
          <TabsTrigger value="basic">Basic Info</TabsTrigger>
          <TabsTrigger value="pricing">Pricing</TabsTrigger>
          <TabsTrigger value="docs">Documents & Requirements</TabsTrigger>
          <TabsTrigger value="workflow">Workflow</TabsTrigger>
          <TabsTrigger value="seo">SEO & Visibility</TabsTrigger>
        </TabsList>
        <fieldset disabled={readOnly || saving} className="min-w-0 disabled:opacity-100">
        <TabsContent value="basic" className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="grid gap-3 rounded-xl border bg-muted p-4 md:col-span-2">
            <p className="font-semibold text-primary">Service image <span className="font-normal">(optional)</span></p>
            {picture && <Image unoptimized src={picture} alt="Service preview" width={320} height={180} className="aspect-video w-full max-w-xs rounded-lg object-cover" />}
            <p className="text-sm">One image for the homepage, catalogue and service page. JPG, PNG or WebP, ideally 1200 × 675.</p>
            {!readOnly && <div className="flex flex-wrap gap-2">
              <label className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-white focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2">
                {picture ? "Replace image" : "Upload image"}
                <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={event => {
                  const choice = event.target.files?.[0];
                  if (choice) setFile(choice);
                  event.target.value = "";
                }} />
              </label>
              {picture && <Button type="button" variant="outline" onClick={() => { setFile(null); patch({ imageAssetId: null }); }}>Remove image</Button>}
            </div>}
          </div>
          <FormField label="Name"><Input value={draft.name} onChange={(event) => patch({ name: event.target.value })} /></FormField>
          <FormField label="Slug"><Input value={draft.slug} onChange={(event) => patch({ slug: event.target.value })} /></FormField>
          <FormField label="Category">
            <Select value={draft.categoryId} onValueChange={(value) => patch({ categoryId: value })}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent>{categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
          <FormField label="Short description"><Textarea value={draft.shortDescription} onChange={(event) => patch({ shortDescription: event.target.value })} /></FormField>
          <FormField label="Full description"><Textarea value={draft.fullDescription} onChange={(event) => patch({ fullDescription: event.target.value })} /></FormField>
        </TabsContent>
        <TabsContent value="pricing" className="mt-4 grid gap-3 md:grid-cols-2">
          {canSeeCost ? <FormField label="B2B cost"><Input type="number" value={draft.costPaise != null ? draft.costPaise / 100 : ""} onChange={(event) => patch({ costPaise: Math.round(Number(event.target.value || 0) * 100) })} /></FormField> : null}
          <FormField label="Government fee mode">
            <Select value={draft.governmentFeeMode} onValueChange={(value) => patch({ governmentFeeMode: value })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{["FIXED", "RANGE", "NOT_ENTERED", "PAY_LATER"].map((mode) => <SelectItem key={mode} value={mode}>{mode}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
          <FormField label="Government fee"><Input type="number" value={draft.governmentFeePaise != null ? draft.governmentFeePaise / 100 : ""} onChange={(event) => patch({ governmentFeePaise: event.target.value ? Math.round(Number(event.target.value) * 100) : null })} /></FormField>
          <FormField label="Sale price"><Input type="number" value={draft.salePricePaise != null ? draft.salePricePaise / 100 : ""} onChange={(event) => patch({ salePricePaise: event.target.value ? Math.round(Number(event.target.value) * 100) : null })} /></FormField>
          <FormField label="Discounted price"><Input type="number" value={draft.discountedPricePaise != null ? draft.discountedPricePaise / 100 : ""} onChange={(event) => patch({ discountedPricePaise: event.target.value ? Math.round(Number(event.target.value) * 100) : null })} /></FormField>
          <FormField label="GST %"><Input type="number" value={(draft.gstRateBps || 1800) / 100} onChange={(event) => patch({ gstRateBps: Math.round(Number(event.target.value || 0) * 100) })} /></FormField>
          <FormField label="GST treatment">
            <Select value={draft.gstTreatment || "EXCLUSIVE"} onValueChange={(value) => patch({ gstTreatment: value })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{["EXCLUSIVE", "INCLUSIVE", "EXEMPT"].map((mode) => <SelectItem key={mode} value={mode}>{mode}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
          {canSeeCost ? <p className="text-sm text-muted-foreground md:col-span-2">Apply markup preview: {inr(draft.costPaise)} + markup = {inr(suggested)}</p> : null}
          {canSeeCost && !readOnly ? <Button type="button" variant="outline" onClick={() => draft.salePricePaise != null ? setConfirmMarkup(true) : patch({ salePricePaise: suggested })}>Apply markup</Button> : null}
        </TabsContent>
        <TabsContent value="docs" className="mt-4 grid gap-3">
          <FormField label="Who needs this"><Textarea value={draft.whoNeeds || ""} onChange={(event) => patch({ whoNeeds: event.target.value })} /></FormField>
          <FormField label="Included"><Textarea value={draft.included || ""} onChange={(event) => patch({ included: event.target.value })} /></FormField>
          <FormField label="Required documents"><Textarea value={draft.requiredDocuments || ""} onChange={(event) => patch({ requiredDocuments: event.target.value })} /></FormField>
        </TabsContent>
        <TabsContent value="workflow" className="mt-4 grid gap-3">
          <FormField label="Process steps"><Textarea value={draft.processSteps || ""} onChange={(event) => patch({ processSteps: event.target.value })} /></FormField>
          <FormField label="Preparation time"><Input value={draft.preparationTime || ""} onChange={(event) => patch({ preparationTime: event.target.value })} /></FormField>
          <FormField label="Workflow template id"><Input value={draft.workflowTemplateId || ""} onChange={(event) => patch({ workflowTemplateId: event.target.value || null })} /></FormField>
          <FormField label="Form id"><Input value={draft.formId || ""} onChange={(event) => patch({ formId: event.target.value || null })} /></FormField>
        </TabsContent>
        <TabsContent value="seo" className="mt-4 grid gap-3">
          <FormField label="Applicability"><Textarea value={draft.applicability || ""} onChange={(event) => patch({ applicability: event.target.value })} /></FormField>
          <FormField label="Terms"><Textarea value={draft.terms || ""} onChange={(event) => patch({ terms: event.target.value })} /></FormField>
          <FormField label="FAQs" hint="Saved as the existing FAQ JSON on the service."><Textarea value={faqText} onChange={(event) => setFaqText(event.target.value)} /></FormField>
          <FormField label="Status">
            <Select value={draft.status} onValueChange={(value) => patch({ status: value })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{["DRAFT", "PUBLISHED", "ARCHIVED"].map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
        </TabsContent>
        </fieldset>
      </Tabs>
      {readOnly ? null : <Button disabled={saving} onClick={() => save().catch((error: Error) => toast.error(error.message))}>{saving ? "Saving…" : "Save service"}</Button>}
      <ConfirmationDialog open={confirmMarkup} onOpenChange={setConfirmMarkup} title="Replace the current sale price?" description={`The current sale price is ${inr(draft.salePricePaise)}. Apply markup will set it to ${inr(suggested)}.`} confirmLabel="Apply markup" onConfirm={() => { patch({ salePricePaise: suggested }); setConfirmMarkup(false); }} />
    </div>
  );
}
