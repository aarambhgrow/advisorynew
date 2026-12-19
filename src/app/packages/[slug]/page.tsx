import { Art, CatalogueSearch } from "@/components/Storefront";
import { PackageCard } from "@/components/app/PackageCard";
import { serviceImageSelect } from "@/components/app/ServiceCard";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { prisma } from "@/lib/db";
import { formatInr } from "@/lib/money";
import { packageTotals } from "@/modules/packages/totals";
import { isStorefrontPackage } from "@/lib/storefront";

export default async function IndustryPackagePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const industry = await prisma.industry.findUnique({
    where: { slug },
    include: { packages: { include: { image: serviceImageSelect, industry: { select: {name:true, slug:true} }, items: { include: { service: true } } }, orderBy: { name: "asc" } } },
  });
  if (!industry) notFound();
  const packages = industry.packages.filter((pkg) => isStorefrontPackage(pkg));
  return (
    <>
      <SiteHeader />
      <main className="store mx-auto max-w-6xl px-4 py-10">
        <section className="banner">
          <div><h1 className="text-3xl font-semibold">{industry.name}</h1>
        <p className="mt-3 text-muted-foreground">{industry.description}</p>
            <CatalogueSearch />
          </div>
          <Art scene={slug === "restaurant-cloud-kitchen" ? "restaurant" : "packages"} />
        </section>
        {packages.length === 0 ? <p className="notice">Published packages for this industry will appear after a final package price is set.</p> : (
          <div className="package-grid">
            {packages.map((pkg) => {
              const totals = packageTotals(pkg.items.map((item) => ({ quantity: item.quantity, service: item.service })));
              return (
                <PackageCard key={pkg.id} pkg={pkg} expanded>
                  <dl className="mb-4 space-y-1 rounded-lg bg-secondary p-3 text-sm [&>div]:flex [&>div]:flex-wrap [&>div]:justify-between [&>div]:gap-2">
                    <div><dt>Services bought separately</dt><dd>{formatInr(totals.totalSalePaise)}</dd></div>
                    {totals.totalDiscountedPaise !== totals.totalSalePaise && <div><dt>Discounted service total</dt><dd>{formatInr(totals.totalDiscountedPaise)}</dd></div>}
                    <div><dt>Fixed government fees</dt><dd>{formatInr(totals.totalGovernmentPaise)}</dd></div>
                    {totals.governmentNotes.length > 0 && <div><dt>Other government fees</dt><dd>To be confirmed</dd></div>}
                  </dl>
                </PackageCard>
              );
            })}
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
