"use client";
import Link from "next/link";
import { ArrowLeft, Building2, UserRound, ShieldCheck, LockKeyhole, Layers, FileText, TicketPercent, ShoppingBag } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import "./checkout.css";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PricingBreakdown } from "@/components/app/PricingBreakdown";
import { api, inr } from "@/lib/client";

type Business = { id: string; legalName: string; constitution?: string };
type Profile = { name: string; email: string; mobile?: string | null };
type CartResponse = {
  localTestPayments?: boolean;
  couponsEnabled?: boolean;
  cart: { coupon?: {code:string} | null; items: { id: string; quantity: number; service?: { name: string } | null; package?: { name: string } | null }[] };
  lines?: { salePricePaise: number; discountedPricePaise: number | null; chargedPricePaise: number }[];
  summary: { professionalPaise: number; governmentPaise: number; gstPaise: number; discountPaise: number; payablePaise: number };
};
type CheckoutResult = {
  order: { id: string; payablePaise: number };
  localTestPayments: boolean;
  razorpayOrderId: string | null;
  keyId: string | null;
  razorpayMethods?: string[];
};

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

export default function CheckoutPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [businessId, setBusinessId] = useState("");
  const [terms, setTerms] = useState(false);
  const [filing, setFiling] = useState(false);
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<CartResponse>("/api/v1/cart").then(setCart).catch((err: Error) => setError(err.message));
    Promise.all([
      api<{ profile: Profile }>("/api/v1/customer/profile"),
      api<{ businesses: Business[] }>("/api/v1/customer/businesses"),
    ]).then(([profileData, businessData]) => {
      setProfile(profileData.profile);
      setBusinesses(businessData.businesses);
      if (businessData.businesses[0]) setBusinessId(businessData.businesses[0].id);
    }).catch(() => router.push("/login?next=/checkout"));
  }, [router]);

  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [couponMessage, setCouponMessage] = useState("");

  async function applyCoupon() {
    if (!coupon.trim() || applying || busy) return;
    setApplying(true);
    setCouponMessage("");
    try {
      const priced = await api<CartResponse>("/api/v1/cart", { method: "POST", body: JSON.stringify({ couponCode: coupon.trim() }) });
      setCart(priced);
      setCoupon("");
      if (!priced.summary.discountPaise) setCouponMessage("This code gives no discount on your current selection.");
    } catch (err) {
      setCouponMessage(err instanceof Error ? err.message : "Could not apply coupon");
    } finally {
      setApplying(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || applying || !terms || !filing) return;
    if (coupon.trim()) {
      await applyCoupon();
      return;
    }
    setError("");
    setMessage("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      await api("/api/v1/customer/profile", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("customerName"),
          mobile: form.get("customerMobile"),
        }),
      });
      let selectedBusinessId = businessId;
      if (!selectedBusinessId) {
        const created = await api<{ business: Business }>("/api/v1/customer/businesses", {
          method: "POST",
          body: JSON.stringify({
            legalName: form.get("legalName"),
            constitution: form.get("constitution"),
            line1: form.get("line1"),
            city: form.get("city"),
            state: form.get("state"),
            pincode: form.get("pincode"),
          }),
        });
        selectedBusinessId = created.business.id;
        setBusinesses(previous => [created.business, ...previous]);
        setBusinessId(selectedBusinessId);
      }
      const checkout = await api<CheckoutResult>("/api/v1/checkout", {
        method: "POST",
        body: JSON.stringify({
          businessProfileId: selectedBusinessId,
          termsAccepted: terms,
          filingConsent: filing,
        }),
      });
      if (checkout.razorpayOrderId && checkout.keyId) {
        await loadRazorpay();
        const razorpay = new window.Razorpay!({
          key: checkout.keyId,
          amount: checkout.order.payablePaise,
          currency: "INR",
          name: "AarambhGrow Advisory",
          order_id: checkout.razorpayOrderId,
          theme: { color: "#062f65" },
          modal: { ondismiss: () => {
            setBusy(false);
            setMessage("Payment window closed. Check your orders before retrying.");
          } },
          method: razorpayMethodConfig(checkout.razorpayMethods),
          handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
            try {
              await api("/api/v1/payments/confirm", {
              method: "POST",
              body: JSON.stringify({
                orderId: checkout.order.id,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            } catch {
              setMessage("");
              setError("Payment verification is pending. Check your orders before paying again.");
              return;
            }
            router.push(`/customer/orders/${checkout.order.id}`);
          },
        });
        razorpay.open();
        setMessage("Complete payment in the Razorpay window. The order is confirmed only after server verification.");
        return;
      }
      if (checkout.localTestPayments) {
        await api("/api/v1/payments/confirm", { method: "POST", body: JSON.stringify({ orderId: checkout.order.id, localTest: true }) });
        router.push(`/customer/orders/${checkout.order.id}`);
        return;
      }
      setBusy(false);
      setMessage("Online payments are unavailable. Please contact support.");
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Checkout failed");
    }
  }

  const business = businesses.find(item => item.id === businessId);
  const total = inr(cart?.summary.payablePaise);
  return <>
    <SiteHeader />
    <main className="checkout">
      <div className="bg-[var(--sky)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-7">
          <div>
            <Link href="/cart" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"><ArrowLeft size={16}/>My Selection</Link>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Checkout</h1>
          </div>
          <ol className="hidden items-center gap-3 text-sm font-medium text-primary sm:flex">
            <li>My Selection</li><li aria-current="step" className="rounded-full bg-primary px-5 py-2 text-white">Checkout</li><li>Payment</li>
          </ol>
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-5 py-8">
        {!cart || !profile ? <p role="status">{error || "Loading checkout details…"}</p> :
        !cart.cart.items.length ? <section className="checkout-card text-center">
          <ShoppingBag className="mx-auto mb-4 text-primary" size={36}/>
          <h2>Your selection is empty</h2>
          <Link className="mt-4 inline-block text-primary underline" href="/packages">Explore packages</Link>
        </section> :
        <form onSubmit={onSubmit} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_390px]">
          <fieldset disabled={busy} className="min-w-0 space-y-5">
            <section className="checkout-card">
              <h2><UserRound/>Customer details</h2>
              <div className="checkout-fields">
                <label className="sm:col-span-2">Full name<Input name="customerName" autoComplete="name" minLength={2} required defaultValue={profile.name} placeholder="Full name"/></label>
                <label>Email address<Input name="customerEmail" type="email" readOnly defaultValue={profile.email} className="bg-muted"/></label>
                <label>Mobile number<Input name="customerMobile" type="tel" autoComplete="tel" defaultValue={profile.mobile || ""} placeholder="Mobile"/></label>
              </div>
            </section>
            <section className="checkout-card">
              <h2><Building2/>Business details</h2>
              <div className="checkout-fields">
                <label className="sm:col-span-2">Business
                  <select id="businessProfileId" name="businessProfileId" value={businessId} onChange={e=>setBusinessId(e.target.value)}>
                    <option value="">Create a new business</option>
                    {businesses.map(item=><option key={item.id} value={item.id}>{item.legalName}</option>)}
                  </select>
                </label>
                {business ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted p-4 sm:col-span-2">
                  <span>{business.constitution || "Saved business"}</span>
                  <button type="button" className="cursor-pointer font-medium text-primary underline" onClick={()=>setBusinessId("")}>Add another business</button>
                </div> : <>
                  <label>Legal name<Input name="legalName" autoComplete="organization" required minLength={2} placeholder="Business name"/></label>
                  <label>Business type<Input name="constitution" required minLength={2} placeholder="Proprietorship, LLP, Private Limited"/></label>
                  <label className="sm:col-span-2">Address<Input name="line1" autoComplete="address-line1" placeholder="Street and building"/></label>
                  <label>City<Input name="city" autoComplete="address-level2"/></label>
                  <label>State<Input name="state" autoComplete="address-level1"/></label>
                  <label>PIN code<Input name="pincode" inputMode="numeric" autoComplete="postal-code"/></label>
                </>}
              </div>
            </section>
            <section className="checkout-card space-y-4">
              <h2><ShieldCheck/>Review and consent</h2>
              <label className="flex items-start gap-3"><Checkbox checked={terms} onCheckedChange={v=>setTerms(v===true)}/>I accept the terms. Government fees are separate from professional charges.</label>
              <label className="flex items-start gap-3"><Checkbox checked={filing} onCheckedChange={v=>setFiling(v===true)}/>I consent to client-led government filing. AarambhGrow will not store portal passwords or OTPs.</label>
              <p className="flex gap-4 text-primary underline"><Link href="/terms" target="_blank">Read terms</Link><Link href="/privacy" target="_blank">Privacy policy</Link></p>
            </section>
          </fieldset>
          <aside className="checkout-card space-y-5 border-t-4 border-t-primary lg:sticky lg:top-5">
            <div className="flex items-center justify-between"><h2>Order summary</h2><Link href="/cart" className="text-primary underline">Edit</Link></div>
            <ul className="divide-y">
              {cart.cart.items.map((item,index)=>{
                const line = cart.lines?.[index];
                const Icon = item.package ? Layers : FileText;
                return <li key={item.id} className="flex items-start gap-3 py-3">
                  <Icon size={36} className="shrink-0 rounded-lg bg-secondary p-2 text-primary"/>
                  <div className="mr-auto"><strong>{item.package?.name || item.service?.name}</strong>
                    <p className="text-xs text-muted-foreground">{item.package ? "Package" : "Service"} · Qty {item.quantity}</p>
                  </div>
                  {line && <div className="shrink-0 whitespace-nowrap text-right font-semibold tabular-nums">{inr(line.chargedPricePaise)}
                    {line.salePricePaise>line.chargedPricePaise && <del className="block text-xs font-normal text-muted-foreground">{inr(line.salePricePaise)}</del>}
                  </div>}
                </li>;
              })}
            </ul>
            {cart.couponsEnabled && <div className="space-y-2 rounded-xl bg-muted p-3">
              <label htmlFor="coupon" className="flex items-center gap-2 font-semibold"><TicketPercent size={17}/>Coupon code</label>
              <div className="flex gap-2">
                <Input className="bg-white" id="coupon" name="coupon" placeholder="Enter code" value={coupon} disabled={busy||applying} onChange={e=>setCoupon(e.target.value)}
                  onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void applyCoupon()}}}/>
                <Button type="button" variant="outline" disabled={!coupon.trim()||busy||applying} onClick={applyCoupon}>{applying?"Applying…":"Apply"}</Button>
              </div>
              <p role="status">{couponMessage || (cart.summary.discountPaise ? (cart.cart.coupon?.code || "Discount")+" applied" : "")}</p>
            </div>}
            <div aria-live="polite"><PricingBreakdown {...cart.summary}/></div>
            <p className="text-xs leading-relaxed text-muted-foreground">Any government fees still awaiting confirmation will be collected separately.</p>
            <div className="space-y-3">
              <Button className="h-12 w-full text-base" type="submit" aria-label={busy?"Processing payment":coupon.trim()?"Apply coupon":"Pay and place order "+total} disabled={busy||applying||!terms||!filing}>
                <LockKeyhole/>{busy ? "Processing…" : coupon.trim() ? "Apply coupon" : "Pay "+total}
              </Button>
              <p className="text-center text-xs text-muted-foreground">{cart.localTestPayments ? "Local test payment" : "Payments via Razorpay"}</p>
              {error && <p role="alert" className="text-destructive">{error}</p>}
              {message && <p role="status">{message}</p>}
              {(error || message) && <Link className="block text-center text-primary underline" href="/customer/orders">View my orders</Link>}
            </div>
          </aside>
        </form>}
      </div>
    </main>
    <SiteFooter/>
  </>;
}
