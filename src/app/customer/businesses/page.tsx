"use client";
import { Building2 } from "lucide-react";

import { FormEvent, useEffect, useState } from "react";
import { PageHeader } from "@/components/app/PageHeader";
import { EmptyState } from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/client";

type Business = { id: string; legalName: string; constitution: string; pan?: string | null; gstin?: string | null };

export default function BusinessesPage() {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [error, setError] = useState("");
  async function load() {
    const data = await api<{ businesses: Business[] }>("/api/v1/customer/businesses");
    setBusinesses(data.businesses);
  }
  useEffect(() => { load().catch((err) => setError(err.message)); }, []);
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    await api("/api/v1/customer/businesses", {
      method: "POST",
      body: JSON.stringify({
        legalName: form.get("legalName"),
        constitution: form.get("constitution"),
        pan: form.get("pan"),
        gstin: form.get("gstin"),
        line1: form.get("line1"),
        city: form.get("city"),
        state: form.get("state"),
        pincode: form.get("pincode"),
      }),
    });
    target.reset();
    await load();
  }
  return (
    <div>
      <PageHeader title="My businesses" description="Save your business details for checkout." />
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
      <div className="portal-columns">
      <div className="portal-list space-y-3">
        <h2>Saved businesses <span className="portal-count">{businesses.length}</span></h2>
        {businesses.length === 0 ? <EmptyState title="No businesses yet" description="Add a business before checkout if you want it saved to your account." /> : businesses.map((business) => (
          <div key={business.id} className="rounded-xl border border-border bg-card p-4">
            <p className="mb-2 flex items-center gap-3 font-semibold text-primary"><Building2 className="shrink-0 rounded-lg bg-secondary p-2" size={38}/>{business.legalName}</p>
            <p className="text-sm text-muted-foreground">{business.constitution}</p>
            {business.gstin && <p className="mt-2 text-sm">GSTIN · {business.gstin}</p>}
          </div>
        ))}
      </div>
      <form className="customer-form" onSubmit={event => { void onSubmit(event).catch(err => setError(err.message)); }}>
        <h2><Building2 size={21}/>Add a business</h2>
        <label>Legal name<Input name="legalName" required placeholder="Legal name" /></label>
        <label>Constitution<Input name="constitution" required placeholder="Constitution" /></label>
        <label>PAN<Input name="pan" placeholder="PAN" /></label>
        <label>GSTIN<Input name="gstin" placeholder="GSTIN" /></label>
        <label>Address<Input name="line1" placeholder="Address" /></label>
        <label>City<Input name="city" placeholder="City" /></label>
        <label>State<Input name="state" placeholder="State" /></label>
        <label>PIN code<Input name="pincode" placeholder="PIN code" /></label>
        <Button>Add business</Button>
      </form>
      </div>
    </div>
  );
}
