"use client";
import { Art } from "@/components/Storefront";

import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { Search, X, Layers } from "lucide-react";
import { priceCheckoutLine, summariseCheckout } from "@/modules/pricing/engine";
import { Summary } from "../Summary";
import { EmptyState } from "@/components/app/EmptyState";
import { api, inr } from "@/lib/client";

type Service = { category: {name:string} | null; shortDescription:string; gstRateBps:number; gstTreatment:string; governmentFeeMinPaise:number|null; governmentFeeMaxPaise:number|null; id: string; name: string; salePricePaise: number | null; discountedPricePaise: number | null; governmentFeePaise: number | null; governmentFeeMode: string };

export default function CustomPackagePage() {
  const [services, setServices] = useState<Service[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<{ customPackageEnabled?: boolean }>("/api/v1/cart").then((cart) => {
      setEnabled(cart.customPackageEnabled !== false);
      if (cart.customPackageEnabled === false) return;
      return api<{ services: Service[] }>("/api/v1/catalog/services").then((data) => setServices(data.services));
    }).catch((error) => setMessage(error.message));
  }, []);

  const chosen = services.filter((service) => selected.includes(service.id));
  const router = useRouter();
  const [query,setQuery] = useState("");
  const [category,setCategory] = useState("");
  const [saving,setSaving] = useState(false);
  const categories = Array.from(new Set(services.map(s=>s.category?.name).filter(Boolean))).sort();
  const visible = services.filter(s => (!category || s.category?.name === category) &&
    [s.name,s.shortDescription,s.category?.name].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const lines = chosen.map(s => priceCheckoutLine({title:s.name, quantity:1, service:{...s,costPaise:0}}));
  const totals = summariseCheckout(lines);
  function toggle(id:string) {
    setSelected(ids=>ids.includes(id) ? ids.filter(value=>value!==id) : [...ids,id]);
  }
  async function add() {
    setSaving(true);
    setMessage("");
    try {
      await api("/api/v1/cart", { method:"POST", body:JSON.stringify({customServiceIds:selected}) });
      router.push("/cart");
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "Could not add services");
      setSaving(false);
    }
  }
  return <>
    <SiteHeader/>
    <main className="store mx-auto max-w-6xl px-5 pb-16">
      <section className="banner">
        <div><h1>Build a custom package</h1>
          <p className="mt-4">Choose the services you need. Review your fees as you go.</p></div>
        <Art scene="packages"/>
      </section>
      {enabled === false ? <EmptyState title="Custom packages are unavailable" description="Published services and packages remain available."/> :
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_365px]">
        <section>
          <h2 className="text-2xl font-bold">Choose services</h2>
          <div className="my-5 grid gap-3 sm:grid-cols-[1fr_40%]">
            <label className="flex items-center gap-2 rounded-xl border border-input px-4 focus-within:ring-2"><Search size={18}/>
              <input type="search" aria-label="Search services" placeholder="Search services" className="h-12 w-full min-w-0 outline-none" value={query} onChange={e=>setQuery(e.target.value)}/>
            </label>
            <select aria-label="Category" className="h-12 rounded-xl border border-input px-3" value={category} onChange={e=>setCategory(e.target.value)}>
              <option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}
            </select>
          </div>
          {!visible.length && <p>{!enabled ? (message ? "Could not load services." : "Loading services…") : "No matching services."} {(query || category) && <button className="underline" onClick={()=>{setQuery("");setCategory("")}}>Reset filters</button>}</p>}
          <div className="space-y-3">
            {visible.map(s=><label key={s.id} className="flex cursor-pointer items-start gap-4 rounded-xl border p-4 hover:border-primary has-checked:border-primary has-checked:bg-secondary">
              <input type="checkbox" className="mt-1 size-5 shrink-0 accent-primary" checked={selected.includes(s.id)} disabled={saving} onChange={()=>toggle(s.id)}/>
              <span className="flex-1"><span className="flex flex-wrap justify-between gap-2 font-bold text-primary"><span>{s.name}</span><span>{inr(s.discountedPricePaise ?? s.salePricePaise)}</span></span>
              <span className="mt-1 block text-sm text-muted-foreground">{s.shortDescription}</span></span>
            </label>)}
          </div>
        </section>
        <aside id="review" className="package-summary">
          <h2 className="flex items-center gap-2 text-xl font-bold"><Layers size={21}/>Your package ({chosen.length})</h2>
          {chosen.length ? <ul className="max-h-48 space-y-3 overflow-auto">{chosen.map(s=><li className="flex items-center gap-2 text-sm" key={s.id}>
            <span className="mr-auto">{s.name}</span>{inr(s.discountedPricePaise ?? s.salePricePaise)}
            <button disabled={saving} aria-label={"Remove "+s.name} onClick={()=>toggle(s.id)} className="cursor-pointer rounded-full bg-secondary p-1"><X size={16}/></button>
          </li>)}</ul> : <p className="rounded-xl bg-muted p-4 text-sm">Select a service to see it here.</p>}
          <Summary totals={totals} pending={lines.some(l=>l.governmentLater)}/>
          <Button disabled={saving || !chosen.length} onClick={add}>{saving ? "Adding…" : "Add to My Selection"}</Button>
          {message && <p role="alert" className="text-destructive">{message}</p>}
        </aside>
      </div>}
      {chosen.length>0 && <a href="#review" className="sticky bottom-3 mt-4 flex justify-between rounded-xl bg-primary p-4 font-semibold text-white shadow-lg lg:hidden">Review ({chosen.length}) <span>{inr(totals.payablePaise)} →</span></a>}
    </main>
    <SiteFooter/>
  </>;
}
