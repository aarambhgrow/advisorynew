"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, FileCheck2, Layers, Plus, Trash2, Headset } from "lucide-react";
import { CatalogueSearch } from "@/components/Storefront";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { Button } from "@/components/ui/button";
import { api, inr } from "@/lib/client";

type Choice = { name: string; slug: string };
type Featured = Choice & { url: string };
type CartResponse = {
  cart: { items: { id: string; quantity: number; service?: Choice | null; package?: Choice | null }[] };
  lines: { salePricePaise: number; chargedPricePaise: number; governmentLater: boolean }[];
  summary: { professionalPaise: number; governmentPaise: number; gstPaise: number; discountPaise: number; payablePaise: number };
};

function EmptySelection({ featured }: { featured: Featured[] }) {
  return (
    <section>
      <div className="mx-auto max-w-xl py-5 text-center">
        <h2 className="text-2xl font-bold">No services selected yet</h2>
        <p className="mt-2 text-muted-foreground">Choose a service or package to see your fees here.</p>
        <CatalogueSearch />
        <div className="flex flex-wrap justify-center gap-x-6 gap-y-3 font-semibold text-primary">
          <Link href="/services" className="hover:underline">Browse services →</Link>
          <Link href="/packages" className="hover:underline">Explore packages →</Link>
        </div>
      </div>
      {featured.length > 0 && <div className="mt-6 grid gap-5 sm:grid-cols-3">
        {featured.slice(0, 3).map(item => (
          <Link key={item.slug} href={`/services/${item.slug}`} className="overflow-hidden rounded-xl border bg-white shadow-sm hover:border-[var(--brand-orange)]">
            <Image alt="" src={item.url} width={640} height={360} sizes="(min-width:640px) 370px, 100vw" className="aspect-video w-full object-cover" />
            <h3 className="flex items-center justify-between gap-3 p-4 font-semibold">{item.name}<ArrowRight className="shrink-0 text-[var(--brand-orange)]" /></h3>
          </Link>
        ))}
      </div>}
    </section>
  );
}

export function Selection({ featured }: { featured: Featured[] }) {
  const [data, setData] = useState<CartResponse | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState("");

  useEffect(() => {
    api<CartResponse>("/api/v1/cart").then(setData).catch(err => setError(err.message));
    api<{ user: unknown | null }>("/api/v1/auth/me").then(session => setSignedIn(Boolean(session.user))).catch(() => setSignedIn(false));
  }, []);

  async function removeItem(id: string) {
    setRemoving(id);
    setError("");
    try {
      setData(await api<CartResponse>(`/api/v1/cart?itemId=${encodeURIComponent(id)}`, { method: "DELETE" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove this item");
    } finally {
      setRemoving("");
    }
  }

  if (!data) return error ? (
    <div role="alert" className="space-y-4 text-center">
      <p>{error}</p><Button onClick={() => window.location.reload()}>Try again</Button>
    </div>
  ) : <LoadingSkeleton rows={3} />;
  const { cart, lines, summary } = data;
  if (!cart.items.length) return <EmptySelection featured={featured} />;

  return (
    <div className="grid items-start gap-7 lg:grid-cols-[1.6fr_1fr]">
      <section aria-busy={Boolean(removing)} className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold">Selected items ({cart.items.length})</h2>
          <Link href="/services" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"><Plus size={17} /> Add services</Link>
        </div>
        {error && <p role="alert" className="mb-3 text-destructive">{error}</p>}
        <ul className="space-y-4">
          {cart.items.map((item, index) => {
            const choice = item.package ?? item.service;
            const url = featured.find(entry => entry.slug === item.service?.slug)?.url;
            const Icon = item.package ? Layers : FileCheck2;
            const line = lines[index];
            const name = choice?.name || "Selected item";
            return (
              <li key={item.id} className="grid grid-cols-[82px_1fr] items-start gap-4 rounded-xl border bg-white p-4 shadow-sm sm:grid-cols-[136px_1fr] sm:p-5">
                {url ? <Image alt="" src={url} width={300} height={190} className="aspect-[4/3] w-full rounded-lg object-cover" /> :
                  <div className="grid aspect-[4/3] place-items-center rounded-lg bg-secondary text-primary"><Icon size={36} /></div>}
                <div className="min-w-0">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div className="min-w-0 flex-auto sm:basis-44">
                      <p className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{item.package ? "Package" : "Service"}</p>
                      <h3 className="text-lg leading-tight font-bold [overflow-wrap:anywhere]">
                        {choice?.slug ? <Link className="hover:underline" href={item.package ? `/packages/item/${choice.slug}` : `/services/${choice.slug}`}>{name}</Link> : name}
                      </h3>
                    </div>
                    {line && <div className="text-primary sm:text-right">
                      {line.salePricePaise > line.chargedPricePaise && <del className="mr-2 text-sm text-muted-foreground sm:mr-0 sm:block">{inr(line.salePricePaise)}</del>}
                      <strong className="text-lg">{inr(line.chargedPricePaise)}</strong>
                    </div>}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                    <span>Quantity {item.quantity}</span>
                    {signedIn && <button type="button" disabled={Boolean(removing)} aria-label={`Remove ${name}`} onClick={() => removeItem(item.id)} className="inline-flex cursor-pointer items-center gap-1.5 py-2 hover:text-destructive disabled:opacity-50"><Trash2 size={15} />{removing === item.id ? "Removing…" : "Remove"}</button>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {signedIn === false && <p className="mt-4 text-sm"><Link className="font-semibold text-primary underline" href="/login?next=/cart">Sign in</Link> to remove items from your selection.</p>}
      </section>
      <aside className="min-w-0 space-y-4 lg:sticky lg:top-5">
        <div className="rounded-xl border border-t-[6px] border-t-[var(--brand-orange)] bg-white p-5 shadow-md sm:p-6">
          <h2 className="text-2xl font-bold">Fee summary</h2>
          <dl className="my-5 space-y-3 text-sm tabular-nums [&>div]:flex [&>div]:flex-wrap [&>div]:justify-between [&>div]:gap-2">
            <div><dt>Professional fees</dt><dd>{inr(summary.professionalPaise)}</dd></div>
            <div><dt>Government fees due now</dt><dd>{inr(summary.governmentPaise)}</dd></div>
            <div><dt>GST</dt><dd>{inr(summary.gstPaise)}</dd></div>
            {summary.discountPaise > 0 && <div className="text-green-800"><dt>Discount</dt><dd>−{inr(summary.discountPaise)}</dd></div>}
            <div className="border-t pt-4 text-xl font-bold text-primary"><dt>Total due now</dt><dd>{inr(summary.payablePaise)}</dd></div>
          </dl>
          {lines.some(line => line.governmentLater) && <p className="mb-5 rounded-lg bg-secondary p-3 text-sm">Any unconfirmed government fees will be collected separately once confirmed.</p>}
          {removing ? <Button disabled className="h-12 w-full">Updating total…</Button> :
            <Button asChild className="h-12 w-full text-base"><Link href="/checkout">Continue to checkout <ArrowRight /></Link></Button>}
        </div>
        <Link href="/contact" className="flex items-center gap-4 rounded-xl bg-secondary p-5 text-primary">
          <Headset size={30} /><span><b>Questions about fees?</b><br /><span className="text-sm underline">Contact us →</span></span>
        </Link>
      </aside>
    </div>
  );
}

