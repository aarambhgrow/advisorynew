"use client";

import { FormEvent, useState } from "react";
import { ArrowRight, CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client";

export function EnquiryForm({ services }: { services: {id:string; name:string}[] }) {
  const [status,setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error,setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status !== "idle") return;
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setError("");
    setStatus("sending");
    try {
      await api("/api/v1/enquiries", {method:"POST",body:JSON.stringify(body)});
      setStatus("sent");
    } catch (err) {
      setError(err instanceof Error && err.message !== "Unexpected error" ? err.message : "We couldn’t save your enquiry. Please try again or call us.");
      setStatus("idle");
    }
  }
  const field = "w-full min-w-0 rounded-lg border border-input bg-white p-3 text-base font-normal text-foreground focus-visible:outline-2 focus-visible:outline-primary";
  return (
    <section className="min-w-0 rounded-xl border border-t-[6px] border-t-[var(--brand-orange)] bg-white p-5 text-primary shadow-md sm:p-8">
      {status === "sent" ? <div role="status" className="space-y-4 py-8">
        <CircleCheck className="size-12 text-green-700" />
        <h2 className="text-3xl font-bold">Enquiry received</h2>
        <p>Thank you. Our team will review your message and contact you using the details you provided.</p>
        <Button onClick={() => setStatus("idle")}>Send another enquiry</Button>
      </div> : <>
        <h2 className="mb-6 text-3xl font-bold">Send an enquiry</h2>
        <form onSubmit={submit}>
          <fieldset disabled={status === "sending"} className="grid min-w-0 gap-5 text-sm font-semibold sm:grid-cols-2 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-2">
            <label>Full name<input required name="name" autoComplete="name" maxLength={100} className={field} /></label>
            <label>Mobile number<input required type="tel" name="mobile" autoComplete="tel" maxLength={24} className={field} /></label>
            <label className="sm:col-span-2">Email address<input required type="email" name="email" autoComplete="email" maxLength={254} className={field} /></label>
            <label className="sm:col-span-2">Service
              <select name="serviceId" className={field}>
                <option value="">General enquiry</option>
                {services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}
              </select>
            </label>
            <label className="sm:col-span-2">Message
              <textarea name="message" required rows={5} maxLength={3000} placeholder="How can we help?" className={field} />
            </label>
            {error && <p role="alert" className="text-destructive sm:col-span-2">{error}</p>}
            <Button type="submit" className="h-12 text-base sm:col-span-2">{status === "sending" ? "Sending…" : "Send enquiry"} <ArrowRight /></Button>
          </fieldset>
        </form>
      </>}
    </section>
  );
}
