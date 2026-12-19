"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField } from "@/components/app/FormField";
import { PricingBreakdown } from "@/components/app/PricingBreakdown";
import { ConfirmationDialog } from "@/components/app/ConfirmationDialog";
import { api, inr } from "@/lib/client";

export type BuilderService = {
  id: string;
  name: string;
  slug: string;
  costPaise?: number;
  salePricePaise: number | null;
  discountedPricePaise: number | null;
  governmentFeeMode: string;
  governmentFeePaise: number | null;
};

export type BuilderPackage = {
  id: string;
  name: string;
  slug: string;
  kind: string;
  tier: string;
  industryId: string | null;
  description: string;
  finalPricePaise: number | null;
  gstRateBps: number;
  gstTreatment: string;
  status: string;
  technoEnabled: boolean;
  imageAssetId?: string | null;
  referencePriceNote?: string | null;
  items: { serviceId: string; quantity: number }[];
};

const technoSlugs = ["three-page-website", "website-enquiry-form", "whatsapp-button", "google-business-profile-setup"];
const tierOrder = ["BASIC", "GROWTH", "ULTIMATE", "ULTIMATE_TECHNO"] as const;

function itemsMap(pkg?: BuilderPackage) {
  const next: Record<string, number> = {};
  for (const item of pkg?.items || []) next[item.serviceId] = item.quantity || 1;
  return next;
}

function liveTotals(services: BuilderService[], selected: Record<string, number>) {
  const chosen = services.filter((service) => selected[service.id]);
  return {
    cost: chosen.reduce((sum, service) => sum + (service.costPaise ?? 0) * (selected[service.id] || 1), 0),
    sale: chosen.reduce((sum, service) => sum + (service.salePricePaise ?? 0) * (selected[service.id] || 1), 0),
    discounted: chosen.reduce((sum, service) => sum + (service.discountedPricePaise ?? service.salePricePaise ?? 0) * (selected[service.id] || 1), 0),
    government: chosen.reduce((sum, service) => sum + (service.governmentFeeMode === "FIXED" ? (service.governmentFeePaise ?? 0) * (selected[service.id] || 1) : 0), 0),
  };
}

export function PackageBuilder({
  family,
  services,
  canSeeCost,
  onSaved,
  readOnly = false,
}: {
  family: BuilderPackage[];
  services: BuilderService[];
  canSeeCost: boolean;
  onSaved: () => void;
  readOnly?: boolean;
}) {
  const byTier = useMemo(() => Object.fromEntries(family.map((pkg) => [pkg.tier, pkg])) as Record<string, BuilderPackage | undefined>, [family]);
  const [selected, setSelected] = useState<Record<string, Record<string, number>>>({});
  const [drafts, setDrafts] = useState<Record<string, BuilderPackage>>({});
  const [confirmMissing, setConfirmMissing] = useState(false);
  const [pendingTier, setPendingTier] = useState<string | null>(null);

  useEffect(() => {
    const nextSelected: Record<string, Record<string, number>> = {};
    const nextDrafts: Record<string, BuilderPackage> = {};
    for (const pkg of family) {
      nextSelected[pkg.id] = itemsMap(pkg);
      nextDrafts[pkg.id] = pkg;
    }
    setSelected(nextSelected);
    setDrafts(nextDrafts);
  }, [family]);

  const basic = byTier.BASIC;
  const growth = byTier.GROWTH;
  const missingBasic = growth && basic
    ? basic.items.filter((item) => !(selected[growth.id] || {})[item.serviceId])
    : [];

  function toggle(packageId: string, serviceId: string, checked: boolean) {
    setSelected((current) => {
      const existing = { ...(current[packageId] || {}) };
      if (checked) existing[serviceId] = existing[serviceId] || 1;
      else delete existing[serviceId];
      return { ...current, [packageId]: existing };
    });
  }

  function prefillGrowth() {
    if (!basic || !growth) return;
    setSelected((current) => {
      const next = { ...(current[growth.id] || {}) };
      for (const item of basic.items) next[item.serviceId] = next[item.serviceId] || item.quantity || 1;
      return { ...current, [growth.id]: next };
    });
    toast.message("Growth now includes the saved Basic services. Save Growth to keep that change.");
  }

  async function saveTier(tier: string) {
    const pkg = byTier[tier];
    if (!pkg) return;
    if (tier === "GROWTH" && missingBasic.length > 0 && pendingTier !== "GROWTH-confirmed") {
      setPendingTier(tier);
      setConfirmMissing(true);
      return;
    }
    const draft = drafts[pkg.id] || pkg;
    const items = Object.entries(selected[pkg.id] || {}).map(([serviceId, quantity]) => ({ serviceId, quantity }));
    await api("/api/v1/admin/packages", {
      method: "POST",
      body: JSON.stringify({
        id: pkg.id,
        name: draft.name,
        slug: draft.slug,
        kind: draft.kind,
        tier: draft.tier,
        industryId: draft.industryId,
        description: draft.description,
        finalPricePaise: draft.finalPricePaise,
        gstRateBps: draft.gstRateBps,
        gstTreatment: draft.gstTreatment,
        referencePriceNote: draft.referencePriceNote || null,
        imageAssetId: draft.imageAssetId || null,
        status: draft.status,
        technoEnabled: draft.technoEnabled,
        items,
      }),
    });
    toast.success(`${draft.name} saved`);
    setPendingTier(null);
    onSaved();
  }

  const columns = tierOrder.filter((tier) => byTier[tier] || family.some((pkg) => pkg.tier === tier));
  const shown = columns.length ? columns.map((tier) => byTier[tier]).filter(Boolean) as BuilderPackage[] : family;

  return (
    <div className="space-y-4">
      {growth && basic && missingBasic.length > 0 ? (
        <p className="rounded-lg border border-border bg-card p-3 text-sm">Growth is missing {missingBasic.length} Basic service{missingBasic.length === 1 ? "" : "s"}. Saving Growth will ask for confirmation.</p>
      ) : null}
      {basic && growth && !readOnly ? <Button type="button" variant="outline" onClick={prefillGrowth}>Prefill Growth from Basic</Button> : null}
      <div className="grid gap-4 xl:grid-cols-2">
        {shown.map((pkg) => {
          const draft = drafts[pkg.id] || pkg;
          const totals = liveTotals(services, selected[pkg.id] || {});
          const techno = services.filter((service) => technoSlugs.includes(service.slug));
          return (
            <fieldset key={pkg.id} disabled={readOnly} className="space-y-3 rounded-xl border border-border bg-card p-4 disabled:opacity-100">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold">{draft.name}</h2>
                <span className="text-xs text-muted-foreground">{draft.tier.replaceAll("_", " ")}</span>
              </div>
              <FormField label="Description"><Textarea value={draft.description} onChange={(event) => setDrafts((current) => ({ ...current, [pkg.id]: { ...draft, description: event.target.value } }))} /></FormField>
              <div className="max-h-72 space-y-2 overflow-auto pr-1">
                {services.map((service) => (
                  <label key={service.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={Boolean((selected[pkg.id] || {})[service.id])} onCheckedChange={(checked) => toggle(pkg.id, service.id, checked === true)} />
                    <span className="flex-1">{service.name}</span>
                    {(selected[pkg.id] || {})[service.id] ? <Input className="w-16" type="number" min={1} value={(selected[pkg.id] || {})[service.id]} onChange={(event) => setSelected((current) => ({ ...current, [pkg.id]: { ...(current[pkg.id] || {}), [service.id]: Math.max(1, Number(event.target.value || 1)) } }))} /> : null}
                  </label>
                ))}
              </div>
              {draft.tier === "ULTIMATE_TECHNO" && draft.technoEnabled ? (
                <div className="rounded-lg border border-border p-3">
                  <p className="text-sm font-medium">Ultimate Techno additions</p>
                  <ul className="mt-2 list-disc pl-5 text-sm text-muted-foreground">
                    {techno.map((service) => <li key={service.id}>{service.name}</li>)}
                  </ul>
                </div>
              ) : null}
              <PricingBreakdown
                professionalPaise={totals.sale}
                governmentPaise={totals.government}
                gstPaise={0}
                payablePaise={draft.finalPricePaise ?? totals.discounted}
                costPaise={canSeeCost ? totals.cost : undefined}
              />
              <div className="grid gap-3 md:grid-cols-2">
                <FormField label="Final package price"><Input type="number" value={draft.finalPricePaise != null ? draft.finalPricePaise / 100 : ""} onChange={(event) => setDrafts((current) => ({ ...current, [pkg.id]: { ...draft, finalPricePaise: event.target.value ? Math.round(Number(event.target.value) * 100) : null } }))} /></FormField>
                <FormField label="GST %"><Input type="number" value={(draft.gstRateBps || 1800) / 100} onChange={(event) => setDrafts((current) => ({ ...current, [pkg.id]: { ...draft, gstRateBps: Math.round(Number(event.target.value || 0) * 100) } }))} /></FormField>
                <FormField label="Status">
                  <Select value={draft.status} onValueChange={(value) => setDrafts((current) => ({ ...current, [pkg.id]: { ...draft, status: value } }))}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="DRAFT">Draft</SelectItem><SelectItem value="PUBLISHED">Published</SelectItem><SelectItem value="ARCHIVED">Archived</SelectItem></SelectContent>
                  </Select>
                </FormField>
                {draft.tier === "ULTIMATE_TECHNO" ? (
                  <label className="flex items-center justify-between gap-2 text-sm"><span>Enable Ultimate Techno</span><Checkbox checked={draft.technoEnabled} onCheckedChange={(checked) => setDrafts((current) => ({ ...current, [pkg.id]: { ...draft, technoEnabled: checked === true } }))} /></label>
                ) : null}
              </div>
              {readOnly ? null : <Button onClick={() => saveTier(pkg.tier).catch((error: Error) => toast.error(error.message))}>Save {draft.tier.replaceAll("_", " ")}</Button>}
            </fieldset>
          );
        })}
      </div>
      <ConfirmationDialog
        open={confirmMissing}
        onOpenChange={setConfirmMissing}
        title="Save Growth without every Basic service?"
        description="This Growth package is missing one or more services that are included in Basic. Confirm only if that difference is intentional."
        confirmLabel="Save Growth"
        onConfirm={() => { setConfirmMissing(false); setPendingTier("GROWTH-confirmed"); void saveTier("GROWTH").catch((error: Error) => toast.error(error.message)); }}
      />
    </div>
  );
}
