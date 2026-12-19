import { Art, CatalogueSearch } from "@/components/Storefront";
import { storefrontPackageWhere } from "@/lib/storefront";
import { PackageCard, packageCardSelect } from "@/components/app/PackageCard";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ServiceCard, serviceImageSelect, imageUrl } from "@/components/app/ServiceCard";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { governmentFeeLabel } from "@/lib/money";

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ category?: string; q?: string }> }) {
  const { category: selected, q: raw } = await searchParams;
  const category = typeof selected === "string" ? selected : undefined;
  const q = typeof raw === "string" ? raw.trim().slice(0, 100) : "";
  const packages = q && !category ? await prisma.package.findMany({
    where: { ...storefrontPackageWhere, AND: [{ OR: [{ name: { contains: q } }, { description: { contains: q } }] }] },
    select: packageCardSelect,
    orderBy: { name: "asc" },
  }) : [];
  const categories = await prisma.serviceCategory.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
  const services = await prisma.service.findMany({
    where: { status: "PUBLISHED", salePricePaise: { not: null }, ...(q ? { OR: [{ name: { contains: q } }, { shortDescription: { contains: q } }, { category: { name: { contains: q } } }] } : {}), ...(category ? { category: { slug: category } } : {}) },
    include: { category: true, image: serviceImageSelect },
    orderBy: { name: "asc" },
  });
  services.sort((a, b) => Number(Boolean(imageUrl(b.image))) - Number(Boolean(imageUrl(a.image))));
  return (
    <>
      <SiteHeader />
      <main className="store mx-auto max-w-6xl px-4 py-10">
        <section className="banner">
          <div><h1 className="text-3xl font-semibold">Services</h1>
            <CatalogueSearch query={q} category={category} />
          </div>
          <Art scene="services" />
        </section>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button asChild size="sm" variant={!category ? "default" : "outline"}><Link href={{ pathname: "/services", query: { q: q || undefined } }}>All</Link></Button>
          {categories.map((item) => (
            <Button key={item.id} asChild size="sm" variant={category === item.slug ? "default" : "outline"}><Link href={{ pathname: "/services", query: { category: item.slug, q: q || undefined } }}>{item.name}</Link></Button>
          ))}
        </div>
        {services.length === 0 ? (
          q ? (packages.length ? null : <p className="notice">No matches found. Try a different search or select All.</p>) : <p className="notice">No published services are available yet. Sale prices must be approved in admin before a service can be purchased.</p>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((service) => (
              <ServiceCard image={service.image} key={service.id} href={`/services/${service.slug}`} name={service.name} description={service.shortDescription} pricePaise={service.discountedPricePaise ?? service.salePricePaise} governmentLabel={governmentFeeLabel(service)} />
            ))}
          </div>
        )}
        {packages.length > 0 && <section className="mt-8">
          <h2 className="text-2xl font-bold">Packages</h2>
          <div className="package-grid">
            {packages.map(pkg => <PackageCard key={pkg.id} pkg={pkg} />)}
          </div>
        </section>}
      </main>
      <SiteFooter />
    </>
  );
}
