import Image from "next/image";
import Link from "next/link";
import { CircleCheck, Files, Headset } from "lucide-react";
import { imageUrl, serviceImageSelect } from "@/components/app/ServiceCard";
import { Art } from "@/components/Storefront";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { prisma } from "@/lib/db";
import { formatInr, governmentFeeLabel } from "@/lib/money";
import { BuyButton } from "@/components/BuyButton";

export default async function ServiceDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const service = await prisma.service.findFirst({ where: { slug, status: "PUBLISHED", salePricePaise: { not: null } }, include: { category: true, image: serviceImageSelect } });
  if (!service) notFound();
  const faqs = Array.isArray(service.faqsJson) ? service.faqsJson as { q: string; a: string }[] : [];
  const picture = imageUrl(service.image);
  const extras = [
    { q: "Who needs this service?", a: service.whoNeeds },
    { q: "How long does it take?", a: service.preparationTime },
    ...faqs,
  ];
  return (
    <>
      <SiteHeader />
      <main className="store mx-auto max-w-6xl px-4 pb-12">
        <section className="banner">
          <div>
            <p className="mb-4 text-sm text-primary"><Link href="/services" className="underline">Services</Link> / {service.category.name}</p>
            <h1>{service.name}</h1>
            <p className="mt-4 leading-7">{service.fullDescription}</p>
          </div>
          {picture ? <Image src={picture} alt="" width={800} height={450} priority className="aspect-video w-full rounded-xl object-cover" /> : <Art scene="services" />}
        </section>
        <div className="grid items-start gap-8 lg:grid-cols-[1.65fr_1fr]">
          <aside className="space-y-5 lg:sticky lg:top-5 lg:col-start-2 lg:row-start-1">
            <div className="rounded-xl border border-t-8 border-t-[var(--brand-orange)] bg-white p-6 shadow-md">
              <h2 className="text-xl font-semibold">Professional fee</h2>
              {service.discountedPricePaise != null && <del>{formatInr(service.salePricePaise)}</del>}
              <p className="my-2 text-4xl font-bold text-primary">{formatInr(service.discountedPricePaise ?? service.salePricePaise).replace(/\.00$/, "")}</p>
              <p className="text-sm">{service.gstTreatment === "EXEMPT" ? "GST exempt" : service.gstTreatment === "INCLUSIVE" ? "GST included" : "GST extra"}</p>
              <div className="my-5 flex justify-between gap-4 border-y py-4 text-sm"><b>Government fee</b><span className="text-right">{governmentFeeLabel(service)}</span></div>
              <div className="[&_button]:h-12 [&_button]:w-full [&_button]:text-lg"><BuyButton serviceId={service.id} /></div>
            </div>
            <Link href="/contact" className="flex items-center gap-4 rounded-xl bg-secondary p-5 text-primary">
              <Headset size={32} /><span><b>Have a question?</b><br /><span className="underline">Contact us →</span></span>
            </Link>
          </aside>
          <div className="space-y-7 lg:col-start-1 lg:row-start-1 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-bold">
            <section><h2>What’s included</h2><p className="flex gap-3"><CircleCheck className="shrink-0 text-green-700" />{service.included}</p></section>
            <section><h2>Documents you’ll need</h2><p className="flex gap-3 rounded-xl bg-secondary p-5"><Files className="shrink-0 text-primary" />{service.requiredDocuments}</p></section>
            <section><h2>How it works</h2><p className="leading-7">{service.processSteps}</p></section>
            <div className="space-y-3">
              {extras.filter(item => item?.q && item.a).map((item,i) => (
                <details className="rounded-lg border p-4" key={i}>
                  <summary className="cursor-pointer font-semibold text-primary">{item.q}</summary>
                  <p className="mt-3">{item.a}</p>
                </details>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{service.governmentDisclaimer}</p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
