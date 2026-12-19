import { Art, CatalogueSearch } from "@/components/Storefront";
import { IndustryCards, industryCardSelect } from "@/components/app/PackageCard";
import { storefrontPackageWhere } from "@/lib/storefront";
import { ArrowRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ServiceCard, serviceImageSelect, imageUrl } from "@/components/app/ServiceCard";
import { prisma } from "@/lib/db";
import { governmentFeeLabel } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const services = await prisma.service.findMany({
    where: { status: "PUBLISHED", salePricePaise: { not: null } },
    include: { image: serviceImageSelect },
    orderBy: { name: "asc" },
  });
  const industries = await prisma.industry.findMany({ where: { isActive: true, packages: { some: storefrontPackageWhere } }, select: industryCardSelect, orderBy: { sortOrder: "asc" }, take: 4 });

  services.sort((a, b) => Number(Boolean(imageUrl(b.image))) - Number(Boolean(imageUrl(a.image))));
  return (
    <>
      <SiteHeader />
      <main className="home">
        <section className="intro">
          <div className="mx-auto grid max-w-6xl items-center gap-4 px-4 py-7 md:grid-cols-[1.1fr_1fr]">
            <div>
              <p className="eyebrow">Direct business services</p>
              <h1 className="my-4">Choose a service, pay online, and track every stage.</h1>
              <p>AarambhGrow sells registrations, licences, tax work and compliance packages directly. After payment, our team completes the work and keeps you updated.</p>
              <CatalogueSearch />
              <div className="flex flex-wrap justify-between gap-3 font-medium">
                <Link href="/packages">Explore Business Packages <ArrowRight /></Link>
                <Link href="/services">Explore Services <ArrowRight /></Link>
              </div>
            </div>
            <Art scene="home" />
          </div>
        </section>
        <section className="bg-card">
          <div className="mx-auto max-w-6xl px-4 py-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-semibold">Industry packages</h2>
              <Link href="/packages" className="flex items-center gap-2 font-semibold text-primary">View all packages <ArrowRight className="text-[var(--brand-orange)]" /></Link>
            </div>
            <IndustryCards industries={industries} />
            <p className="mt-4 text-sm text-muted-foreground">Government fees are separate. GST may also apply.</p>
          </div>
        </section>
        <section className="mx-auto max-w-6xl px-4 py-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-semibold">Popular services</h2>
            <Link href="/services" className="flex items-center gap-2 font-semibold text-primary">View all services <ArrowRight className="text-[var(--brand-orange)]" /></Link>
          </div>
          {services.length === 0 ? (
            <p className="notice">Services will appear here after the admin publishes approved sale prices.</p>
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {services.slice(0, 6).map((service) => (
                <ServiceCard image={service.image} key={service.id} href={`/services/${service.slug}`} name={service.name} description={service.shortDescription} pricePaise={service.discountedPricePaise ?? service.salePricePaise} governmentLabel={governmentFeeLabel(service)} />
              ))}
            </div>
          )}
        </section>
        <ol className="steps mx-auto max-w-6xl px-4">
                {["Choose service", "Pay", "Submit information", "Upload documents", "Track work", "Receive acknowledgement", "Get certificate"].map((step, index) => (
                  <li key={step}><span>{index + 1}</span>{step}</li>
                ))}
              </ol>
        <section className="benefits mx-auto max-w-6xl px-4 py-6">
          <h2 className="text-2xl font-semibold">Why choose AarambhGrow</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {["Clear sale price and separate government fees", "One team manages the full service", "Order progress, documents and queries in one place"].map((item) => (
              <div key={item} className="flex items-center gap-3"><CircleCheck className="size-8 shrink-0 fill-green-700 text-white" />{item}</div>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
